import { Platform } from 'react-native';
import type { Db } from '../db/types';
import type { Usuario } from '../domain/types';
import { fechaISO } from '../domain/time';
import { importarVarios, type ResultadoImportacion } from '../services/backupService';
import * as campanaService from '../services/campanaService';
import type { Actor } from '../services/contexto';
import { generar } from '../services/sinteticoService';
import { guardarAjuste, leerAjuste } from '../repositories/ajustes';
import { registrar as registrarDispositivo, registrarLocal } from '../repositories/dispositivos';
import { alEscribirBd, cargarBytesBd, exportarBytesBd } from '../db/expoDb';
import { abrirBoveda, borrarBoveda, bovedaHabilitada, cerrarBoveda, existeBoveda, guardarBoveda, habilitarBoveda, solicitarPersistencia } from '../platform/boveda';
import { crearStore, useStore } from './store';
import { appStore, recargarAjustes } from './app';

/**
 * Versión de escritorio (navegador): consolidación y análisis de respaldos de los celulares.
 * El acceso lo da tener el respaldo cifrado y su clave; los datos viven solo en memoria durante la sesión.
 */
export const ES_ESCRITORIO = Platform.OS === 'web';

const ID_WEB = 'web-consulta';

export const USUARIO_ESCRITORIO: Usuario = {
  id: ID_WEB,
  usuario: 'escritorio',
  nombre: 'Consulta de escritorio',
  rol: 'CONSULTA',
  codigo_operador: 'WEB',
  activo: 1,
  intentos_fallidos: 0,
  bloqueado_hasta: null,
  debe_cambiar_clave: 0,
  tiene_credencial: 0,
  creado_at: 0,
  actualizado_at: 0,
};

const actorConsulta: Actor = { id: ID_WEB, nombre: USUARIO_ESCRITORIO.nombre, rol: 'CONSULTA', codigo_operador: 'WEB' };

/** Fila de usuario técnico (sin contraseña, inactiva) para satisfacer las referencias de auditoría y demo. */
async function asegurarUsuario(db: Db): Promise<void> {
  const ts = Date.now();
  await db.run(
    `INSERT OR IGNORE INTO usuarios (id, usuario, nombre, rol, credencial_protegida, codigo_operador, activo, creado_at, actualizado_at)
     VALUES (?, 'escritorio', 'Consulta de escritorio', 'ANALISTA', NULL, 'WEB', 0, ?, ?)`,
    [ID_WEB, ts, ts],
  );
}

export async function abrirRespaldos(
  db: Db,
  archivos: { nombre: string; texto: string; frase: string; etiqueta?: string }[],
): Promise<ResultadoImportacion[]> {
  await asegurarUsuario(db);
  return importarVarios(db, actorConsulta, archivos);
}

/** Demostración con datos ficticios generados en memoria (presentaciones). */
export async function abrirDemostracion(db: Db): Promise<void> {
  await asegurarUsuario(db);
  const admin: Actor = { ...actorConsulta, rol: 'ADMIN' };
  // Los datos de la demo se registran como generados por un equipo llamado Demostración (letra D).
  const id = await leerAjuste(db, 'dispositivo_id');
  await guardarAjuste(db, 'dispositivo_letra', 'D');
  await registrarDispositivo(db, { id, letra: 'D', nombre: 'Demostración' });
  const hoy = fechaISO(Date.now());
  const campId = await campanaService.crear(db, admin, {
    nombre: 'Campaña de demostración', sector: 'Pifo', inicio: hoy, fin: '', descripcion: 'Datos ficticios', responsable: 'Equipo Vitalis', estado: 'ACTIVA',
  });
  await generar(db, admin, campId, 24);
}

/** Cerrar sesión en escritorio = recargar: la base en memoria se descarta por completo. */
export function terminarSesionEscritorio(): void {
  if (typeof window !== 'undefined') window.location.reload();
}

/* ------------------------------------------------------------------ */
/* Modo CONSULTORIO: base persistente y cifrada en este computador      */
/* ------------------------------------------------------------------ */

export type ModoEscritorio = 'CARGANDO' | 'ELEGIR' | 'CONSULTORIO' | 'CONSOLIDACION';

export const escritorioStore = crearStore<{ modo: ModoEscritorio; ultimoGuardado: number | null; errorGuardado: string | null }>({
  modo: ES_ESCRITORIO ? 'CARGANDO' : 'CONSULTORIO',
  ultimoGuardado: null,
  errorGuardado: null,
});

export function useModoEscritorio(): ModoEscritorio {
  return useStore(escritorioStore).modo;
}

/** Verdadero solo en la consolidación de respaldos (solo lectura, en memoria). */
export function esConsolidacion(): boolean {
  return ES_ESCRITORIO && escritorioStore.get().modo === 'CONSOLIDACION';
}

let quitarOyente: (() => void) | null = null;
let temporizador: ReturnType<typeof setTimeout> | null = null;

export async function guardarAhora(): Promise<void> {
  if (!ES_ESCRITORIO || escritorioStore.get().modo !== 'CONSULTORIO' || !bovedaHabilitada()) return;
  if (temporizador) clearTimeout(temporizador);
  temporizador = null;
  try {
    await guardarBoveda(await exportarBytesBd());
    escritorioStore.set({ ultimoGuardado: Date.now(), errorGuardado: null });
  } catch (e) {
    escritorioStore.set({ errorGuardado: e instanceof Error ? e.message : 'No se pudo guardar' });
  }
}

/** Guarda la base cifrada poco después de cada cambio (agrupando cambios seguidos). */
function activarAutoguardado(): void {
  quitarOyente?.();
  quitarOyente = alEscribirBd(() => {
    if (temporizador) clearTimeout(temporizador);
    temporizador = setTimeout(() => void guardarAhora(), 600);
  });
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => void guardarAhora());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void guardarAhora();
    });
  }
}

/** Evita abrir el consultorio en dos pestañas a la vez (los cambios se pisarían). */
let candadoTomado = false;
async function tomarCandado(): Promise<boolean> {
  if (candadoTomado) return true; // esta misma pestaña ya lo tiene (p. ej. reintento tras contraseña incorrecta)
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  if (!locks) {
    candadoTomado = true;
    return true;
  }
  return new Promise((resolve) => {
    void locks.request('vitalis-pifo-consultorio', { ifAvailable: true }, (lock) => {
      if (!lock) {
        resolve(false);
        return undefined;
      }
      candadoTomado = true;
      resolve(true);
      return new Promise<void>(() => undefined); // se mantiene hasta cerrar la pestaña
    });
  });
}

/** El computador del consultorio se registra como un equipo más (origen "Consultorio"). */
async function registrarEquipoConsultorio(): Promise<void> {
  const db = appStore.get().db;
  if (!db) return;
  if (!(await leerAjuste(db, 'dispositivo_nombre'))) await guardarAjuste(db, 'dispositivo_nombre', 'Consultorio');
  await registrarLocal(db);
}

function marcarCifrado(): void {
  appStore.set({ cifrado: { sqlcipher: true, version: 'AES-256-GCM (bóveda del navegador)' }, claveSegura: true });
}

/** Al iniciar la app en el navegador: si este computador ya tiene consultorio, se pide usuario y contraseña. */
export async function iniciarEscritorio(): Promise<void> {
  if (!ES_ESCRITORIO) return;
  escritorioStore.set({ modo: (await existeBoveda()) ? 'CONSULTORIO' : 'ELEGIR' });
}

/** Configurar este computador como consultorio: lleva a crear el administrador; la bóveda se crea con él. */
export async function elegirConsultorio(): Promise<void> {
  if (!(await tomarCandado())) throw new Error('Vitalis Pifo ya está abierto en otra pestaña de este navegador.');
  habilitarBoveda();
  void solicitarPersistencia();
  activarAutoguardado();
  marcarCifrado();
  await registrarEquipoConsultorio();
  escritorioStore.set({ modo: 'CONSULTORIO' });
  appStore.set({ requiereConfiguracion: true });
}

export function elegirConsolidacion(): void {
  escritorioStore.set({ modo: 'CONSOLIDACION' });
}

/** Ingreso al consultorio: descifra la base con usuario y contraseña y la carga en memoria. */
export async function abrirConsultorio(usuario: string, clave: string): Promise<void> {
  if (!(await tomarCandado())) throw new Error('Vitalis Pifo ya está abierto en otra pestaña de este navegador.');
  const bytes = await abrirBoveda(usuario, clave);
  await cargarBytesBd(bytes);
  await registrarEquipoConsultorio();
  activarAutoguardado();
  marcarCifrado();
  void solicitarPersistencia();
  await recargarAjustes();
}

/** Cerrar sesión del consultorio: guarda, borra la clave de la memoria y recarga la página. */
export async function cerrarConsultorio(): Promise<void> {
  await guardarAhora();
  cerrarBoveda();
  if (typeof window !== 'undefined') window.location.reload();
}

/** Elimina TODOS los datos del consultorio de este navegador (irreversible sin respaldo). */
export async function borrarConsultorio(): Promise<void> {
  await borrarBoveda();
  if (typeof window !== 'undefined') window.location.reload();
}

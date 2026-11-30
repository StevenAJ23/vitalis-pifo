import { Platform } from 'react-native';
import type { Db } from '../db/types';
import type { Usuario } from '../domain/types';
import { fechaISO } from '../domain/time';
import { importarVarios, type ResultadoImportacion } from '../services/backupService';
import * as campanaService from '../services/campanaService';
import type { Actor } from '../services/contexto';
import { generar } from '../services/sinteticoService';
import { guardarAjuste, leerAjuste } from '../repositories/ajustes';
import { registrar as registrarDispositivo } from '../repositories/dispositivos';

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

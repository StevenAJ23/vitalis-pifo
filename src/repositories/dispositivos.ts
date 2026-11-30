import type { Db } from '../db/types';
import { leerAjuste } from './ajustes';

/** Teléfono (o equipo) de origen de los registros, para consolidar datos de varios dispositivos. */
export interface Dispositivo {
  id: string;
  letra: string;
  nombre: string | null;
  ultimo_respaldo: number | null;
}

export interface DispositivoConConteos extends Dispositivo {
  pacientes: number;
  atenciones: number;
  rutas: number;
}

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sin I ni O (se confunden con 1 y 0)

/** Letra por defecto derivada del identificador del teléfono (el administrador puede cambiarla). */
export function letraPorDefecto(dispositivoId: string): string {
  const n = parseInt(dispositivoId.replace(/-/g, '').slice(0, 4), 16);
  return LETRAS[(Number.isFinite(n) ? n : 0) % LETRAS.length];
}

export function letraValida(letra: string): boolean {
  return /^[A-Z]$/.test(letra);
}

/** Letra de este teléfono para los códigos de paciente (P-ZONA-<letra><número>). */
export async function letraLocal(db: Db): Promise<string> {
  const configurada = (await leerAjuste(db, 'dispositivo_letra')).toUpperCase();
  if (letraValida(configurada)) return configurada;
  return letraPorDefecto(await leerAjuste(db, 'dispositivo_id'));
}

export async function registrar(db: Db, d: { id: string; letra: string; nombre: string | null; ultimo_respaldo?: number | null }) {
  await db.run(
    `INSERT INTO dispositivos (id, letra, nombre, ultimo_respaldo) VALUES (?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET letra = excluded.letra, nombre = COALESCE(excluded.nombre, dispositivos.nombre),
       ultimo_respaldo = COALESCE(excluded.ultimo_respaldo, dispositivos.ultimo_respaldo)`,
    [d.id, d.letra, d.nombre, d.ultimo_respaldo ?? null],
  );
}

/** Registra este teléfono con su letra y nombre actuales (al iniciar y al cambiar ajustes). */
export async function registrarLocal(db: Db): Promise<void> {
  const id = await leerAjuste(db, 'dispositivo_id');
  if (!id) return;
  await registrar(db, { id, letra: await letraLocal(db), nombre: (await leerAjuste(db, 'dispositivo_nombre')) || null });
}

export function porId(db: Db, id: string) {
  return db.get<Dispositivo>('SELECT * FROM dispositivos WHERE id = ?', [id]);
}

export function listarConConteos(db: Db) {
  return db.all<DispositivoConConteos>(
    `SELECT d.*,
       (SELECT COUNT(*) FROM pacientes p WHERE p.dispositivo_id = d.id) AS pacientes,
       (SELECT COUNT(*) FROM atenciones a WHERE a.dispositivo_id = d.id AND a.anulado_at IS NULL) AS atenciones,
       (SELECT COUNT(*) FROM rutas r WHERE r.dispositivo_id = d.id) AS rutas
     FROM dispositivos d ORDER BY d.letra, d.nombre`,
  );
}

/** Texto corto para mostrar el origen: "Teléfono A · Celular de Francisco". */
export function etiquetaDispositivo(d: Pick<Dispositivo, 'letra' | 'nombre'> | null | undefined): string {
  if (!d) return 'Teléfono no identificado';
  return `Teléfono ${d.letra}${d.nombre ? ` · ${d.nombre}` : ''}`;
}

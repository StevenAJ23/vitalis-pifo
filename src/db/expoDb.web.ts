import initSqlJs from 'sql.js/dist/sql-wasm-inline.js';
import { migrar } from './migrations';
import { MotorSqlJs } from './sqljsMotor';
import { DbSerializada, type Db, type MotorSql, type SqlValue } from './types';

/**
 * Versión de escritorio (navegador): SQLite (sql.js) en memoria.
 * - Modo consolidación: nunca se guarda nada (se pierde al cerrar).
 * - Modo consultorio: la base se carga desde la bóveda cifrada y se vuelve a guardar cifrada tras cada cambio.
 */
export const NOMBRE_BD = 'memoria';

export interface EstadoCifrado {
  sqlcipher: boolean;
  version: string | null;
}

type SqlJs = Awaited<ReturnType<typeof initSqlJs>>;

/** Motor cuyo archivo SQLite puede reemplazarse (al abrir la bóveda) y que avisa de cada escritura. */
class MotorReemplazable implements MotorSql {
  private oyentes = new Set<() => void>();
  constructor(public actual: MotorSqlJs) {}
  private avisar() {
    this.oyentes.forEach((f) => f());
  }
  onEscritura(f: () => void) {
    this.oyentes.add(f);
    return () => this.oyentes.delete(f);
  }
  async run(sql: string, params: SqlValue[]) {
    const r = await this.actual.run(sql, params);
    if (r.changes > 0) this.avisar();
    return r;
  }
  all<T>(sql: string, params: SqlValue[]) {
    return this.actual.all<T>(sql, params);
  }
  get<T>(sql: string, params: SqlValue[]) {
    return this.actual.get<T>(sql, params);
  }
  async exec(sql: string) {
    await this.actual.exec(sql);
    if (!/^\s*(BEGIN|SELECT|PRAGMA (foreign_keys|user_version)\s*$)/i.test(sql)) this.avisar();
  }
}

let SQL: SqlJs | null = null;
let motor: MotorReemplazable | null = null;
let instancia: Promise<{ db: Db; cifrado: EstadoCifrado }> | null = null;

async function nuevaBase(bytes?: Uint8Array) {
  if (!SQL) SQL = await initSqlJs();
  const nativa = bytes && bytes.length ? new SQL.Database(bytes) : new SQL.Database();
  nativa.exec('PRAGMA foreign_keys = ON');
  return new MotorSqlJs(nativa);
}

export function abrirBaseDatos() {
  if (!instancia) {
    instancia = (async () => {
      motor = new MotorReemplazable(await nuevaBase());
      const db = new DbSerializada(motor);
      await migrar(db);
      return { db, cifrado: { sqlcipher: false, version: null } };
    })();
    instancia.catch(() => {
      instancia = null;
    });
  }
  return instancia;
}

export async function obtenerDb(): Promise<Db> {
  return (await abrirBaseDatos()).db;
}

export async function eliminarBaseDatos(): Promise<void> {
  instancia = null;
  motor = null;
}

/** Reemplaza la base en memoria por la descifrada de la bóveda y aplica migraciones pendientes. */
export async function cargarBytesBd(bytes: Uint8Array): Promise<void> {
  const { db } = await abrirBaseDatos();
  if (!motor) throw new Error('Base no inicializada');
  motor.actual.db.close();
  motor.actual = await nuevaBase(bytes);
  await migrar(db);
}

export async function exportarBytesBd(): Promise<Uint8Array> {
  await abrirBaseDatos();
  if (!motor) throw new Error('Base no inicializada');
  return motor.actual.db.export();
}

export function alEscribirBd(f: () => void): () => void {
  return motor ? motor.onEscritura(f) : () => undefined;
}

import initSqlJs from 'sql.js';
import path from 'node:path';
import { DbSerializada, type Db } from '../../src/db/types';
import { MotorSqlJs } from '../../src/db/sqljsMotor';
import { migrar } from '../../src/db/migrations';
import { guardarAjuste } from '../../src/repositories/ajustes';
import { crearAdminInicial, aActor } from '../../src/services/authService';
import type { Actor } from '../../src/services/contexto';

let SQL: Awaited<ReturnType<typeof initSqlJs>> | null = null;

/** Base SQLite real en memoria con el mismo esquema/migraciones de la app. */
export async function crearDbPrueba(): Promise<{ db: Db; motor: MotorSqlJs; exportar: () => Uint8Array }> {
  if (!SQL) {
    SQL = await initSqlJs({ locateFile: (f: string) => path.join(path.dirname(require.resolve('sql.js')), f) });
  }
  const nativa = new SQL.Database();
  nativa.exec('PRAGMA foreign_keys = ON');
  const motor = new MotorSqlJs(nativa);
  const db = new DbSerializada(motor);
  await migrar(db);
  await guardarAjuste(db, 'dispositivo_id', 'abcd1234-0000-4000-8000-000000000000');
  await guardarAjuste(db, 'dispositivo_letra', 'A');
  return { db, motor, exportar: () => nativa.export() };
}

/** Reabre una base a partir de su volcado binario (simula cerrar y reabrir la app). */
export async function reabrir(bytes: Uint8Array): Promise<Db> {
  const nativa = new SQL!.Database(bytes);
  nativa.exec('PRAGMA foreign_keys = ON');
  const db = new DbSerializada(new MotorSqlJs(nativa));
  await migrar(db);
  return db;
}

export async function conAdmin(db: Db): Promise<Actor> {
  const u = await crearAdminInicial(db, { nombre: 'Admin Prueba', usuario: 'admin', clave: 'Clave1234' });
  return aActor(u);
}

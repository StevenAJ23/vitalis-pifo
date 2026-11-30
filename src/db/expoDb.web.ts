import initSqlJs from 'sql.js/dist/sql-wasm-inline.js';
import { migrar } from './migrations';
import { MotorSqlJs } from './sqljsMotor';
import { DbSerializada, type Db } from './types';

/**
 * Versión de escritorio (navegador): base SQLite en MEMORIA con sql.js.
 * No se escribe nada en el disco ni en el almacenamiento del navegador: al cerrar o recargar la página los datos
 * importados desaparecen. Por eso no hace falta SQLCipher aquí (no hay datos en reposo).
 */
export const NOMBRE_BD = 'memoria';

export interface EstadoCifrado {
  sqlcipher: boolean;
  version: string | null;
}

let instancia: Promise<{ db: Db; cifrado: EstadoCifrado }> | null = null;

export function abrirBaseDatos() {
  if (!instancia) {
    instancia = (async () => {
      const SQL = await initSqlJs();
      const nativa = new SQL.Database();
      nativa.exec('PRAGMA foreign_keys = ON');
      const db = new DbSerializada(new MotorSqlJs(nativa));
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
}

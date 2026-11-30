import type { Database } from 'sql.js';
import type { MotorSql, SqlValue } from './types';

/**
 * Motor SQLite sobre sql.js (WebAssembly, en memoria). Lo usan la versión de escritorio (navegador) y las pruebas.
 * Al ser en memoria, nada queda escrito en disco: los datos desaparecen al cerrar o recargar.
 */
export class MotorSqlJs implements MotorSql {
  constructor(readonly db: Database) {}

  async run(sql: string, params: SqlValue[]) {
    this.db.run(sql, params);
    const changes = this.db.getRowsModified();
    const id = this.db.exec('SELECT last_insert_rowid() AS id');
    return { changes, lastInsertRowId: Number(id[0]?.values[0]?.[0] ?? 0) };
  }

  async all<T>(sql: string, params: SqlValue[]) {
    const st = this.db.prepare(sql);
    try {
      st.bind(params);
      const out: T[] = [];
      while (st.step()) out.push(st.getAsObject() as T);
      return out;
    } finally {
      st.free();
    }
  }

  async get<T>(sql: string, params: SqlValue[]) {
    return (await this.all<T>(sql, params))[0] ?? null;
  }

  async exec(sql: string) {
    this.db.exec(sql);
  }
}

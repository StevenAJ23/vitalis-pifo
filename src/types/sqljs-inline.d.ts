// sql.js con el WebAssembly incrustado (versión de escritorio): misma API que 'sql.js'.
declare module 'sql.js/dist/sql-wasm-inline.js' {
  import initSqlJs from 'sql.js';
  export default initSqlJs;
}

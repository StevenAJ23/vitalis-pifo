/** Escritorio: no hay almacén seguro del sistema ni base en disco (todo vive en memoria). */
export async function obtenerOCrearClaveBd(): Promise<string> {
  throw new Error('No disponible en la versión de escritorio.');
}

export async function existeClaveBd(): Promise<boolean> {
  return false;
}

export async function eliminarClaveBd(): Promise<void> {
  // nada que eliminar en el navegador
}

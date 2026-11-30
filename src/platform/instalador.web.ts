/** Escritorio: la versión web se actualiza sola al recargar la página; no instala APK. */
export async function descargarEInstalar(
  _url: string,
  _version: string,
  _tamanoEsperado: number | null,
  _onProgreso: (fraccion: number) => void,
): Promise<void> {
  throw new Error('La versión de escritorio se actualiza sola al recargar la página.');
}

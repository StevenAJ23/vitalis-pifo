import * as DocumentPicker from 'expo-document-picker';

/**
 * Escritorio (navegador): exportar = descargar el archivo; abrir = selector de archivos del navegador.
 * No se guarda nada en el almacenamiento del navegador.
 */
function descargar(nombre: string, contenido: string, mimeType: string) {
  const blob = new Blob([contenido], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre.replace(/[^A-Za-z0-9._-]/g, '_');
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function compartirTexto(nombre: string, contenido: string, mimeType: string, _titulo: string): Promise<void> {
  descargar(nombre, contenido, mimeType);
}

export function limpiarExportes(): void {
  // sin archivos temporales en el navegador
}

export interface RespaldoLocal {
  nombre: string;
  uri: string;
  tamano: number | null;
}

export async function guardarRespaldoLocal(nombre: string, contenido: string): Promise<RespaldoLocal> {
  descargar(nombre, contenido, 'application/octet-stream');
  return { nombre, uri: '', tamano: contenido.length };
}

export function listarRespaldosLocales(): RespaldoLocal[] {
  return [];
}

export async function leerArchivo(_uri: string): Promise<string> {
  throw new Error('Use "Elegir archivo" para abrir un respaldo.');
}

export function eliminarArchivo(_uri: string): void {
  // no hay respaldos guardados en el navegador
}

export async function compartirArchivo(_uri: string, _titulo: string): Promise<void> {
  throw new Error('No disponible en la versión de escritorio.');
}

async function textoDe(a: DocumentPicker.DocumentPickerAsset): Promise<string> {
  if (a.file) return a.file.text();
  const r = await fetch(a.uri);
  return r.text();
}

export async function elegirArchivoTexto(): Promise<{ nombre: string; contenido: string } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: false });
  if (r.canceled || !r.assets?.length) return null;
  return { nombre: r.assets[0].name, contenido: await textoDe(r.assets[0]) };
}

export async function elegirVariosArchivosTexto(): Promise<{ nombre: string; contenido: string }[]> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: true });
  if (r.canceled || !r.assets?.length) return [];
  const out: { nombre: string; contenido: string }[] = [];
  for (const a of r.assets) out.push({ nombre: a.name, contenido: await textoDe(a) });
  return out;
}

export function espacioLibreBytes(): number | null {
  return null;
}

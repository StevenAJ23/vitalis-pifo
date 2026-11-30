/**
 * Bóveda cifrada de la versión de escritorio (consultorio). En el celular no se usa: allí la base ya está cifrada
 * con SQLCipher y su clave vive en el Keystore. Estas funciones son no-op en Android/iOS y en las pruebas.
 */
export function bovedaHabilitada(): boolean {
  return false;
}

/** Protege la clave de la base con la contraseña del usuario (alta, cambio o restablecimiento de contraseña). */
export async function registrarCredencialBoveda(_usuarioId: string, _usuario: string, _clave: string): Promise<void> {
  // sin bóveda en el celular
}

export async function quitarCredencialBoveda(_usuario: string): Promise<void> {
  // sin bóveda en el celular
}

export function habilitarBoveda(): void {
  // sin bóveda en el celular
}

export async function existeBoveda(): Promise<boolean> {
  return false;
}

export async function abrirBoveda(_usuario: string, _clave: string): Promise<Uint8Array> {
  throw new Error('Disponible solo en la versión de escritorio.');
}

export async function guardarBoveda(_base: Uint8Array): Promise<void> {
  // sin bóveda en el celular
}

export function cerrarBoveda(): void {
  // sin bóveda en el celular
}

export async function borrarBoveda(): Promise<void> {
  // sin bóveda en el celular
}

export async function solicitarPersistencia(): Promise<boolean> {
  return false;
}

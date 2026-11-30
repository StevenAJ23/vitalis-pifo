import { ErrorNegocio } from '../services/contexto';

/** Escritorio: el acceso con huella/rostro/PIN es exclusivo de la app del celular. */
export interface DisponibilidadBiometria {
  disponible: boolean;
  nombre: string;
  motivo: string | null;
}

export async function disponibilidad(): Promise<DisponibilidadBiometria> {
  return { disponible: false, nombre: 'huella o PIN', motivo: 'Disponible solo en la app del celular.' };
}

export async function activar(_usuarioId: string): Promise<string> {
  throw new ErrorNegocio('Disponible solo en la app del celular.');
}

export async function obtenerToken(_usuarioId: string, _mensaje?: string): Promise<string> {
  throw new ErrorNegocio('Disponible solo en la app del celular.');
}

export async function eliminar(_usuarioId: string): Promise<void> {
  // sin almacén seguro en el navegador
}

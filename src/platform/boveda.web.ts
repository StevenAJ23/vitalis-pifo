import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { aBase64, desdeBase64, utf8 } from '../security/encoding';

/**
 * Bóveda del consultorio (navegador): la base SQLite completa se guarda en IndexedDB CIFRADA con AES-256-GCM.
 *
 * Cifrado en sobre (envelope):
 *  - Una clave de datos (DEK, 256 bits aleatorios) cifra la base.
 *  - Para cada usuario, la DEK se guarda envuelta con una clave derivada de SU contraseña (PBKDF2-SHA256).
 *  - Sin usuario y contraseña válidos no se puede descifrar nada; la DEK solo existe en memoria durante la sesión.
 */
const NOMBRE_IDB = 'vitalis-pifo-consultorio';
const ITER = 200_000;

interface Envoltura {
  id: string;
  sal: string;
  iter: number;
  nonce: string;
  dek: string;
}

interface Meta {
  version: 1;
  creado: number;
  credenciales: Record<string, Envoltura>; // clave: usuario en minúsculas
}

let dek: Uint8Array | null = null;
let habilitada = false;

/* ------------------------------ IndexedDB ------------------------------ */

function abrirIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(NOMBRE_IDB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function leer<T>(clave: string): Promise<T | undefined> {
  const idb = await abrirIdb();
  return new Promise((resolve, reject) => {
    const r = idb.transaction('kv', 'readonly').objectStore('kv').get(clave);
    r.onsuccess = () => resolve(r.result as T | undefined);
    r.onerror = () => reject(r.error);
  });
}

async function escribir(valores: Record<string, unknown>): Promise<void> {
  const idb = await abrirIdb();
  return new Promise((resolve, reject) => {
    const tx = idb.transaction('kv', 'readwrite');
    for (const [k, v] of Object.entries(valores)) tx.objectStore('kv').put(v, k);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* ------------------------------ Criptografía ------------------------------ */

function aleatorio(n: number): Uint8Array {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return b;
}

async function derivar(clave: string, sal: Uint8Array, iter: number): Promise<Uint8Array> {
  return pbkdf2Async(sha256, utf8(clave), sal, { c: iter, dkLen: 32, asyncTick: 20 });
}

async function envolver(usuarioId: string, clave: string): Promise<Envoltura> {
  if (!dek) throw new Error('La bóveda no está abierta.');
  const sal = aleatorio(16);
  const nonce = aleatorio(12);
  const kek = await derivar(clave, sal, ITER);
  const cifrada = gcm(kek, nonce, utf8(`dek|${usuarioId}`)).encrypt(dek);
  kek.fill(0);
  return { id: usuarioId, sal: aBase64(sal), iter: ITER, nonce: aBase64(nonce), dek: aBase64(cifrada) };
}

/* ------------------------------ API ------------------------------ */

export function bovedaHabilitada(): boolean {
  return habilitada;
}

/** Activa el modo consultorio (a partir de aquí las credenciales nuevas quedan en la bóveda). */
export function habilitarBoveda(): void {
  habilitada = true;
}

export async function existeBoveda(): Promise<boolean> {
  try {
    return !!(await leer<Meta>('meta'));
  } catch {
    return false;
  }
}

/** Desbloquea la DEK con usuario y contraseña. Devuelve la base descifrada. Lanza si no corresponde. */
export async function abrirBoveda(usuario: string, clave: string): Promise<Uint8Array> {
  const meta = await leer<Meta>('meta');
  const env = meta?.credenciales[usuario.trim().toLowerCase()];
  if (!meta || !env) throw new Error('Usuario o contraseña incorrectos.');
  const kek = await derivar(clave, desdeBase64(env.sal), env.iter);
  let clara: Uint8Array;
  try {
    clara = gcm(kek, desdeBase64(env.nonce), utf8(`dek|${env.id}`)).decrypt(desdeBase64(env.dek));
  } catch {
    throw new Error('Usuario o contraseña incorrectos.');
  } finally {
    kek.fill(0);
  }
  dek = clara;
  habilitada = true;
  const datos = await leer<{ nonce: string; ct: string }>('datos');
  if (!datos) return new Uint8Array();
  return gcm(dek, desdeBase64(datos.nonce), utf8('base')).decrypt(desdeBase64(datos.ct));
}

/** Guarda la base completa cifrada con la DEK. */
export async function guardarBoveda(base: Uint8Array): Promise<void> {
  if (!dek) return;
  const nonce = aleatorio(12);
  const ct = gcm(dek, nonce, utf8('base')).encrypt(base);
  await escribir({ datos: { nonce: aBase64(nonce), ct: aBase64(ct), guardado: Date.now() } });
}

/**
 * Registra (o actualiza) la envoltura de la DEK para un usuario. Si la bóveda aún no existe (primer
 * administrador), crea una DEK nueva.
 */
export async function registrarCredencialBoveda(usuarioId: string, usuario: string, clave: string): Promise<void> {
  if (!habilitada) return;
  if (!dek) dek = aleatorio(32);
  const meta: Meta = (await leer<Meta>('meta')) ?? { version: 1, creado: Date.now(), credenciales: {} };
  meta.credenciales[usuario.trim().toLowerCase()] = await envolver(usuarioId, clave);
  await escribir({ meta });
}

export async function quitarCredencialBoveda(usuario: string): Promise<void> {
  if (!habilitada) return;
  const meta = await leer<Meta>('meta');
  if (!meta) return;
  delete meta.credenciales[usuario.trim().toLowerCase()];
  await escribir({ meta });
}

/** Cierra la sesión: la DEK se borra de la memoria. */
export function cerrarBoveda(): void {
  dek?.fill(0);
  dek = null;
}

/** Elimina por completo los datos del consultorio de este navegador. */
export async function borrarBoveda(): Promise<void> {
  cerrarBoveda();
  await new Promise<void>((resolve, reject) => {
    const r = indexedDB.deleteDatabase(NOMBRE_IDB);
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
    r.onblocked = () => resolve();
  });
}

/** Pide al navegador que no borre estos datos por falta de espacio. */
export async function solicitarPersistencia(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

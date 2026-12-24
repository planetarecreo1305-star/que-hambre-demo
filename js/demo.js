// Demo sin Google: el mismo código del servidor corre en el teléfono y guarda en localStorage.
// Cada teléfono tiene sus propios datos. No sirve para pedidos reales.
import { motor } from './motor.js';

// Sube el número al cambiar el menú de ejemplo: el teléfono vuelve a crear los datos.
const LLAVE = 'qh_demo11';
let e;

// No es SHA-256: aquí las claves y los datos viven en el mismo teléfono.
const huella = (s) => Array.from({ length: 8 }, (_, n) => {
  let x = 2166136261 ^ n;
  for (const c of String(s)) x = Math.imul(x ^ c.codePointAt(0), 16777619);
  return [24, 16, 8, 0].map((b) => (x >>> b) & 255);
}).flat();

function hoja(nombre) {
  const filas = () => e.hojas[nombre];
  const h = {
    getLastRow: () => filas().length,
    getMaxRows: () => 1e9,
    getMaxColumns: () => 100,
    insertRowsAfter() {}, insertColumnsAfter() {},
    clearContents: () => { filas().length = 0; return h; },
    getRange: (r, c, nr = 1, nc = 1) => ({
      setNumberFormat() { return this; },
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => filas()[r - 1 + i]?.[c - 1 + j] ?? '')),
      setValues: (v) => v.forEach((fila, i) => fila.forEach((x, j) => {
        while (filas().length < r + i) filas().push([]);
        filas()[r - 1 + i][c - 1 + j] = typeof x === 'string' && x.startsWith("'") ? x.slice(1) : x;
      })),
    }),
  };
  return h;
}

// El "id" de un archivo es el propio archivo (data:...), así las fotos se ven sin Drive.
const archivo = (id) => ({
  getId: () => id, setSharing() {}, setTrashed() {},
  getBlob: () => ({ getContentType: () => id.slice(5, id.indexOf(';')), getBytes: () => bytes(id.slice(id.indexOf(',') + 1)) }),
});
const bytes = (b64) => Array.from(atob(b64), (c) => c.charCodeAt(0));
const base64 = (b) => btoa(Array.from(b, (n) => String.fromCharCode(n & 255)).join(''));
const carpeta = { createFile: (blob) => archivo(`data:${blob.tipo};base64,${base64(blob.bytes)}`) };
const almacen = (dato) => ({
  get: (k) => e[dato][k] ?? null, put: (k, v) => { e[dato][k] = String(v); }, remove: (k) => { delete e[dato][k]; },
  getProperty: (k) => e[dato][k] ?? null, setProperty: (k, v) => { e[dato][k] = String(v); },
  deleteProperty: (k) => { delete e[dato][k]; }, getKeys: () => Object.keys(e[dato]),
});

const servidor = motor({
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (n) => (e.hojas[n] ? hoja(n) : null), insertSheet: (n) => { e.hojas[n] = []; return hoja(n); } }), flush() {} },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  CacheService: { getScriptCache: () => almacen('cache') },
  PropertiesService: { getScriptProperties: () => almacen('props') },
  Utilities: {
    getUuid: () => crypto.randomUUID(),
    formatDate: (d, zona) => new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d),
    DigestAlgorithm: { SHA_256: 1 },
    computeDigest: (_a, s) => huella(s),
    base64Decode: bytes, base64Encode: base64,
    newBlob: (b, tipo) => ({ bytes: b, tipo }),
  },
  DriveApp: { Access: {}, Permission: {}, getFoldersByName: () => ({ hasNext: () => true, next: () => carpeta }), createFolder: () => carpeta, getFileById: archivo },
  ContentService: { MimeType: {}, createTextOutput: (s) => ({ contenido: s, setMimeType() { return this; } }) },
  Logger: { log() {} },
});

function cargar() {
  const g = localStorage.getItem(LLAVE);
  if (g) { e = JSON.parse(g); return; }
  ['qh_pedidos', 'qh_carrito', 'qh_clave'].forEach((k) => localStorage.removeItem(k));
  e = { hojas: {}, props: {}, cache: {} };
  e.claves = servidor.sembrar();
  guardar();
}
const guardar = () => localStorage.setItem(LLAVE, JSON.stringify(e));

export function claves() { cargar(); return e.claves; }

export function responder(cuerpo) {
  cargar();
  const r = servidor.doPost({ postData: { contents: cuerpo } }).contenido;
  try { guardar(); } catch { return JSON.stringify({ ok: false, codigo: 'ERROR', error: 'El teléfono no tiene espacio para más datos de la demo' }); }
  return r;
}

const real = globalThis.fetch;
globalThis.fetch = (url, opciones) => (url === 'demo:api' ? Promise.resolve(new Response(responder(opciones.body))) : real(url, opciones));

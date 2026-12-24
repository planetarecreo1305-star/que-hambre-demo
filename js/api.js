import { API } from './config.js';

export async function api(accion, datos, token) {
  let r;
  try {
    // text/plain evita la consulta previa (CORS) que Apps Script no responde.
    const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion, datos, token }) });
    r = await res.json();
  } catch {
    throw Object.assign(new Error('Sin conexión. Revisa tu internet e intenta otra vez.'), { codigo: 'SIN_CONEXION' });
  }
  if (!r.ok) throw Object.assign(new Error(r.error), { codigo: r.codigo });
  return r.datos;
}

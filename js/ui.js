// Piezas comunes. Todo texto entra como nodo de texto (nunca HTML).
import { cambiarTema, temaActual } from './tema.js';

export function h(tag, props, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value' || k === 'checked') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}

const TRAZOS = {
  sol: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19', luna: 'M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z',
  corazon: 'M12 20s-8-5-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6-8 11-8 11z',
  inicio: 'M3 11l9-8 9 8M5 10v10h14V10', buscar: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5',
  pedidos: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', premio: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7S9 2 7 4s2 3 5 3zm0 0s3-5 5-3-2 3-5 3z',
  atras: 'M15 5l-7 7 7 7', mas: 'M12 5v14M5 12h14', menos: 'M5 12h14', enviar: 'M4 12l16-8-6 16-3-6z',
  plato: 'M4 13h16a8 8 0 00-16 0zM2 17h20M12 3v2', estrella: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2L3 9.7l6.2-.9z',
  arriba: 'M6 15l6-6 6 6', abajo: 'M6 9l6 6 6-6', pin: 'M12 21s7-6 7-12a7 7 0 10-14 0c0 6 7 12 7 12zM12 7a2 2 0 100 4 2 2 0 000-4z'
};
export function icono(nombre, tam = 24) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
  for (const [k, v] of Object.entries({ width: tam, height: tam, viewBox: '0 0 24 24', fill: nombre === 'estrella' ? 'currentColor' : 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  p.setAttribute('d', TRAZOS[nombre]);
  s.append(p);
  return s;
}

export const marca = () => h('span', { class: 'marca' }, h('img', { src: 'img/letrero.svg', alt: 'qué hambre!', width: 709, height: 216 }));

export const dinero = (c) => '$' + (c / 100).toFixed(2);

export function aviso(texto, mal) {
  document.querySelector('.aviso')?.remove();
  const a = h('div', { class: 'aviso' + (mal ? ' mal' : ''), role: mal ? 'alert' : 'status' }, texto);
  document.body.append(a);
  setTimeout(() => a.remove(), 4500);
}

// Botón que se desactiva mientras trabaja y muestra el error si falla.
export function boton(texto, accion, props = {}) {
  return h('button', { type: 'button', ...props, onclick: async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true;
    try { await accion(b); } catch (e) { aviso(e.message, true); } finally { b.disabled = false; }
  } }, texto);
}

export function hoja(titulo, ...contenido) {
  const antes = document.activeElement;
  const cerrar = () => { velo.remove(); removeEventListener('keydown', tecla); velo.alCerrar?.(); antes?.focus?.(); };
  const tecla = (e) => e.key === 'Escape' && cerrar();
  const panel = h('div', { class: 'hoja pila', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo },
    h('div', { class: 'entre' }, h('h3', {}, titulo), h('button', { type: 'button', class: 'plano', onclick: () => cerrar() }, 'Cerrar')), ...contenido);
  const velo = h('div', { class: 'velo', onclick: (e) => e.target === velo && cerrar() }, panel);
  addEventListener('keydown', tecla);
  document.body.append(velo);
  panel.querySelector('button').focus();
  velo.cerrar = cerrar;
  return velo;
}

export function campo(etiqueta, props = {}, tag = 'input') {
  const control = h(tag, props);
  const e = h('label', {}, etiqueta, control);
  e.control_ = control;
  return e;
}

export const foto = (p, clase) => p.foto
  ? h('img', { class: clase, src: p.foto, alt: p.nombre, loading: 'lazy', width: 320, height: 200 })
  : h('div', { class: clase, role: 'img', 'aria-label': p.nombre + ' (sin foto)' }, icono('plato', 32));

export const esqueleto = () => h('div', { class: 'pila' }, h('div', { class: 'esqueleto' }), h('div', { class: 'esqueleto' }), h('div', { class: 'esqueleto' }));

export function barra(items, actual) {
  return h('nav', { class: 'barra', 'aria-label': 'Secciones' }, items.map(([ruta, nombre, ico]) =>
    h('a', { href: ruta, 'aria-current': ruta === actual ? 'page' : false }, icono(ico), nombre)));
}

// Repite cada ms mientras la pantalla esté visible; devuelve la función para detener.
export function cada(ms, fn) {
  let vivo = true, t;
  const vuelta = async () => {
    if (!document.hidden) await fn().catch(() => {});
    if (vivo) t = setTimeout(vuelta, ms);
  };
  t = setTimeout(vuelta, ms);
  return () => { vivo = false; clearTimeout(t); };
}

// Reduce fotos antes de subirlas. Devuelve {tipo, base64}.
export async function prepararArchivo(file, lado = 1400) {
  if (file.type === 'application/pdf') return { tipo: file.type, base64: await aBase64(file) };
  let img;
  try { img = await createImageBitmap(file); } catch { throw new Error('Ese archivo no es una foto que podamos leer'); }
  const k = Math.min(1, lado / Math.max(img.width, img.height));
  const c = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { tipo: 'image/jpeg', base64: c.toDataURL('image/jpeg', 0.82).split(',')[1] };
}
const aBase64 = (f) => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = mal; r.readAsDataURL(f); });

export const ESTADOS = {
  por_confirmar: 'Esperando al restaurante', por_pagar: 'Falta tu pago', en_revision: 'Verificando pago',
  pagado: 'Pago verificado', preparado: 'Comida lista', en_camino: '¡En camino!', entregado: 'Entregado',
  rechazado: 'No disponible', cancelado: 'Cancelado'
};
// Cifra grande al estilo Apple: trazo fino, con el signo y los centavos pequeños.
export function cifra(centavos) {
  const [entero, decimales] = dinero(centavos).replace('$', '').split('.');
  return h('span', { class: 'cifra', role: 'text', 'aria-label': dinero(centavos) },
    h('small', {}, '$'), entero, h('small', {}, '.' + decimales));
}

// Logo del restaurante. Los de las cartas son .png; un local nuevo sin logo muestra su inicial.
const CON_CARTA = ['r7', 'r15', 'r16', 'r17', 'r18', 'r19', 'r20'];
export const logo = (id, nombre, clase = '') => (/^r([1-9]|1\d|20)$/.test(id)
  ? h('img', { class: 'logo-local ' + clase, src: `img/logos/${id}.${CON_CARTA.includes(id) ? 'png' : 'svg'}`, alt: '', loading: 'lazy', width: 48, height: 48 })
  : h('span', { class: 'logo-local ' + clase, 'aria-hidden': 'true' }, String(nombre || '?').charAt(0).toUpperCase()));

export const insignia = (estado) => h('span', { class: 'estado' + (estado === 'entregado' ? ' ok' : ['rechazado', 'cancelado'].includes(estado) ? ' mal' : '') }, ESTADOS[estado]);

// iPhone solo aplica el estado "presionado" si hay un escucha de toque.
if (typeof addEventListener === 'function') addEventListener('touchstart', () => {}, { passive: true });

// Botón redondo que alterna día y noche; muestra a dónde vas a cambiar.
export function botonTema() {
  const b = h('button', { type: 'button', class: 'boton-tema', onclick: () => { cambiarTema(); pintar(); } });
  const pintar = () => {
    const oscuro = temaActual() === 'oscuro';
    b.setAttribute('aria-label', oscuro ? 'Cambiar a modo día' : 'Cambiar a modo oscuro');
    b.replaceChildren(icono(oscuro ? 'sol' : 'luna', 22));
  };
  pintar();
  return b;
}

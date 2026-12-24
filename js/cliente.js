import { api } from './api.js';
import { interpretar, saludo, coincide, mezclar } from './chat.js';
import { pintar } from './qr.js';
import { h, marca, icono, dinero, aviso, boton, campo, foto, esqueleto, barra, cada, prepararArchivo, ESTADOS, insignia, cifra, logo, botonTema } from './ui.js';
import { dibujo, ordenar } from './iconos.js';

const raiz = document.getElementById('app');
const leer = (k, v) => { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } };
const guardar = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const perfil = () => leer('qh_perfil', {});
const carrito = () => leer('qh_carrito', []);
const misPedidos = () => leer('qh_pedidos', []);
const filtro = { texto: '', categoria: '', maximo: 2000, conEnvio: false };
let catalogo = null, detener = null;

const vigente = (p) => (p.promoActiva && p.precioPromo > 0 && p.precioPromo < p.precio ? p.precioPromo : p.precio);
async function traerCatalogo() { catalogo = await api('catalogo'); return catalogo; }

const cabecera = (titulo, volver) => h('header', { class: 'fila' },
  volver && h('a', { class: 'btn icono-btn atras', href: volver, 'aria-label': 'Volver' }, icono('atras')),
  h('h1', {}, titulo));
const precio = (p) => h('span', { class: 'precio' }, vigente(p) < p.precio && h('span', { class: 'tachado' }, dinero(p.precio)), dinero(vigente(p)));
const libre = (p) => p.disponible && p.abierto;
const motivoNo = (p) => (!p.abierto ? 'Cerrado' : 'Agotado');

function filaPlato(p) {
  return h('a', { class: 'btn plato' + (libre(p) ? '' : ' apagado'), href: '#plato/' + p.id },
    foto(p, 'mini'),
    h('span', { class: 'crece' }, h('h3', {}, p.nombre), h('span', { class: 'sub local' }, logo(p.restauranteId, p.restaurante, 'chico'), p.restaurante),
      libre(p) ? precio(p) : h('span', { class: 'estado mal' }, motivoNo(p))));
}
const vacio = (texto, accion) => h('div', { class: 'vacio pila' }, h('p', {}, texto), accion);
const irA = (texto, ruta) => h('a', { class: 'btn', href: ruta }, texto);

// ---------- Chat simulado de WhatsApp ----------
function chat(app) {
  const caja = h('div', { class: 'pila', 'aria-live': 'polite' });
  const entrada = h('input', { 'aria-label': 'Escribe un mensaje', placeholder: 'Escribe «hola»', autocomplete: 'off' });
  let paso = 'hola';
  const decir = (texto, mia, extra) => { caja.append(h('div', { class: 'burbuja' + (mia ? ' mia' : '') }, texto, extra)); scrollTo(0, document.body.scrollHeight); };
  const ordenar = (ruta = '#explorar', texto = 'Ordenar') => h('p', {}, h('a', { class: 'btn ancho-total', href: ruta }, texto));
  const responder = (t) => {
    if (paso === 'hola') {
      const n = perfil().nombre;
      if (n) { paso = 'antojo'; return decir(saludo(n, true), false, ordenar()); }
      paso = 'nombre';
      return decir('¡Hola! Soy el asistente de qué hambre! ¿Cómo te llamas?');
    }
    if (paso === 'nombre') {
      guardar('qh_perfil', { ...perfil(), nombre: t.slice(0, 60) });
      paso = 'antojo';
      return decir(saludo(t.slice(0, 60), false), false, ordenar());
    }
    const q = interpretar(t);
    const ruta = `#explorar?q=${encodeURIComponent(q.texto)}&max=${q.maximo || 2000}`;
    decir('¡Excelente! Abre el menú y elige tu favorita.', false, ordenar(ruta, q.texto ? `Ver ${q.texto}` : 'Ver el menú'));
  };
  const enviar = (e) => {
    e.preventDefault();
    const t = entrada.value.trim();
    if (!t) return;
    entrada.value = '';
    decir(t, true);
    setTimeout(() => responder(t), 120);
  };
  app.append(h('div', { class: 'entre' }, marca(), h('a', { class: 'btn plano', href: '#inicio' }, 'Ir al menú')),
    h('img', { class: 'logo', src: 'img/logo.png', alt: 'qué hambre! Directo a tu puerta', width: 150, height: 150 }),
    h('p', { class: 'sub', style: 'text-align:center' }, 'Demo: así se vería la conversación por WhatsApp.'), h('br'), caja,
    h('form', { class: 'escribir', onsubmit: enviar }, entrada, h('button', { class: 'icono-btn', 'aria-label': 'Enviar' }, icono('enviar'))));
}

// ---------- Catálogo ----------
// Tarjeta grande de restaurante: foto de portada, nombre, envío y corazón para guardarlo.
const PORTADAS = { r7: 'nami', r15: 'maison', r16: 'brasa', r17: 'forno', r18: 'tierra', r19: 'marea', r20: 'agave' };
const favoritos = () => leer('qh_favoritos', []);
function tarjetaLocal(r, c) {
  const platos = c.platos.filter((p) => p.restauranteId === r.id);
  const portada = PORTADAS[r.id] ? { nombre: r.nombre, foto: `img/${PORTADAS[r.id]}-portada.jpg` } : platos.find((p) => p.foto) || { nombre: r.nombre };
  const corazon = h('button', { type: 'button', class: 'corazon', 'aria-label': 'Favorito: ' + r.nombre, 'aria-pressed': String(favoritos().includes(r.id)), onclick: () => {
    const era = favoritos().includes(r.id);
    guardar('qh_favoritos', era ? favoritos().filter((x) => x !== r.id) : [...favoritos(), r.id]);
    corazon.setAttribute('aria-pressed', String(!era));
  } }, icono('corazon', 24));
  return h('article', { class: 'local-grande' + (r.abierto ? '' : ' cerrado') },
    h('a', { class: 'btn local-enlace', href: '#explorar?q=' + encodeURIComponent(r.nombre) + '&max=2000' },
      h('span', { class: 'portada' }, foto(portada, 'foto'),
        platos.some((p) => libre(p) && vigente(p) < p.precio) ? h('span', { class: 'oferta' }, 'En oferta') : '',
        r.abierto ? '' : h('span', { class: 'velo-cerrado' }, 'Cerrado')),
      h('span', { class: 'local' }, logo(r.id, r.nombre), h('span', { class: 'crece' }, h('h3', {}, r.nombre),
        h('span', { class: 'sub' }, r.abierto ? `Envío ${dinero(c.envio)} · Desde ${dinero(Math.min(...platos.map(vigente)))} · ${r.horario}` : `Cerrado · Atiende ${r.horario}`)))),
    corazon);
}

async function inicio(app) {
  const c = await traerCatalogo();
  const categorias = ordenar(new Set(c.platos.map((p) => p.categoria)));
  const buscar = h('input', { type: 'search', 'aria-label': 'Buscar platos o restaurantes', placeholder: 'Buscar platos o restaurantes',
    onchange: (e) => { location.hash = '#explorar?q=' + encodeURIComponent(e.target.value) + '&max=2000'; } });
  const promos = c.platos.filter((p) => libre(p) && vigente(p) < p.precio);
  app.append(
    h('div', { class: 'fila' }, marca()),
    h('div', { class: 'entre entrega' }, h('p', { class: 'sub' }, `ENTREGAR EN CHONE · ${perfil().direccion || 'Mi domicilio'}`), botonTema()),
    h('h1', {}, '¿Qué te apetece hoy?'), h('br'), buscar, h('br'), h('br'),
    h('nav', { class: 'comidas', 'aria-label': 'Categorías' }, categorias.map((cat) => h('a', { class: 'btn comida', href: '#explorar?c=' + encodeURIComponent(cat) + '&max=2000' }, dibujo(cat), h('span', {}, cat)))),
    h('a', { class: 'btn ancho-total banner', href: '#premios', style: 'display:block' },
      h('small', {}, 'HAMBRE CLUB'), h('h2', { style: 'margin:4px 0' }, 'La sexta tiene premio.'), h('span', {}, '5 compras en tu restaurante favorito')),
    promos.length ? h('div', {}, h('h2', {}, 'Ofertas de hoy'), h('div', { class: 'pila' }, promos.map(filaPlato))) : '',
    h('h2', {}, 'Populares en Chone'),
    h('div', { class: 'rejilla' }, mezclar(c.platos.filter(libre)).slice(0, 6).map((p) =>
      h('a', { class: 'btn plato vert', href: '#plato/' + p.id }, foto(p, 'foto'), h('h3', {}, p.nombre), h('span', { class: 'sub local' }, logo(p.restauranteId, p.restaurante, 'chico'), p.restaurante), precio(p)))),
    h('h2', {}, 'Restaurantes'),
    h('div', { class: 'pila locales' }, [...c.restaurantes].sort((a, b) => b.abierto - a.abierto || favoritos().includes(b.id) - favoritos().includes(a.id)).map((r) => tarjetaLocal(r, c))));
}

async function explorar(app, params) {
  Object.assign(filtro, { texto: params.get('q') ?? '', categoria: params.get('c') ?? '', maximo: Number(params.get('max')) || filtro.maximo });
  const c = await traerCatalogo();
  const filas = new Map(); // cada tarjeta se crea una sola vez y se reutiliza
  const fila = (p) => filas.get(p.id) || filas.set(p.id, filaPlato(p)).get(p.id);
  let cuadro = 0;
  const despues = () => { cancelAnimationFrame(cuadro); tope.replaceChildren(cifra(filtro.maximo)); cuadro = requestAnimationFrame(() => pintarLista()); };
  const lista = h('div', { class: 'pila' }), cuenta = h('p', { class: 'sub', role: 'status' }), tope = h('b', { class: 'precio' });
  const pintarLista = () => {
    const r = c.platos.filter((p) => coincide(p, filtro.texto)
      && (!filtro.categoria || p.categoria === filtro.categoria)
      && vigente(p) + (filtro.conEnvio ? c.envio : 0) <= filtro.maximo);
    const mezcla = [...mezclar(r.filter(libre)), ...mezclar(r.filter((p) => !libre(p)))];
    tope.replaceChildren(cifra(filtro.maximo));
    cuenta.textContent = r.length === 1 ? '1 opción' : `${r.length} opciones`;
    limpiar.hidden = !(filtro.texto || filtro.categoria || filtro.conEnvio || filtro.maximo < 2000);
    lista.replaceChildren(...(r.length ? mezcla.map(fila) : [vacio('Nada con ese presupuesto. Sube el máximo o cambia la búsqueda.')]));
  };
  const limpiar = h('button', { type: 'button', class: 'restablecer', hidden: true, onclick: () => {
    Object.assign(filtro, { texto: '', categoria: '', maximo: 2000, conEnvio: false });
    buscador.value = ''; rango.value = 2000;
    [...comidas.children].forEach((b) => b.setAttribute('aria-pressed', 'false'));
    [...segmento.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === 0)));
    pintarLista();
  } }, 'Restablecer');
  const modo = (conEnvio, texto) => h('button', { type: 'button', 'aria-pressed': String(filtro.conEnvio === conEnvio), onclick: (e) => {
    filtro.conEnvio = conEnvio;
    [...e.currentTarget.parentNode.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    pintarLista();
  } }, texto);
  // Iconos de categoría: un toque filtra, otro toque en el mismo quita el filtro.
  const elegir = (cat) => {
    filtro.categoria = filtro.categoria === cat ? '' : cat;
    [...comidas.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === filtro.categoria)));
    pintarLista();
  };
  const comidas = h('div', { class: 'comidas', role: 'group', 'aria-label': 'Categorías' }, ordenar(new Set(c.platos.map((p) => p.categoria))).map((cat) =>
    h('button', { type: 'button', class: 'comida', 'data-cat': cat, 'aria-pressed': String(filtro.categoria === cat), onclick: () => elegir(cat) }, dibujo(cat), h('span', {}, cat))));
  const buscador = h('input', { type: 'search', 'aria-label': 'Buscar', placeholder: 'Buscar platos o restaurantes', value: filtro.texto, oninput: (e) => { filtro.texto = e.target.value; pintarLista(); } });
  const rango = h('input', { type: 'range', min: 200, max: 2000, step: 50, value: filtro.maximo, 'aria-label': 'Presupuesto máximo en centavos', oninput: (e) => { filtro.maximo = Number(e.target.value); despues(); } });
  const segmento = h('div', { class: 'segmento deslizante' }, modo(false, 'Solo plato'), modo(true, 'Con envío'));
  app.append(cabecera('Explorar', '#inicio'), h('br'),
    buscador,
    comidas,
    h('div', { class: 'carta pila presupuesto', style: 'margin:12px 0' },
      h('div', { class: 'entre' }, h('span', {}, 'Presupuesto máximo'), tope),
      rango, segmento),
    h('div', { class: 'entre resultados' }, cuenta, limpiar), lista);
  pintarLista();
  // La categoría elegida queda a la vista, sin mover la página hacia abajo.
  const activa = comidas.querySelector('[aria-pressed=true]');
  if (activa) requestAnimationFrame(() => { comidas.scrollLeft = activa.offsetLeft - comidas.offsetLeft - 120; });
}

async function detalle(app, id) {
  const c = await traerCatalogo();
  const p = c.platos.find((x) => x.id === id);
  if (!p) return app.append(cabecera('Plato', '#inicio'), vacio('Ese plato ya no está.'));
  let cantidad = 1;
  const num = h('b', { 'aria-live': 'polite' }, '1'), total = h('span');
  const casillas = (p.extras || []).map((x) => ({ x, el: h('input', { type: 'checkbox', onchange: () => calcular() }) }));
  const calcular = () => {
    num.textContent = cantidad;
    total.textContent = dinero((vigente(p) + casillas.filter((k) => k.el.checked).reduce((a, k) => a + k.x.precio, 0)) * cantidad);
  };
  const paso = (d, nombre, ico) => h('button', { type: 'button', class: 'sec icono-btn', 'aria-label': nombre, onclick: () => { cantidad = Math.min(20, Math.max(1, cantidad + d)); calcular(); } }, icono(ico));
  const agregar = () => {
    let k = carrito();
    if (k.length && k[0].restauranteId !== p.restauranteId) {
      if (!confirm('Tu carrito es de otro restaurante. ¿Vaciarlo y empezar aquí?')) return;
      k = [];
    }
    k.push({ platoId: p.id, restauranteId: p.restauranteId, cantidad, extras: casillas.filter((x) => x.el.checked).map((x) => x.x.id) });
    guardar('qh_carrito', k);
    location.hash = '#carrito';
  };
  app.append(cabecera(p.nombre, '#explorar'), h('br'), foto(p, 'foto'),
    h('div', { class: 'entre', style: 'margin-top:12px' }, h('span', { class: 'sub local' }, logo(p.restauranteId, p.restaurante), p.restaurante), precio(p)),
    h('p', {}, p.descripcion),
    casillas.length ? h('div', {}, h('h2', {}, 'Personaliza tu pedido'), h('div', { class: 'carta' }, casillas.map((k) =>
      h('label', { class: 'opcion' }, h('span', {}, `${k.x.nombre} +${dinero(k.x.precio)}`), k.el)))) : '',
    h('div', { class: 'entre', style: 'margin:20px 0' }, h('span', {}, 'Cantidad'), h('div', { class: 'fila' }, paso(-1, 'Quitar uno', 'menos'), num, paso(1, 'Agregar uno', 'mas'))),
    h('button', { type: 'button', class: 'ancho-total', disabled: !libre(p), onclick: agregar }, libre(p) ? h('span', {}, 'Agregar · ', total) : motivoNo(p)));
  calcular();
}

const totalGrande = (total, envio, retiro) => h('div', { class: 'total-final' },
  h('p', {}, retiro ? 'Total para retirar' : 'Total con envío'), h('strong', {}, cifra(total)),
  h('small', {}, retiro ? 'Sin costo de envío: lo recoges en el local' : `Incluye ${dinero(envio)} de entrega a tu puerta`));

async function carritoVista(app) {
  const c = await traerCatalogo();
  let k = carrito().filter((i) => c.platos.some((p) => p.id === i.platoId));
  guardar('qh_carrito', k);
  app.append(cabecera('Tu pedido', '#explorar'), h('br'));
  if (!k.length) return app.append(vacio('Tu carrito está vacío.', irA('Ver el menú', '#explorar')));
  const lineas = k.map((i, n) => {
    const p = c.platos.find((x) => x.id === i.platoId);
    const extras = (p.extras || []).filter((e) => i.extras.includes(e.id));
    return h('div', { class: 'carta entre' },
      h('div', {}, h('h3', {}, `${i.cantidad} × ${p.nombre}`), h('p', { class: 'sub' }, extras.map((e) => e.nombre).join(', ') || 'Sin extras'),
        !libre(p) && h('span', { class: 'estado mal' }, motivoNo(p))),
      h('button', { type: 'button', class: 'plano', onclick: () => { k.splice(n, 1); guardar('qh_carrito', k); ruta(); } }, 'Quitar'));
  });
  const yo = perfil();
  const nombre = campo('Nombre', { value: yo.nombre || '', autocomplete: 'name', maxlength: 60, required: true });
  const tel = campo('Teléfono / WhatsApp', { value: yo.telefono || '', type: 'tel', autocomplete: 'tel', required: true });
  const dir = campo('Dirección y referencias', { value: yo.direccion || '', maxlength: 200, required: true }, 'textarea');
  let gps = null;
  const gpsBtn = boton('Usar mi ubicación', (b) => new Promise((ok, mal) => navigator.geolocation.getCurrentPosition(
    (p) => { gps = { lat: p.coords.latitude, lng: p.coords.longitude }; b.textContent = 'Ubicación agregada'; ok(); },
    () => mal(new Error('No pudimos obtener tu ubicación. Escribe la dirección.')), { timeout: 10000 })), { class: 'sec' });
  const resumen = h('div', { class: 'carta pila', 'aria-live': 'polite' });
  const items = () => k.map(({ platoId, cantidad, extras }) => ({ platoId, cantidad, extras }));
  let retiro = false;
  const zonaEnvio = h('div', { class: 'pila' }, dir, gpsBtn);
  const modos = [[false, 'A domicilio'], [true, 'Retirar en local']].map(([valor, texto]) => h('button', { type: 'button', 'aria-pressed': String(valor === retiro),
    onclick: () => {
      retiro = valor;
      zonaEnvio.hidden = retiro;
      modos.forEach((b, j) => b.setAttribute('aria-pressed', String((j === 1) === retiro)));
      cotizar();
    } }, texto));
  let total = null;
  const cotizar = async () => {
    try {
      const t = await api('cotizar', { items: items(), telefono: tel.control_.value, retiro });
      total = t.total;
      const linea = (a, b) => h('div', { class: 'entre' }, h('span', {}, a), h('span', { class: 'precio' }, b));
      resumen.replaceChildren(linea('Subtotal', dinero(t.subtotal)), linea('Envío', retiro ? 'Gratis' : dinero(t.envio)),
        t.descuento ? linea('Premio Hambre Club', '−' + dinero(t.descuento)) : '', totalGrande(t.total, t.envio, retiro));
    } catch (e) { total = null; resumen.replaceChildren(h('p', {}, e.message)); }
  };
  tel.control_.addEventListener('change', cotizar);
  // La misma clave en cada reintento (aun tras recargar) mientras no cambie el carrito: nunca dos pedidos.
  const claveDe = () => {
    const de = JSON.stringify([items(), retiro]), g = leer('qh_clave', {});
    if (g.de === de) return g.clave;
    const clave = crypto.randomUUID();
    guardar('qh_clave', { de, clave });
    return clave;
  };
  const pedir = async () => {
    const d = { nombre: nombre.control_.value.trim(), telefono: tel.control_.value.trim(), direccion: dir.control_.value.trim() };
    if (!d.nombre || !d.telefono || (!retiro && !d.direccion)) throw new Error(retiro ? 'Completa tu nombre y teléfono' : 'Completa tu nombre, teléfono y dirección');
    guardar('qh_perfil', { ...d, direccion: d.direccion || yo.direccion || '' });
    try {
      const r = await api('crearPedido', { clave: claveDe(), ...d, ...gps, retiro, items: items(), totalVisto: total });
      guardar('qh_pedidos', [r, ...misPedidos().filter((x) => x.pedidoId !== r.pedidoId)].slice(0, 20));
      guardar('qh_carrito', []);
      localStorage.removeItem('qh_clave');
      location.hash = '#pedido/' + r.pedidoId;
    } catch (e) { await cotizar(); throw e; }
  };
  app.append(h('div', { class: 'pila' }, lineas, h('h2', {}, 'Tus datos'), nombre, tel, zonaEnvio,
    h('h2', {}, '¿Cómo lo quieres?'), h('div', { class: 'segmento deslizante' }, modos), resumen,
    boton('Pedir · el restaurante confirma', pedir, { class: 'ancho-total' }),
    h('p', { class: 'sub' }, 'Pagas solo cuando el restaurante confirme que tiene tu plato.')));
  await cotizar();
}

// ---------- Seguimiento ----------
let leaflet = null;
function cargarMapa() {
  leaflet ??= new Promise((ok, mal) => {
    document.head.append(h('link', { rel: 'stylesheet', href: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=', crossorigin: '' }),
      h('script', { src: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=', crossorigin: '', onload: () => ok(window.L), onerror: () => { leaflet = null; mal(new Error('sin mapa')); } }));
  });
  return leaflet;
}

async function seguimiento(app, id, enlaceUrl) {
  // Enlace privado #pedido/ID/clave: sirve para abrirlo en otro teléfono.
  if (enlaceUrl && !misPedidos().some((x) => x.pedidoId === id)) guardar('qh_pedidos', [{ pedidoId: id, enlace: enlaceUrl }, ...misPedidos()]);
  const acceso = misPedidos().find((x) => x.pedidoId === id);
  app.append(cabecera('Pedido', '#pedidos'), h('br'));
  if (!acceso) return app.append(vacio('No encontramos este pedido en este teléfono.'));
  const cuerpo = h('div', { class: 'pila' }, esqueleto()), mapaDiv = h('div', { class: 'mapa' }), edad = h('p', { class: 'sub' });
  app.append(cuerpo);
  let mapa = null, marca = null, firma = '';
  const actualizar = async () => {
    const p = await api('verPedido', acceso);
    if (p.gps) {
      edad.textContent = `Ubicación actualizada hace ${Math.max(0, Math.round((Date.now() - Date.parse(p.gps.hora)) / 1000))} s`;
      cargarMapa().then((L) => {
        if (!mapaDiv.isConnected) return;
        if (!mapa) {
          mapa = L.map(mapaDiv).setView([p.gps.lat, p.gps.lng], 16);
          L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
          marca = L.circleMarker([p.gps.lat, p.gps.lng], { radius: 10, color: '#713CC5', fillOpacity: 0.9 }).addTo(mapa);
        }
        marca.setLatLng([p.gps.lat, p.gps.lng]);
        mapa.panTo([p.gps.lat, p.gps.lng]);
      }).catch(() => { mapaDiv.textContent = 'El mapa no está disponible; el estado sigue actualizado.'; });
    }
    const nueva = JSON.stringify({ ...p, gps: !!p.gps });
    if (nueva === firma) return;
    firma = nueva;
    cuerpo.replaceChildren(...partes(p));
  };
  const partes = (p) => {
    const orden = ['por_confirmar', 'por_pagar', 'en_revision', 'pagado', 'preparado', 'en_camino', 'entregado'];
    const textos = ['Pedido enviado', 'Confirmado por el restaurante', 'Comprobante enviado', 'Pago verificado', 'Preparado', 'En camino', 'Entregado'];
    if (p.retiro) { orden.splice(5, 1); textos.splice(4, 2, 'Listo para retirar'); textos[textos.length - 1] = 'Retirado'; }
    const i = orden.indexOf(p.estado);
    const r = [h('div', { class: 'carta pila' }, h('div', { class: 'entre' }, h('h2', { style: 'margin:0' }, ESTADOS[p.estado])),
      h('p', { class: 'sub local' }, logo(p.restauranteId, p.restaurante), `${p.restaurante} · #${p.id.slice(0, 6).toUpperCase()}`),
      p.motivo && h('p', { class: 'estado mal' }, p.motivo),
      p.repartidor && h('p', {}, `Repartidor: ${p.repartidor}`))];
    if (p.estado === 'por_pagar') r.push(pago(p));
    if (p.estado === 'en_camino') {
      const qr = h('div', { class: 'qr' });
      pintar(qr, p.qrEntrega);
      r.push(p.gps ? h('div', {}, mapaDiv, edad) : h('p', { class: 'sub' }, 'Aún no hay ubicación del repartidor.'),
        h('div', { class: 'carta pila' }, h('h3', {}, 'Muestra este código al recibir'), qr, h('p', { class: 'pin' }, p.pinEntrega), h('p', { class: 'sub' }, 'Compártelo solo cuando tengas tu pedido en la mano.')));
    }
    if (p.retiro && p.estado === 'preparado') {
      const qr = h('div', { class: 'qr' });
      pintar(qr, p.qrEntrega);
      r.push(h('div', { class: 'carta pila' }, h('h3', {}, 'Muestra este código en el local'), qr, h('p', { class: 'pin' }, p.pinEntrega), h('p', { class: 'sub' }, 'Entrégalo solo cuando te den tu pedido.')));
    }
    if (p.estado === 'entregado') r.push(p.calificado ? h('p', { class: 'carta' }, '¡Gracias por tu opinión!') : opinion());
    if (i >= 0) r.push(h('ul', { class: 'carta pasos' }, orden.map((e, j) => h('li', { class: j <= i ? 'hecho' : false }, textos[j]))));
    r.push(h('div', { class: 'carta pila' }, p.items.map((x) => h('div', { class: 'entre' }, h('span', {}, `${x.cantidad} × ${x.nombre}`), h('span', { class: 'precio' }, dinero(x.unidad * x.cantidad)))),
      h('div', { class: 'entre' }, h('span', {}, p.retiro ? 'Retiro en el local' : 'Envío'), h('span', {}, p.retiro ? 'Gratis' : dinero(p.envio))),
      p.descuento ? h('div', { class: 'entre' }, h('span', {}, 'Premio'), h('span', {}, '−' + dinero(p.descuento))) : '',
      totalGrande(p.total, p.envio, p.retiro)),
      boton('Copiar enlace privado del pedido', async () => { await navigator.clipboard.writeText(`${location.origin}${location.pathname}#pedido/${acceso.pedidoId}/${acceso.enlace}`); aviso('Enlace copiado'); }, { class: 'plano' }));
    return r;
  };
  const pago = (p) => {
    const archivo = campo('Foto o PDF del comprobante', { type: 'file', accept: 'image/*,application/pdf' });
    return h('div', { class: 'carta pila' }, h('h3', {}, `Transfiere ${dinero(p.total)}`), h('p', {}, p.banco), archivo,
      boton('Enviar comprobante', async () => {
        const f = archivo.control_.files[0];
        if (!f) throw new Error('Elige la foto o el PDF del comprobante');
        await api('subirComprobante', { ...acceso, ...(await prepararArchivo(f)) });
        await actualizar();
      }, { class: 'ancho-total' }),
      h('p', { class: 'sub' }, 'Se confirma cuando el dinero se verifica en el banco.'));
  };
  const opinion = () => {
    const notas = { repartidor: 0, comida: 0, tiempo: 0 };
    const fila = (k, texto) => {
      const botones = [1, 2, 3, 4, 5].map((n) => h('button', { type: 'button', 'aria-label': `${texto}: ${n} de 5`, 'aria-pressed': 'false', onclick: () => {
        notas[k] = n; botones.forEach((b, j) => b.setAttribute('aria-pressed', String(j < n)));
      } }, icono('estrella', 28)));
      return h('div', {}, h('p', {}, texto), h('div', { class: 'estrellas' }, botones));
    };
    const texto = campo('Comentario', { maxlength: 400, placeholder: '¿Llegó caliente? ¿Estaba completo?' }, 'textarea');
    return h('div', { class: 'carta pila' }, h('h3', {}, '¿Cómo estuvo?'), fila('repartidor', 'Atención del repartidor'), fila('comida', 'Calidad de la comida'), fila('tiempo', 'Tiempo de entrega'), texto,
      boton('Enviar valoración', async () => {
        if (Object.values(notas).includes(0)) throw new Error('Marca las estrellas de las tres preguntas');
        await api('calificar', { ...acceso, ...notas, comentario: texto.control_.value });
        await actualizar();
      }, { class: 'ancho-total' }));
  };
  await actualizar();
  if (app.isConnected) detener = cada(6000, actualizar);
}

async function pedidos(app) {
  app.append(cabecera('Tus pedidos'), h('br'));
  const lista = misPedidos();
  if (!lista.length) return app.append(vacio('Aún no has pedido.', irA('Ver el menú', '#explorar')));
  const vistos = await Promise.all(lista.slice(0, 8).map((a) => api('verPedido', a).catch(() => null)));
  app.append(h('div', { class: 'pila' }, vistos.filter(Boolean).map((p) => h('a', { class: 'btn plato entre', href: '#pedido/' + p.id },
    logo(p.restauranteId, p.restaurante), h('span', { class: 'crece' }, h('h3', {}, p.restaurante), h('span', { class: 'sub' }, `#${p.id.slice(0, 6).toUpperCase()} · ${dinero(p.total)}`)), insignia(p.estado)))));
}

async function premios(app) {
  app.append(cabecera('Hambre Club'), h('p', {}, 'Cinco compras entregadas en un restaurante y la sexta tiene premio.'), h('br'));
  const ultimo = misPedidos()[0], tel = perfil().telefono;
  if (!ultimo || !tel) return app.append(vacio('Haz tu primer pedido para empezar a sumar.', irA('Ver el menú', '#explorar')));
  const r = await api('misPremios', { telefono: tel, enlace: ultimo.enlace });
  if (!r.length) return app.append(vacio('Tu primer sello llega cuando recibas un pedido.'));
  app.append(h('div', { class: 'pila' }, r.map((x) => h('div', { class: 'carta pila' }, h('div', { class: 'entre' }, h('h3', { class: 'local' }, logo(x.restauranteId, x.nombre), x.nombre), h('span', { class: 'sub' }, `${x.compras} de 5`)),
    h('div', { class: 'sellos', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5, 6].map((n) => h('span', { class: 'sello' + (n <= x.compras ? ' lleno' : '') }, n === 6 ? icono('premio', 20) : String(n)))),
    h('p', { class: 'sub' }, x.compras >= 5 ? '¡Tu premio se aplica en el próximo pedido!' : `Premio: ${x.premio === 'gratis' ? 'gratis' : '50 % de descuento'} en la sexta.`)))));
}

// ---------- Rutas ----------
// Qué tan "adentro" está cada pantalla: decide desde qué lado entra.
const HONDO = { plato: 1, carrito: 2, pedido: 2 };
let hondoAntes = 0;

async function ruta() {
  detener?.(); detener = null;
  const [camino, consulta] = location.hash.slice(1).split('?');
  const [vista, id, extra] = camino.split('/');
  const actual = vista || (perfil().nombre ? 'inicio' : 'chat');
  const vistas = { chat, inicio, explorar: (c) => explorar(c, new URLSearchParams(consulta)), plato: (c) => detalle(c, id), carrito: carritoVista, pedido: (c) => seguimiento(c, id, extra), pedidos, premios };
  const hondo = HONDO[actual] || 0;
  // El chat tiene una barra fija: solo se funde, sin desplazarse.
  const lado = actual === 'chat' ? ' quieta' : hondo > hondoAntes ? ' adentro' : hondo < hondoAntes ? ' atras-nav' : '';
  hondoAntes = hondo;
  const caja = h('div', { class: 'entra' + lado });
  raiz.replaceChildren(caja, h('div', { class: 'cargando' }, esqueleto()));
  document.querySelector('.barra')?.remove();
  document.querySelector('.flotante')?.remove();
  if (actual !== 'chat') {
    const marcado = { plato: '#explorar', carrito: '#explorar', pedido: '#pedidos' }[actual] || '#' + actual;
    document.body.append(barra([['#inicio', 'Inicio', 'inicio'], ['#explorar', 'Explorar', 'buscar'], ['#pedidos', 'Pedidos', 'pedidos'], ['#premios', 'Premios', 'premio']], marcado));
    const n = carrito().reduce((a, i) => a + i.cantidad, 0);
    if (n && (actual === 'inicio' || actual === 'explorar')) document.body.append(h('a', { class: 'btn flotante', href: '#carrito' }, `Ver tu pedido (${n})`));
  }
  scrollTo(0, 0);
  try { await (vistas[actual] || inicio)(caja); } catch (e) { caja.append(vacio(e.message, h('button', { type: 'button', onclick: ruta }, 'Reintentar'))); }
  // Solo la primera vez: las actualizaciones automáticas no deben volver a animarse.
  setTimeout(() => caja.classList.remove('entra'), 400);
}
addEventListener('hashchange', ruta);
ruta();

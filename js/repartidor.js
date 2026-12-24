import { conAcceso, pitido } from './acceso.js';
import { pintar as pintarQr, escaner } from './qr.js';
import { h, marca, dinero, aviso, boton, esqueleto, cada, insignia } from './ui.js';

const app = document.getElementById('app');

conAcceso(app, 'repartidor', 'Repartidores', (api, salir) => {
  let firma = '', vistas = new Set(), reloj = null, sigue = null, posicion = null;
  const cuerpo = h('div', { class: 'pila' }, esqueleto()), gps = h('p', { class: 'sub', role: 'status' });
  app.append(cuerpo);

  // La ubicación solo se envía mientras hay una entrega en camino y la página está abierta.
  function compartir(pedidoId) {
    if (sigue === pedidoId) return;
    if (reloj !== null) navigator.geolocation.clearWatch(reloj);
    reloj = null; posicion = null; sigue = pedidoId;
    if (!pedidoId) return;
    let ultimo = 0;
    gps.textContent = 'Buscando tu ubicación…';
    reloj = navigator.geolocation.watchPosition((p) => {
      posicion = { lat: p.coords.latitude, lng: p.coords.longitude };
      if (Date.now() - ultimo < 10000) return;
      ultimo = Date.now();
      api('rep.ubicacion', { pedidoId, ...posicion }).then(() => { gps.textContent = 'GPS compartido · solo durante este pedido'; }).catch((e) => { gps.textContent = e.message; });
    }, () => { gps.textContent = 'Sin ubicación: activa el GPS. La entrega sigue funcionando.'; }, { enableHighAccuracy: true });
  }

  const actualizar = async (forzar) => {
    const d = await api('rep.ofertas');
    if (d.disponible && d.ofertas.some((o) => !vistas.has(o.id))) { pitido(); aviso('¡Nuevo pedido!'); }
    vistas = new Set(d.ofertas.map((o) => o.id));
    compartir(d.actual?.estado === 'en_camino' ? d.actual.id : null);
    const f = JSON.stringify(d);
    if (forzar || f !== firma) { firma = f; pintar(d); }
  };
  const hacer = (accion, datos) => async () => { await api(accion, datos); await actualizar(true); };

  function pintar(d) {
    const partes = [h('div', { class: 'entre' }, marca(), h('button', { type: 'button', class: 'plano', onclick: salir }, 'Salir')),
      h('h1', {}, `Hola, ${d.nombre}.`),
      boton(d.disponible ? '● Disponible · tocar para salir de turno' : 'Ponerme disponible', async () => {
        if (!d.disponible) pitido(); // el primer toque habilita el sonido
        await hacer('rep.disponible', { si: !d.disponible })();
      }, { class: d.disponible ? 'sec' : '' })];
    const a = d.actual;
    if (a) {
      const destino = a.lat ? `${a.lat},${a.lng}` : encodeURIComponent(a.direccion + ', Chone, Ecuador');
      partes.push(h('div', { class: 'carta pila' }, h('div', { class: 'entre' }, h('h3', {}, `#${a.id.slice(0, 6).toUpperCase()}`), insignia(a.estado)),
        h('p', {}, `Retiro: ${a.restaurante}`), h('p', {}, `Entrega: ${a.cliente} · ${a.direccion}`),
        h('div', { class: 'envuelve' }, h('a', { class: 'btn sec', href: `https://www.google.com/maps/dir/?api=1&destination=${destino}`, target: '_blank', rel: 'noopener' }, 'Abrir navegación'),
          h('a', { class: 'btn sec', href: `tel:${a.telefono}` }, 'Llamar'))));
      if (a.estado !== 'en_camino') {
        const qr = h('div', { class: 'qr' });
        pintarQr(qr, a.qrRetiro);
        partes.push(h('div', { class: 'carta pila' }, h('h3', {}, 'Tu código de retiro'), qr, h('p', { class: 'pin' }, a.pinRetiro), h('p', { class: 'sub' }, 'Muéstralo en el restaurante.')));
      } else {
        partes.push(gps, boton('Confirmar entrega (QR o PIN)', async () => {
          const prueba = await escaner('Código del cliente');
          if (prueba) { await hacer('rep.entregar', { pedidoId: a.id, prueba })(); aviso('Entrega confirmada'); }
        }, { class: 'ancho-total' }));
      }
      partes.push(boton('Reportar un problema', async () => {
        const texto = prompt('¿Qué pasó? Lo verá el administrador.');
        if (texto) { await api('rep.problema', { pedidoId: a.id, texto }); aviso('Reportado'); }
      }, { class: 'plano' }));
    } else if (d.disponible) {
      partes.push(h('p', { class: 'sub' }, 'Acepta solo cuando estés detenido.'),
        ...(d.ofertas.length ? d.ofertas.map((o) => h('div', { class: 'carta pila' }, h('h3', {}, 'Nueva entrega'), h('p', {}, `${o.restaurante} → ${o.direccion}`),
          h('p', { class: 'precio' }, `Envío: ${dinero(o.envio)}`), boton('Aceptar pedido', hacer('rep.aceptar', { pedidoId: o.id }))))
          : [h('p', { class: 'vacio' }, 'Esperando pedidos. Sonará cuando llegue uno.')]));
    }
    cuerpo.replaceChildren(...partes);
  }
  actualizar(true).catch((e) => aviso(e.message, true));
  cada(6000, () => actualizar());
});

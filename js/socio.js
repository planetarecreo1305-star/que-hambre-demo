import { conAcceso, pitido } from './acceso.js';
import { escaner } from './qr.js';
import { h, marca, icono, dinero, aviso, boton, campo, foto, hoja, esqueleto, barra, cada, insignia, prepararArchivo } from './ui.js';

const app = document.getElementById('app');

conAcceso(app, 'socio', 'Panel del restaurante', (api, salir) => {
  let datos = null, firma = '', vistos = null;
  const cuerpo = h('div', { class: 'pila' }, esqueleto());
  app.append(cuerpo);
  document.body.append(barra([['#pedidos', 'Pedidos', 'pedidos'], ['#menu', 'Menú', 'plato']], location.hash || '#pedidos'));

  const actualizar = async (forzar) => {
    datos = await api('socio.resumen');
    const pendientes = datos.pedidos.filter((p) => p.estado === 'por_confirmar').map((p) => p.id);
    if (vistos && pendientes.some((id) => !vistos.has(id))) { pitido(); aviso('¡Pedido nuevo!'); }
    vistos = new Set(pendientes);
    const f = JSON.stringify(datos);
    if (forzar || f !== firma) { firma = f; pintar(); }
  };
  const hacer = (accion, d) => async () => { await api(accion, d); await actualizar(true); };

  const tarjeta = (p) => h('div', { class: 'carta pila' },
    h('div', { class: 'entre' }, h('h3', {}, `#${p.id.slice(0, 6).toUpperCase()} · ${p.cliente}`), insignia(p.estado)),
    h('div', {}, p.items.map((x) => h('p', {}, `${x.cantidad} × ${x.nombre}`, x.extras.length ? h('span', { class: 'sub' }, ` (${x.extras.join(', ')})`) : ''))),
    h('p', { class: 'sub' }, `Comida: ${dinero(p.subtotal - p.descuento)}` + (p.retiro ? ' · Retira el cliente' : p.repartidor ? ` · Retira ${p.repartidor}` : '')),
    p.estado === 'por_confirmar' && h('div', { class: 'envuelve' },
      boton('Sí hay, confirmar', hacer('socio.confirmar', { pedidoId: p.id, hay: true })),
      boton('No hay', async () => {
        const motivo = prompt('¿Qué falta? El cliente lo verá.', 'Se agotó');
        if (motivo !== null) await hacer('socio.confirmar', { pedidoId: p.id, hay: false, motivo })();
      }, { class: 'peligro' })),
    p.estado === 'pagado' && boton('Marcar como preparado', hacer('socio.preparado', { pedidoId: p.id })),
    p.estado === 'preparado' && p.retiro && boton('El cliente retira: verificar código', async () => {
      const prueba = await escaner('Código del cliente');
      if (prueba) { await hacer('socio.entregarRetiro', { pedidoId: p.id, prueba })(); aviso('Pedido entregado'); }
    }),
    p.estado === 'preparado' && !p.retiro && (p.repartidor
      ? boton('Verificar retiro (QR o PIN)', async () => {
        const prueba = await escaner('Código del repartidor');
        if (prueba) { await hacer('socio.retiro', { pedidoId: p.id, prueba })(); aviso('Retiro confirmado'); }
      })
      : h('p', { class: 'sub' }, 'Esperando que un repartidor acepte.')));

  function editar(p) {
    const extras = [...(p?.extras || [])];
    const c = {
      nombre: campo('Nombre', { value: p?.nombre || '', maxlength: 60 }),
      categoria: campo('Categoría', { value: p?.categoria || '', maxlength: 30 }),
      descripcion: campo('Descripción', { value: p?.descripcion || '', maxlength: 200 }),
      precio: campo('Precio (USD)', { type: 'number', step: '0.05', min: '0.05', inputmode: 'decimal', value: p ? (p.precio / 100).toFixed(2) : '' }),
      promo: campo('Precio de promoción (opcional)', { type: 'number', step: '0.05', inputmode: 'decimal', value: p?.precioPromo ? (p.precioPromo / 100).toFixed(2) : '' }),
      archivo: campo('Foto real del plato', { type: 'file', accept: 'image/*' })
    };
    const promoActiva = h('input', { type: 'checkbox', checked: !!p?.promoActiva });
    const disponible = h('input', { type: 'checkbox', checked: p ? p.disponible : true });
    const lista = h('div', {});
    const pintarExtras = () => lista.replaceChildren(...extras.map((e, i) => h('div', { class: 'entre' }, h('span', {}, `${e.nombre} +${dinero(e.precio)}`),
      h('button', { type: 'button', class: 'plano', onclick: () => { extras.splice(i, 1); pintarExtras(); } }, 'Quitar'))));
    const exNombre = campo('Nuevo extra', { maxlength: 40 }), exPrecio = campo('Precio del extra', { type: 'number', step: '0.05', inputmode: 'decimal' });
    const centavos = (x) => Math.round(Number(x.control_.value) * 100);
    const velo = hoja(p ? 'Editar plato' : 'Nuevo plato',
      c.archivo, c.nombre, c.categoria, c.descripcion, c.precio, c.promo,
      h('label', { class: 'opcion' }, 'Promoción activa', promoActiva),
      h('label', { class: 'opcion' }, 'Disponible para vender', disponible),
      lista, exNombre, exPrecio,
      h('button', { type: 'button', class: 'sec', onclick: () => {
        if (!exNombre.control_.value.trim() || centavos(exPrecio) < 1) return aviso('Escribe el nombre y el precio del extra', true);
        extras.push({ nombre: exNombre.control_.value.trim(), precio: centavos(exPrecio) });
        exNombre.control_.value = exPrecio.control_.value = '';
        pintarExtras();
      } }, 'Agregar extra'),
      boton('Guardar cambios', async () => {
        const f = c.archivo.control_.files[0];
        await api('socio.guardarPlato', { id: p?.id, nombre: c.nombre.control_.value, categoria: c.categoria.control_.value, descripcion: c.descripcion.control_.value,
          precio: centavos(c.precio), precioPromo: centavos(c.promo), promoActiva: promoActiva.checked, disponible: disponible.checked, extras,
          archivo: f ? await prepararArchivo(f, 1000) : null });
        velo.cerrar();
        await actualizar(true);
      }),
      p && boton('Retirar del menú', async () => {
        if (!confirm(`¿Quitar "${p.nombre}" del menú?`)) return;
        await api('socio.quitarPlato', { id: p.id });
        velo.cerrar();
        await actualizar(true);
      }, { class: 'peligro' }));
    pintarExtras();
  }

  const mover = (i, d) => async () => {
    const ids = datos.platos.map((p) => p.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    await api('socio.ordenar', { ids });
    await actualizar(true);
  };

  function pintar() {
    const l = datos.local, vista = location.hash || '#pedidos';
    const cab = [h('div', { class: 'entre' }, marca(), h('button', { type: 'button', class: 'plano', onclick: salir }, 'Salir')),
      h('div', { class: 'entre' }, h('h1', {}, l.nombre), h('span', { class: 'estado ' + (l.abierto ? 'ok' : 'mal') }, l.abierto ? 'Abierto' : 'Cerrado')),
      boton(l.abierto ? 'Cerrar: ya no recibir pedidos' : 'Abrir el local', hacer('socio.abierto', { si: !l.abierto }), { class: l.abierto ? 'peligro' : '' })];
    const contenido = vista === '#menu' ? [
      h('div', { class: 'entre' }, h('h2', {}, 'Editar mi menú'), h('button', { type: 'button', onclick: () => editar(null) }, icono('mas', 18), 'Agregar plato')),
      h('label', {}, 'Premio de la sexta compra', h('select', { onchange: (e) => hacer('socio.premio', { modo: e.target.value })().catch((x) => aviso(x.message, true)) },
        [['mitad', '50 % de descuento'], ['gratis', 'Gratis']].map(([v, t]) => h('option', { value: v, selected: l.premio === v }, t)))),
      datos.platos.map((p, i) => h('div', { class: 'carta fila' }, foto(p, 'mini'),
        h('div', { class: 'crece' }, h('h3', {}, p.nombre), h('p', { class: 'precio' }, dinero(p.precio)), h('span', { class: 'estado ' + (p.disponible ? 'ok' : 'mal') }, p.disponible ? 'Disponible' : 'Agotado'),
          h('div', { class: 'envuelve', style: 'margin-top:8px' },
            boton(p.disponible ? 'Marcar agotado' : 'Ya hay', hacer('socio.guardarPlato', { ...p, disponible: !p.disponible }), { class: 'sec' }),
            h('button', { type: 'button', class: 'sec', onclick: () => editar(p) }, 'Editar'))),
        h('div', { class: 'pila' },
          boton(icono('arriba'), mover(i, -1), { class: 'sec icono-btn', 'aria-label': `Subir ${p.nombre}`, disabled: i === 0 }),
          boton(icono('abajo'), mover(i, 1), { class: 'sec icono-btn', 'aria-label': `Bajar ${p.nombre}`, disabled: i === datos.platos.length - 1 }))))
    ] : [
      h('div', { class: 'cifras' }, h('div', { class: 'carta' }, h('b', {}, dinero(datos.ventasHoy)), 'Ventas de hoy'), h('div', { class: 'carta' }, h('b', {}, String(datos.pedidos.length)), 'Pedidos activos')),
      datos.pedidos.length ? datos.pedidos.map(tarjeta) : h('p', { class: 'vacio' }, 'No hay pedidos activos. Aquí sonará cuando llegue uno.')
    ];
    cuerpo.replaceChildren(...[cab, contenido].flat(2));
  }
  addEventListener('hashchange', () => {
    document.querySelectorAll('.barra a').forEach((a) => a.toggleAttribute('aria-current', false));
    document.querySelector(`.barra a[href="${location.hash}"]`)?.setAttribute('aria-current', 'page');
    pintar();
  });
  actualizar(true).catch((e) => aviso(e.message, true));
  cada(6000, () => actualizar());
});

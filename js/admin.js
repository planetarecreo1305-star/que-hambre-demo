import { conAcceso, pitido } from './acceso.js';
import { h, marca, dinero, aviso, boton, campo, hoja, esqueleto, barra, cada, insignia } from './ui.js';

const app = document.getElementById('app');

conAcceso(app, 'admin', 'Administrador', (api, salir) => {
  let datos = null, firma = '', pendientes = null;
  const cuerpo = h('div', { class: 'pila' }, esqueleto());
  app.append(cuerpo);
  document.body.append(barra([['#inicio', 'Inicio', 'inicio'], ['#pedidos', 'Pedidos', 'pedidos'], ['#mas', 'Más', 'plato']], location.hash || '#inicio'));

  const actualizar = async (forzar) => {
    datos = await api('admin.resumen');
    if (pendientes !== null && datos.pagosPendientes > pendientes) { pitido(); aviso('Hay un pago por verificar'); }
    pendientes = datos.pagosPendientes;
    const f = JSON.stringify(datos);
    // Nunca repintar solo mientras se está escribiendo (envío, cuenta, REINICIAR).
    const escribiendo = location.hash === '#mas' || cuerpo.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (forzar || (f !== firma && !escribiendo)) { firma = f; pintar(); }
  };
  const hacer = (accion, d) => async () => { await api(accion, d); await actualizar(true); };

  const mostrarAcceso = (r) => hoja('Acceso creado', h('p', {}, 'Cópialo ahora. Si lo pierdes, pide un código nuevo en «Más».'), h('p', {}, `Usuario: ${r.usuario}`), h('p', { class: 'pin' }, r.codigo));

  async function revisar(p) {
    const c = await api('admin.comprobante', { pedidoId: p.id });
    const blob = await (await fetch(`data:${c.tipo};base64,${c.base64}`)).blob();
    const url = URL.createObjectURL(blob);
    const referencia = campo('Referencia que ves en el banco', { autocomplete: 'off', maxlength: 60 });
    const motivo = campo('Motivo (solo si rechazas)', { maxlength: 200 });
    const responder = (aprobar) => async () => {
      await api('admin.revisarPago', { pedidoId: p.id, aprobar, referencia: referencia.control_.value, motivo: motivo.control_.value });
      velo.cerrar();
      aviso(aprobar ? 'Pago aprobado' : 'Pago rechazado');
      await actualizar(true);
    };
    const velo = hoja(`Revisar pago · ${dinero(p.total)}`,
      c.tipo === 'application/pdf' ? h('a', { class: 'btn sec', href: url, target: '_blank' }, 'Abrir PDF')
        : h('img', { src: url, alt: 'Comprobante del cliente', style: 'width:100%;border-radius:12px' }),
      h('p', { class: 'estado' }, 'Confirma el ingreso en tu banco antes de aprobar. La foto no es prueba.'),
      referencia, boton('Aprobar pago', responder(true)), motivo, boton('Rechazar', responder(false), { class: 'peligro' }));
  }

  const tarjeta = (p) => h('div', { class: 'carta pila' },
    h('div', { class: 'entre' }, h('h3', {}, `#${p.id.slice(0, 6).toUpperCase()} · ${dinero(p.total)}`), insignia(p.estado)),
    h('p', {}, `${p.cliente} · ${p.telefono}`), h('p', { class: 'sub' }, `${p.restaurante} → ${p.direccion}${p.repartidor ? ' · ' + p.repartidor : ''}`),
    p.problema && h('p', { class: 'estado mal' }, 'Incidencia: ' + p.problema),
    p.motivo && h('p', { class: 'sub' }, p.motivo),
    h('div', { class: 'envuelve' },
      p.estado === 'en_revision' && boton('Revisar pago', () => revisar(p)),
      p.repartidor && ['pagado', 'preparado'].includes(p.estado) && boton('Liberar repartidor', hacer('admin.liberar', { pedidoId: p.id }), { class: 'sec' }),
      !['entregado', 'rechazado', 'cancelado'].includes(p.estado) && boton('Cancelar', async () => {
        const motivo = prompt('Motivo de la cancelación');
        if (motivo) await hacer('admin.cancelar', { pedidoId: p.id, motivo })();
      }, { class: 'peligro' })));

  const cifra = (v, t) => h('div', { class: 'carta' }, h('b', {}, v), t);

  function pintar() {
    const vista = location.hash || '#inicio';
    const cab = h('div', { class: 'entre' }, marca(), h('button', { type: 'button', class: 'plano', onclick: salir }, 'Salir'));
    let contenido;
    if (vista === '#pedidos') {
      contenido = [h('h1', {}, 'Pedidos'), ...(datos.pedidos.length ? datos.pedidos.map(tarjeta) : [h('p', { class: 'vacio' }, 'Todavía no hay pedidos.')])];
    } else if (vista === '#mas') {
      const envio = campo('Valor del envío (USD)', { type: 'number', step: '0.05', min: 0, value: (datos.envio / 100).toFixed(2) });
      const banco = campo('Cuenta que ve el cliente (demo)', { value: datos.banco, maxlength: 300 }, 'textarea');
      const nuevo = campo('Nombre del nuevo repartidor', { maxlength: 60 });
      const palabra = campo('Escribe REINICIAR para borrar los pedidos de prueba', { autocomplete: 'off' });
      contenido = [h('h1', {}, 'Administración'),
        h('h2', {}, 'Accesos'), ...datos.accesos.map((u) => h('div', { class: 'carta entre' }, h('div', {}, h('h3', {}, u.nombre), h('p', { class: 'sub' }, `${u.usuario} · ${u.rol}${u.activo ? '' : ' · anulado'}`)),
          u.rol !== 'admin' && h('div', { class: 'envuelve' },
            boton('Código nuevo', async () => { if (confirm(`¿Nuevo código para ${u.usuario}? El anterior dejará de servir.`)) mostrarAcceso(await api('admin.nuevoCodigo', { id: u.id })); }, { class: 'sec' }),
            boton(u.activo ? 'Anular' : 'Activar', hacer('admin.acceso', { id: u.id, activo: !u.activo }), { class: u.activo ? 'peligro' : 'sec' })))),
        h('div', { class: 'carta pila' }, nuevo, boton('Crear repartidor', async () => {
          mostrarAcceso(await api('admin.nuevoRepartidor', { nombre: nuevo.control_.value }));
          await actualizar(true);
        })),
        h('h2', {}, 'Cobro y envío'), h('div', { class: 'carta pila' }, envio, banco, boton('Guardar', async () => {
          await api('admin.config', { envio: Math.round(Number(envio.control_.value) * 100), banco: banco.control_.value });
          aviso('Guardado'); await actualizar(true);
        })),
        h('h2', {}, 'Opiniones'), ...(datos.opiniones.length ? datos.opiniones.map((o) => h('div', { class: 'carta' }, h('h3', {}, o.restaurante),
          h('p', { class: 'sub' }, `Repartidor ${o.repartidor}/5 · Comida ${o.comida}/5 · Tiempo ${o.tiempo}/5`), h('p', {}, o.comentario))) : [h('p', { class: 'sub' }, 'Aún no hay opiniones.')]),
        h('h2', {}, 'Reiniciar demo'), h('div', { class: 'carta pila' }, palabra, boton('Reiniciar', async () => {
          await api('admin.reiniciar', { confirmacion: palabra.control_.value });
          aviso('Demo reiniciado'); await actualizar(true);
        }, { class: 'peligro' }))];
    } else {
      contenido = [h('h1', {}, 'Hola, Miguel.'), h('p', { class: 'sub' }, 'Operaciones de Chone · DEMO'),
        h('div', { class: 'cifras' }, cifra(dinero(datos.ventas), 'Cobrado'), cifra(dinero(datos.comida), 'En comida'), cifra(String(datos.entregas), 'Entregas'), cifra(String(datos.pagosPendientes), 'Pagos pendientes')),
        h('h2', {}, 'Pagos por verificar'),
        ...(datos.pagosPendientes ? datos.pedidos.filter((p) => p.estado === 'en_revision').map(tarjeta) : [h('p', { class: 'sub' }, 'Nada pendiente.')]),
        h('h2', {}, 'Solicitudes de restaurantes'),
        ...(datos.solicitudes.length ? datos.solicitudes.map((x) => h('div', { class: 'carta pila' }, h('h3', {}, x.comercio), h('p', {}, `${x.propietario} · ${x.telefono}`), h('p', { class: 'sub' }, `${x.direccion} · ${x.horario}${x.ruc ? ' · RUC ' + x.ruc : ''}`),
          h('div', { class: 'envuelve' }, boton('Aprobar', async () => {
            const r = await api('admin.solicitud', { id: x.id, aprobar: true });
            mostrarAcceso(r);
            await actualizar(true);
          }), boton('Rechazar', hacer('admin.solicitud', { id: x.id, aprobar: false }), { class: 'peligro' })))) : [h('p', { class: 'sub' }, 'No hay solicitudes. Formulario: unirme.html')])];
    }
    cuerpo.replaceChildren(cab, ...contenido);
  }
  addEventListener('hashchange', () => {
    document.querySelectorAll('.barra a').forEach((a) => a.toggleAttribute('aria-current', false));
    document.querySelector(`.barra a[href="${location.hash}"]`)?.setAttribute('aria-current', 'page');
    pintar();
  });
  actualizar(true).catch((e) => aviso(e.message, true));
  cada(8000, () => actualizar());
});

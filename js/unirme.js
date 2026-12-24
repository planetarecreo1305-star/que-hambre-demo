import { api } from './api.js';
import { h, marca, campo, boton } from './ui.js';

const app = document.getElementById('app');
const c = {
  comercio: campo('Nombre comercial *', { maxlength: 120 }),
  propietario: campo('Nombre del propietario *', { maxlength: 120, autocomplete: 'name' }),
  telefono: campo('Teléfono / WhatsApp *', { type: 'tel', autocomplete: 'tel' }),
  direccion: campo('Ubicación del local *', { maxlength: 120 }),
  horario: campo('Horario *', { maxlength: 120, placeholder: 'Lunes a sábado, 10:00 a 22:00' }),
  ruc: campo('RUC (si tienes)', { maxlength: 20, inputmode: 'numeric' })
};
app.append(marca(), h('h1', {}, 'Quiero unirme al proyecto'),
  h('p', {}, 'Recibe pedidos de Chone y administra tu propio menú. Demo: usa datos inventados.'), h('br'),
  h('div', { class: 'carta pila' }, Object.values(c), boton('Enviar solicitud', async () => {
    await api('solicitar', Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.control_.value])));
    app.replaceChildren(h('div', { class: 'vacio pila' }, h('h1', {}, '¡Solicitud enviada!'), h('p', {}, 'El administrador la revisará y te entregará tu usuario y código.')));
  }, { class: 'ancho-total' })),
  h('p', { class: 'vacio' }, h('a', { href: 'socio.html' }, 'Ya soy socio'), ' · ', h('a', { href: 'repartidor.html' }, 'Repartidores'), ' · ', h('a', { href: 'admin.html' }, 'Administración')));

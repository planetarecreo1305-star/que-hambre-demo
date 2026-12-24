// Inicio de sesión y sesión guardada de los paneles privados.
import { api } from './api.js';
import { h, marca, campo, boton } from './ui.js';

export function conAcceso(app, rol, titulo, alEntrar) {
  const clave = 'qh_token_' + rol;
  // sessionStorage: cada pestaña puede tener un usuario distinto al probar.
  const salir = () => { sessionStorage.removeItem(clave); location.reload(); };
  const llamar = async (accion, datos) => {
    try { return await api(accion, datos, sessionStorage.getItem(clave)); } catch (e) { if (e.codigo === 'NO_AUTORIZADO' && /sesión/.test(e.message)) salir(); throw e; }
  };
  const formulario = () => {
    const usuario = campo('Usuario', { autocomplete: 'username', autocapitalize: 'none' });
    const codigo = campo('Código de acceso', { type: 'password', autocomplete: 'current-password' });
    const entrar = boton('Entrar', async () => {
      const r = await api('entrar', { usuario: usuario.control_.value, codigo: codigo.control_.value });
      if (r.rol !== rol) throw new Error('Ese usuario no es de este panel');
      sessionStorage.setItem(clave, r.token);
      app.replaceChildren();
      alEntrar(llamar, salir);
    }, { class: 'ancho-total', type: 'submit' });
    app.replaceChildren(marca(), h('h1', {}, titulo), h('br'),
      h('form', { class: 'carta pila', onsubmit: (e) => { e.preventDefault(); entrar.click(); } }, usuario, codigo, entrar));
    entrar.type = 'button';
    codigo.control_.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); entrar.click(); } });
  };
  if (sessionStorage.getItem(clave)) alEntrar(llamar, salir); else formulario();
}

// El navegador (sobre todo iPhone) solo deja sonar tras un toque: se habilita en el primero.
addEventListener('pointerdown', () => { try { (pitido.ctx ??= new AudioContext()).resume(); } catch { /* sin audio */ } });

export function pitido() {
  try {
    const c = (pitido.ctx ??= new AudioContext());
    [0, 0.22, 0.44].forEach((t) => {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = 880; g.gain.value = 0.2;
      o.connect(g).connect(c.destination);
      o.start(c.currentTime + t); o.stop(c.currentTime + t + 0.15);
    });
    navigator.vibrate?.(200);
  } catch { /* sin audio */ }
}

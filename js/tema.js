// Modo día y modo noche. Sin elección guardada, sigue al teléfono.
export const temaInicial = (guardado, sistemaOscuro) => (guardado === 'claro' || guardado === 'oscuro' ? guardado : sistemaOscuro ? 'oscuro' : 'claro');

export function aplicarTema(tema) {
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', tema === 'oscuro' ? '#121014' : '#F2F2F7');
}
export const temaActual = () => document.documentElement.dataset.tema;

if (typeof document !== 'undefined') {
  let guardado = null;
  try { guardado = localStorage.getItem('qh_tema'); } catch { /* sin almacenamiento se sigue al teléfono */ }
  aplicarTema(temaInicial(guardado, matchMedia('(prefers-color-scheme: dark)').matches));
}

export function cambiarTema() {
  const nuevo = temaActual() === 'oscuro' ? 'claro' : 'oscuro';
  aplicarTema(nuevo);
  try { localStorage.setItem('qh_tema', nuevo); } catch { /* solo dura mientras la página esté abierta */ }
  return nuevo;
}

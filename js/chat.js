const ANTOJOS = ['hamburguesa', 'burger', 'pizza', 'pollo', 'almuerzo', 'encebollado', 'seco', 'lasana', 'sushi', 'churros', 'postre', 'helado', 'torta', 'ceviche', 'chaulafan', 'parrillada', 'cafe', 'batido', 'taco', 'crepe', 'waffle'];

export function interpretar(mensaje) {
  const t = String(mensaje).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const n = t.match(/\$\s*(\d+(?:[.,]\d+)?)/) || t.match(/(?:hasta|menos de|maximo|con|de)\s+(\d+(?:[.,]\d+)?)/);
  const centavos = n ? Math.round(parseFloat(n[1].replace(',', '.')) * 100) : 0;
  return { texto: ANTOJOS.find((a) => t.includes(a)) || '', maximo: centavos ? Math.min(2000, Math.max(200, centavos)) : 0 };
}

export const saludo = (nombre, conocido) =>
  `¡Hola, ${nombre}! Qué gusto ${conocido ? 'encontrarte de nuevo' : 'saludarte'}. ¿Qué te apetece hoy? Ordena aquí:`;

const plano = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function coincide(p, texto) {
  const t = plano(texto);
  // "Hamburguesa" busca hamburguesas, no todo lo que venda un local con "Burger" en el nombre.
  if (/^(hamburguesas?|burgers?)$/.test(t)) return p.categoria === 'Burgers';
  if (t === 'sushi') return p.categoria === 'Sushi';
  return !t || plano(`${p.nombre} ${p.categoria} ${p.restaurante}`).includes(t);
}

// Intercala los platos: un local tras otro y, dentro de cada local, una foto distinta cada vez.
function turnos(grupos) {
  const salida = [];
  for (let i = 0; grupos.some((g) => i < g.length); i++) for (const g of grupos) if (i < g.length) salida.push(g[i]);
  return salida;
}
const agrupar = (lista, llave) => [...lista.reduce((m, p) => m.set(llave(p), [...(m.get(llave(p)) || []), p]), new Map()).values()];
export const mezclar = (lista) => turnos(agrupar(lista, (p) => p.restauranteId).map((local) => turnos(agrupar(local, (p) => p.foto || p.nombre))));

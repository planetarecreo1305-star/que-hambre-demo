const ANTOJOS = ['hamburguesa', 'burger', 'pizza', 'pollo', 'almuerzo', 'encebollado', 'seco', 'lasana', 'sushi', 'churros', 'postre', 'helado', 'torta', 'ceviche', 'chaulafan', 'parrillada', 'cafe', 'batido', 'taco', 'crepe', 'waffle'];

export function interpretar(mensaje) {
  const t = String(mensaje).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const n = t.match(/\$\s*(\d+(?:[.,]\d+)?)/) || t.match(/(?:hasta|menos de|maximo|con|de)\s+(\d+(?:[.,]\d+)?)/);
  const centavos = n ? Math.round(parseFloat(n[1].replace(',', '.')) * 100) : 0;
  return { texto: ANTOJOS.find((a) => t.includes(a)) || '', maximo: centavos ? Math.min(3500, Math.max(200, centavos)) : 0 };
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

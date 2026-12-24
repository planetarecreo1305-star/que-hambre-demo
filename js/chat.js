const ANTOJOS = ['hamburguesa', 'burger', 'pizza', 'pollo', 'almuerzo', 'encebollado', 'seco', 'lasana'];

export function interpretar(mensaje) {
  const t = String(mensaje).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const n = t.match(/\$\s*(\d+(?:[.,]\d+)?)/) || t.match(/(?:hasta|menos de|maximo|con|de)\s+(\d+(?:[.,]\d+)?)/);
  const centavos = n ? Math.round(parseFloat(n[1].replace(',', '.')) * 100) : 0;
  return { texto: ANTOJOS.find((a) => t.includes(a)) || '', maximo: centavos ? Math.min(2000, Math.max(200, centavos)) : 0 };
}

export const saludo = (nombre, conocido) =>
  `¡Hola, ${nombre}! Qué gusto ${conocido ? 'encontrarte de nuevo' : 'saludarte'}. ¿Qué te apetece hoy? Ordena aquí:`;

// Iconos de comida dibujados para Qué Hambre (planos, 64x64). Son texto fijo de este archivo.
const c = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const e = (x, y, rx, ry, f, g = 0) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" transform="rotate(${g} ${x} ${y})"/>`;
const r = (x, y, w, h, f, radio = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radio}" fill="${f}"/>`;
const p = (d, f) => `<path d="${d}" fill="${f}"/>`;
const l = (d, color, ancho = 3) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${ancho}" stroke-linecap="round" stroke-linejoin="round"/>`;
const PAN = '#EE8A45', TOSTADO = '#C8591F', QUESO = '#FFC94D', MASA = '#F4B95A', ROJO = '#D7343F', VERDE = '#3E9B4F', CARNE = '#5A2A18', CREMA = '#FFF3E0', CAFE = '#8A4B25';
const cuenco = (color, borde) => p('M6 34h52c0 14-10 23-26 23S6 48 6 34z', color) + e(32, 34, 26, 6, borde);

export const DIBUJOS = {
  Pizza: p('M10 14 56 30 20 58c-2 1-4 0-4-2z', MASA) + l('M10 14 56 30', TOSTADO, 8) + c(25, 27, 5, ROJO) + c(37, 33, 4.5, ROJO) + c(23, 41, 4.5, ROJO) + p('M30 50c0 10 7 10 6 0l1-5-7 5z', MASA),
  Sushi: p('M7 34l34 14v9L7 43z', '#EDEDED') + p('M41 48l16-11v9L41 57z', '#D8D8D8') + p('M7 34C9 22 20 17 30 21l27 16-16 11z', '#E8505B') + p('M22 19l9 3-3 26-10-4z', '#22161A') + l('M36 29l9 6M31 38l8 4', '#F59AA0', 2),
  Pollo: p('M15 30h34l-4 27c-1 3-25 3-26 0z', QUESO) + e(24, 20, 7, 13, CAFE, -18) + e(38, 18, 8, 14, TOSTADO, 14) + e(31, 24, 7, 11, PAN, 4) + r(13, 28, 38, 7, '#E2A531', 3),
  Burgers: p('M9 27c0-22 46-22 46 0z', PAN) + p('M8 30l6 4 7-4 7 4 8-4 7 4 7-4 7 3-2 5H9z', VERDE) + r(10, 38, 44, 5, ROJO, 2) + p('M13 42h38l-9 9-6-7z', QUESO) + r(9, 43, 46, 7, CARNE, 3.5) + p('M10 50h44c0 11-44 11-44 0z', PAN) + c(24, 17, 1.6, CREMA) + c(34, 14, 1.6, CREMA) + c(42, 19, 1.6, CREMA),
  Tacos: p('M5 48c0-36 54-36 54 0z', '#E9A93C') + p('M12 46c0-6 4-8 7-7 0-8 8-10 12-6 3-6 12-5 13 2 5-1 9 3 8 11z', CARNE) + c(20, 37, 3, VERDE) + c(33, 32, 3.5, ROJO) + c(44, 39, 3, VERDE) + p('M5 50c2-30 45-30 50 0z', MASA),
  Mariscos: l('M45 17C24 8 8 24 14 40c4 11 18 15 27 8', '#F0784B', 13) + l('M20 22l9 8M13 34l12 1M22 49l6-10', '#FBB48F', 2.5) + p('M40 44l16-4-6 9 8 7-18-1z', '#D7553A') + c(44, 16, 3, CARNE) + l('M48 15c6-2 9 0 11 5M47 12c5-6 9-6 12-4', '#D7553A', 2),
  Crepes: p('M8 16c18-10 40-4 48 4L30 58z', MASA) + p('M8 16c14 6 26 22 22 42z', '#E5A23E') + c(33, 19, 6, ROJO) + c(44, 23, 5, ROJO) + l('M20 17l8 8 6-4 9 11', CAFE, 3.5) + p('M31 14l4-7 3 7z', VERDE),
  Waffles: r(9, 12, 46, 42, '#E9A93C', 9) + l('M23 16v34M41 16v34M13 26h38M13 40h38', '#B8741F', 3.5) + r(24, 24, 16, 13, QUESO, 3) + p('M14 14c9-6 30-5 36 1-2 6-7 3-9 10-2 5-7 2-7-2-4 4-9 1-10-2-4 2-10 0-10-7z', CAFE),
  Postres: p('M14 36h36l-5 21H19z', '#B9698C') + l('M24 39l2 15M32 39v15M40 39l-2 15', '#9B4E70', 2.5) + e(32, 36, 21, 9, CREMA) + e(32, 27, 16, 9, '#F7B6C8') + e(32, 19, 10, 8, CREMA) + c(32, 10, 5, ROJO),
  Bebidas: l('M38 20l6-15h9', '#713CC5', 4) + p('M15 20h34l-4 37c-1 2-25 2-26 0z', '#F3A53A') + p('M15 20h34l-1 8H16z', '#FFD277') + r(21, 32, 9, 9, '#FFE7AE', 2) + r(33, 40, 9, 9, '#FFE7AE', 2) + c(15, 18, 9, '#F6D84B') + c(15, 18, 5.5, '#FFF2A8'),
  Manabita: e(32, 45, 27, 11, '#F1E6D6') + e(24, 36, 16, 14, '#C99A2E') + c(19, 31, 3, CREMA) + c(27, 28, 3.5, CREMA) + c(30, 36, 2.5, CREMA) + c(18, 40, 2, VERDE) + e(44, 40, 13, 9, '#FFF') + c(44, 39, 5.5, '#F59F1E'),
  Mexicana: p('M10 25c12-6 34-2 42 9 7 10 0 22-10 16L12 40c-8-4-8-12-2-15z', MASA) + e(14, 32, 8, 9, CARNE, -20) + c(12, 30, 2.5, VERDE) + c(16, 35, 2.5, ROJO) + l('M26 29l-5 11M36 32l-5 12M45 38l-6 11', TOSTADO, 2.5),
  Chifa: cuenco(ROJO, '#F2C14E') + e(32, 31, 20, 8, '#F2C14E') + c(22, 30, 2.5, VERDE) + c(34, 27, 2.5, '#F0784B') + c(42, 32, 2.5, VERDE) + c(29, 34, 2.5, TOSTADO) + l('M34 27 56 6M42 30 60 14', CAFE, 3),
  Parrillas: e(32, 33, 25, 19, CARNE, -18) + e(31, 31, 20, 14, '#A8422A', -18) + c(41, 26, 6, CREMA) + c(41, 26, 2.5, '#E0BFA8') + l('M18 31l12 11M24 24l16 15', CARNE, 3) + l('M16 12c-4-3 3-5 0-8M28 10c-4-3 3-5 0-8', '#B7B0BE', 2.5),
  Desayunos: p('M8 34c0-14 12-18 22-14 12-9 28 0 26 14-1 15-16 12-22 19-9 8-26-4-26-19z', '#FFF') + l('M8 34c0-14 12-18 22-14 12-9 28 0 26 14-1 15-16 12-22 19-9 8-26-4-26-19z', '#E4DCCB', 2) + c(31, 35, 11, '#F59F1E') + c(27, 31, 3, '#FFD277'),
  Sierra: cuenco(CAFE, '#F2C14E') + e(32, 33, 19, 6, '#E9B94A') + r(20, 24, 10, 10, '#7DB55A', 4) + c(40, 30, 6, CREMA) + l('M26 17c-4-4 3-6 0-10M38 17c-4-4 3-6 0-10', '#B7B0BE', 2.5),
  Entradas: l('M20 28v27M32 24v31M44 28v27', QUESO, 7) + l('M26 22l2 30M39 22l-2 30', MASA, 6) + p('M12 36h40l-5 21c-1 2-29 2-30 0z', ROJO) + e(32, 36, 20, 4, '#B7222E'),
  Acompañantes: l('M20 30 16 9M27 30 25 6M34 30l2-24M41 30l6-21M47 33l8-17', QUESO, 6) + p('M11 27c10 8 32 8 42 0l-6 30c-1 2-29 2-30 0z', ROJO) + c(32, 43, 7, CREMA),
  Almuerzos: e(32, 38, 28, 17, '#D9D4E0') + e(32, 36, 23, 13, '#FFF') + e(24, 33, 11, 8, '#F3EBD8') + c(21, 31, 1.5, MASA) + c(27, 34, 1.5, MASA) + e(42, 34, 10, 8, TOSTADO) + c(34, 43, 5, VERDE) + c(27, 44, 4, ROJO),
  Extras: c(32, 32, 24, '#713CC5') + l('M32 21v22M21 32h22', '#FFF', 6)
};
export const ORDEN = ['Pizza', 'Burgers', 'Pollo', 'Sushi', 'Tacos', 'Mariscos', 'Manabita', 'Crepes', 'Postres', 'Bebidas', 'Mexicana', 'Chifa', 'Parrillas', 'Desayunos', 'Waffles', 'Sierra', 'Acompañantes', 'Entradas', 'Almuerzos', 'Extras'];
const lugar = (cat) => (ORDEN.indexOf(cat) + 1) || ORDEN.length + 1;
export const ordenar = (categorias) => [...categorias].sort((a, b) => lugar(a) - lugar(b));
export const dibujo = (cat) => new DOMParser().parseFromString(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="60" height="60" aria-hidden="true">${DIBUJOS[cat] || DIBUJOS.Extras}</svg>`, 'image/svg+xml').documentElement;

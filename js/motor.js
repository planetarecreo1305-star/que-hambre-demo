export function motor({ SpreadsheetApp, LockService, CacheService, PropertiesService, Utilities, DriveApp, ContentService, Logger }) {
function revisarPago_(d, s) {
  var p = pedido_(d.pedidoId);
  if (p.estado !== 'en_revision') throw fallo('ESTADO', 'Este pago ya fue revisado');
  var pago = leerTabla_('PAGOS').filter(function (x) { return x.pedidoId === p.id && x.estado === 'en_revision'; }).pop();
  var motivo = LIMPIO(d.motivo).slice(0, 200), referencia = LIMPIO(d.referencia).slice(0, 60).toUpperCase();
  if (d.aprobar) {
    if (!referencia) throw fallo('INVALIDO', 'Escribe la referencia que ves en el banco');
    if (leerTabla_('PAGOS').some(function (x) { return x.estado === 'aprobado' && x.referencia.toUpperCase() === referencia; })) {
      throw fallo('INVALIDO', 'Esa referencia ya se usó en otro pago');
    }
  } else if (!motivo) throw fallo('INVALIDO', 'Escribe el motivo del rechazo');
  actualizar_('PAGOS', pago.id, { estado: d.aprobar ? 'aprobado' : 'rechazado', referencia: referencia, revisor: s.usuario, motivo: motivo });
  mover_(p, d.aprobar ? 'pagado' : 'por_pagar', 'admin', s.usuario, motivo);
  return {};
}
function resumenAdmin_() {
  var locales = {}, usuarios = leerTabla_('USUARIOS'), pedidos = leerTabla_('PEDIDOS');
  leerTabla_('RESTAURANTES').forEach(function (r) { locales[r.id] = r.nombre; });
  var cobrados = pedidos.filter(function (p) { return ['pagado', 'preparado', 'en_camino', 'entregado'].indexOf(p.estado) >= 0; });
  return {
    ventas: cobrados.reduce(function (a, p) { return a + p.total; }, 0),
    comida: cobrados.reduce(function (a, p) { return a + p.subtotal - p.descuento; }, 0),
    entregas: pedidos.filter(function (p) { return p.estado === 'entregado'; }).length,
    pagosPendientes: pedidos.filter(function (p) { return p.estado === 'en_revision'; }).length,
    pedidos: pedidos.slice(-60).reverse().map(function (p) {
      var x = resumenPedido_(p);
      x.cliente = p.cliente; x.telefono = p.telefono; x.direccion = p.direccion; x.restaurante = locales[p.restauranteId]; x.problema = p.problema;
      var u = usuarios.filter(function (y) { return y.id === p.repartidorId; })[0];
      if (u) x.repartidor = u.nombre;
      return x;
    }),
    solicitudes: leerTabla_('SOLICITUDES').filter(function (x) { return x.estado === 'pendiente'; }).map(function (x) { delete x._fila; return x; }),
    accesos: usuarios.map(function (u) { return { id: u.id, usuario: u.usuario, rol: u.rol, nombre: u.nombre, activo: u.activo, disponible: u.disponible }; }),
    opiniones: leerTabla_('OPINIONES').slice(-20).reverse().map(function (o) {
      return { restaurante: locales[o.restauranteId], repartidor: o.repartidor, comida: o.comida, tiempo: o.tiempo, comentario: o.comentario };
    }),
    envio: Number(config_('envio')), banco: config_('banco')
  };
}
function comprobante_(d) {
  var pago = leerTabla_('PAGOS').filter(function (x) { return x.pedidoId === String(d.pedidoId); }).pop();
  if (!pago) throw fallo('INVALIDO', 'Este pedido no tiene comprobante');
  var b = DriveApp.getFileById(pago.archivo).getBlob();
  return { tipo: b.getContentType(), base64: Utilities.base64Encode(b.getBytes()) };
}
function solicitud_(d, s) {
  var x = buscar_('SOLICITUDES', String(d.id));
  if (!x || x.estado !== 'pendiente') throw fallo('ESTADO', 'Esa solicitud ya fue atendida');
  actualizar_('SOLICITUDES', x.id, { estado: d.aprobar ? 'aprobada' : 'rechazada' });
  auditar_(s.usuario, x.id, d.aprobar ? 'solicitud aprobada' : 'solicitud rechazada');
  if (!d.aprobar) return {};
  var local = agregar_('RESTAURANTES', { nombre: x.comercio, telefono: x.telefono, direccion: x.direccion, horario: x.horario, abierto: false, premio: 'mitad' });
  var usuario = 'local' + (leerTabla_('USUARIOS').filter(function (u) { return u.rol === 'socio'; }).length + 1);
  return { usuario: usuario, codigo: crearUsuario_(usuario, 'socio', local.id, x.comercio) };
}
// Devuelve un pedido aún no retirado a la lista, con códigos de retiro nuevos.
function soltar_(p, actor) {
  actualizar_('PEDIDOS', p.id, { repartidorId: '', qrRetiro: secreto_(), pinRetiro: pin_(), actualizado: ahora_() });
  auditar_(actor, p.id, 'repartidor liberado');
}
function liberar_(d, s) {
  var p = pedido_(d.pedidoId);
  if (!p.repartidorId || (p.estado !== 'pagado' && p.estado !== 'preparado')) throw fallo('ESTADO', 'Solo se libera antes del retiro');
  soltar_(p, s.usuario);
  return {};
}
function nuevoCodigo_(d, s) {
  var u = buscar_('USUARIOS', String(d.id));
  if (!u) throw fallo('INVALIDO', 'No existe');
  var codigo = secreto_().slice(0, 8);
  actualizar_('USUARIOS', u.id, { huella: huella_(pimienta_() + u.usuario + codigo) });
  cerrarSesiones_(u.id);
  auditar_(s.usuario, u.id, 'código nuevo');
  return { usuario: u.usuario, codigo: codigo };
}
function nuevoRepartidor_(d, s) {
  var nombre = LIMPIO(d.nombre).slice(0, 60);
  if (!nombre) throw fallo('INVALIDO', 'Escribe el nombre');
  var usuario = 'moto' + (leerTabla_('USUARIOS').filter(function (u) { return u.rol === 'repartidor'; }).length + 1);
  var codigo = crearUsuario_(usuario, 'repartidor', '', nombre);
  auditar_(s.usuario, usuario, 'repartidor creado');
  return { usuario: usuario, codigo: codigo };
}
function acceso_(d, s) {
  if (d.id === s.id) throw fallo('INVALIDO', 'No puedes anular tu propio acceso');
  actualizar_('USUARIOS', String(d.id), { activo: !!d.activo });
  if (!d.activo) leerTabla_('PEDIDOS').forEach(function (p) {
    if (p.repartidorId === d.id && (p.estado === 'pagado' || p.estado === 'preparado')) soltar_(p, s.usuario);
  });
  auditar_(s.usuario, d.id, d.activo ? 'acceso activado' : 'acceso anulado');
  return {};
}
function configurar_(d, s) {
  if (d.envio !== undefined) {
    if (typeof d.envio !== 'number' || d.envio % 1 !== 0 || d.envio < 0 || d.envio > 2000) throw fallo('INVALIDO', 'Envío no válido');
    actualizar_('CONFIG', 'envio', { valor: String(d.envio) });
  }
  if (d.banco !== undefined) actualizar_('CONFIG', 'banco', { valor: LIMPIO(d.banco).slice(0, 300) });
  auditar_(s.usuario, 'config', 'cambiada');
  return {};
}
// Vuelve al demo inicial. Los accesos originales se conservan.
function reiniciar_(d, s) {
  if (d.confirmacion !== 'REINICIAR') throw fallo('INVALIDO', 'Escribe REINICIAR para confirmar');
  var vaciar = function (t) {
    var h = hoja_(t);
    h.clearContents();
    h.getRange(1, 1, 1, columnas_(t).length).setValues([columnas_(t).map(function (c) { return c.nombre; })]);
  };
  ['RESTAURANTES', 'PLATOS', 'PEDIDOS', 'PAGOS', 'OPINIONES', 'SOLICITUDES'].forEach(vaciar);
  sembrarCatalogo_();
  leerTabla_('USUARIOS').forEach(function (u) {
    if (u.rol === 'socio' && ['r1', 'r2', 'r3'].indexOf(u.idRef) < 0) actualizar_('USUARIOS', u.id, { activo: false });
  });
  auditar_(s.usuario, 'demo', 'reiniciado');
  return {};
}
function accionesAdmin_() {
  return {
    'admin.resumen': { rol: 'admin', lectura: true, fn: resumenAdmin_ },
    'admin.comprobante': { rol: 'admin', lectura: true, fn: comprobante_ },
    'admin.solicitud': { rol: 'admin', fn: solicitud_ },
    'admin.acceso': { rol: 'admin', fn: acceso_ },
    'admin.liberar': { rol: 'admin', fn: liberar_ },
    'admin.nuevoCodigo': { rol: 'admin', fn: nuevoCodigo_ },
    'admin.nuevoRepartidor': { rol: 'admin', fn: nuevoRepartidor_ },
    'admin.config': { rol: 'admin', fn: configurar_ },
    'admin.reiniciar': { rol: 'admin', fn: reiniciar_ },
    'admin.revisarPago': { rol: 'admin', fn: revisarPago_ },
    'admin.cancelar': { rol: 'admin', fn: function (d, s) {
      var motivo = LIMPIO(d.motivo).slice(0, 200);
      if (!motivo) throw fallo('INVALIDO', 'Escribe el motivo');
      mover_(pedido_(d.pedidoId), 'cancelado', 'admin', s.usuario, motivo);
      return {};
    } }
  };
}

// Única entrada. Cada archivo aporta sus acciones: {rol, lectura, fn(datos, sesion)}.
function acciones_() {
  var todas = { entrar: { fn: entrar_ } };
  [accionesPedidos_, accionesSocio_, accionesRepartidor_, accionesAdmin_].forEach(function (f) {
    var m = f();
    Object.keys(m).forEach(function (k) { todas[k] = m[k]; });
  });
  return todas;
}
function doPost(e) {
  var r;
  try {
    var p = JSON.parse(e.postData.contents), todas = acciones_();
    var a = Object.prototype.hasOwnProperty.call(todas, p.accion) ? todas[p.accion] : null;
    if (!a) throw fallo('INVALIDO', 'Acción desconocida');
    var hacer = function () { return a.fn(p.datos || {}, a.rol ? sesion_(p.token, a.rol) : null); };
    r = { ok: true, datos: a.lectura ? hacer() : conCandado_(hacer) };
  } catch (err) {
    if (!err.codigo) console.error(err.stack || String(err));
    r = { ok: false, codigo: err.codigo || 'ERROR', error: err.codigo ? err.message : 'Algo salió mal. Intenta otra vez.' };
  }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
function doGet() { return ContentService.createTextOutput('qué hambre! — demo'); }

// Acceso a las hojas. n: número, b: sí/no, j: JSON; el resto es texto.
var TABLAS = {
  CONFIG: 'id valor',
  USUARIOS: 'id usuario huella rol idRef nombre activo:b disponible:b',
  RESTAURANTES: 'id nombre telefono direccion horario abierto:b premio',
  PLATOS: 'id restauranteId nombre descripcion categoria precio:n precioPromo:n promoActiva:b disponible:b foto orden:n extras:j borrado:b',
  PEDIDOS: 'id clave enlace cliente telefono direccion lat lng restauranteId items:j subtotal:n envio:n descuento:n total:n estado repartidorId qrRetiro qrEntrega pinRetiro pinEntrega motivo premioUsado:j canjeado:b calificado:b problema gps:j creado actualizado retiro:b',
  PAGOS: 'id pedidoId archivo referencia estado revisor motivo fecha',
  OPINIONES: 'id pedidoId restauranteId repartidor:n comida:n tiempo:n comentario fecha',
  SOLICITUDES: 'id comercio propietario telefono direccion horario ruc estado fecha',
  AUDITORIA: 'id actor entidad cambio motivo fecha'
};

function columnas_(tabla) {
  return TABLAS[tabla].split(' ').map(function (c) { var p = c.split(':'); return { nombre: p[0], tipo: p[1] || 's' }; });
}
function hoja_(tabla) {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tabla);
  if (!h) throw new Error('Falta la hoja ' + tabla);
  return h;
}
function celda_(tipo, v) {
  if (v === undefined || v === null) return '';
  if (tipo === 'n') return Number(v) || 0;
  if (tipo === 'b') return v ? 'SI' : 'NO';
  var t = tipo === 'j' ? JSON.stringify(v) : String(v);
  return /^[=+\-@']/.test(t) ? "'" + t : t; // nunca una fórmula
}
function valor_(tipo, c) {
  // Por si la hoja conserva el apóstrofo que marca texto.
  if (typeof c === 'string' && /^'[=+\-@']/.test(c)) c = c.slice(1);
  if (tipo === 'n') return Number(c) || 0;
  if (tipo === 'b') return c === 'SI' || c === true;
  if (tipo === 'j') return c ? JSON.parse(c) : null;
  return String(c);
}
function leerTabla_(tabla) {
  var h = hoja_(tabla), cols = columnas_(tabla), n = h.getLastRow() - 1;
  if (n < 1) return [];
  return h.getRange(2, 1, n, cols.length).getValues().map(function (f, i) {
    var o = { _fila: i + 2 };
    cols.forEach(function (c, j) { o[c.nombre] = valor_(c.tipo, f[j]); });
    return o;
  });
}
function buscar_(tabla, id) {
  return leerTabla_(tabla).filter(function (o) { return o.id === id; })[0] || null;
}
function agregar_(tabla, obj) {
  if (!obj.id) obj.id = nuevoId_();
  var h = hoja_(tabla), cols = columnas_(tabla);
  if (h.getLastRow() >= h.getMaxRows()) {
    h.insertRowsAfter(h.getMaxRows(), 500);
    h.getRange(h.getLastRow() + 1, 1, 500, cols.length).setNumberFormat('@');
  }
  h.getRange(h.getLastRow() + 1, 1, 1, cols.length).setValues([cols.map(function (c) { return celda_(c.tipo, obj[c.nombre]); })]);
  return obj;
}
function actualizar_(tabla, id, cambios) {
  var o = buscar_(tabla, id);
  if (!o) throw fallo('INVALIDO', 'No existe');
  columnas_(tabla).forEach(function (c, j) {
    if (!(c.nombre in cambios)) return;
    hoja_(tabla).getRange(o._fila, j + 1).setValues([[celda_(c.tipo, cambios[c.nombre])]]);
    o[c.nombre] = cambios[c.nombre];
  });
  return o;
}
function nuevoId_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function secreto_() { return Utilities.getUuid().replace(/-/g, ''); }
function ahora_() { return new Date().toISOString(); }
function fechaLocal_(iso) { return Utilities.formatDate(new Date(iso), 'America/Guayaquil', 'yyyy-MM-dd'); }
function auditar_(actor, entidad, cambio, motivo) {
  agregar_('AUDITORIA', { actor: actor, entidad: entidad, cambio: cambio, motivo: motivo || '', fecha: ahora_() });
}
function config_(clave) { var c = buscar_('CONFIG', clave); return c ? c.valor : ''; }
function conCandado_(fn) {
  var l = LockService.getScriptLock();
  l.waitLock(20000);
  try { var r = fn(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}

// ---------- Archivos ----------
// Primeros bytes de cada tipo permitido.
var TIPOS_ARCHIVO = { 'image/jpeg': [0xFF, 0xD8, 0xFF], 'image/png': [0x89, 0x50, 0x4E, 0x47], 'application/pdf': [0x25, 0x50, 0x44, 0x46] };
function guardarArchivo_(carpeta, tipo, base64, publico) {
  if (!Object.prototype.hasOwnProperty.call(TIPOS_ARCHIVO, tipo) || typeof base64 !== 'string' || !base64) throw fallo('INVALIDO', 'Sube una foto JPG, PNG o un PDF');
  if (base64.length * 0.75 > 2 * 1024 * 1024) throw fallo('INVALIDO', 'El archivo pesa más de 2 MB');
  var bytes = Utilities.base64Decode(base64);
  var inicio = TIPOS_ARCHIVO[tipo];
  if (!inicio.every(function (b, i) { return (bytes[i] + 256) % 256 === b; })) throw fallo('INVALIDO', 'Ese archivo no es una foto o PDF válido');
  var it = DriveApp.getFoldersByName(carpeta);
  var dir = it.hasNext() ? it.next() : DriveApp.createFolder(carpeta);
  var f = dir.createFile(Utilities.newBlob(bytes, tipo, nuevoId_()));
  if (publico) f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return f.getId();
}
function urlFoto_(foto) {
  if (!foto || foto.indexOf('/') >= 0) return foto || '';
  return (globalThis.URL_FOTOS || 'https://drive.google.com/thumbnail?sz=w800&id=') + foto;
}

// Reglas puras: sin hojas ni red. Dinero siempre en centavos.
var TRANSICIONES = {
  'por_confirmar>por_pagar': 'socio', 'por_confirmar>rechazado': 'socio', 'por_pagar>en_revision': 'cliente',
  'en_revision>pagado': 'admin', 'en_revision>por_pagar': 'admin', 'pagado>preparado': 'socio',
  'preparado>en_camino': 'socio', 'preparado>entregado': 'socio', 'en_camino>entregado': 'repartidor'
};
var FINALES = ['entregado', 'rechazado', 'cancelado'];
var SINONIMOS = { hamburguesa: 'burger', hamburguesas: 'burger', pizzas: 'pizza' };

function fallo(codigo, mensaje) { var e = new Error(mensaje); e.codigo = codigo; return e; }

function textoSeguro(s, max) {
  var t = String(s === null || s === undefined ? '' : s).trim().slice(0, max);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}

function sinTildes(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }

function precioVigente(p) {
  return p.promoActiva && p.precioPromo > 0 && p.precioPromo < p.precio ? p.precioPromo : p.precio;
}

function filtrarCatalogo(platos, f) {
  var texto = sinTildes(f.texto).trim();
  texto = SINONIMOS[texto] || texto;
  return platos.filter(function (p) {
    if (texto && sinTildes(p.nombre + ' ' + p.categoria + ' ' + (p.restaurante || '')).indexOf(texto) < 0) return false;
    if (f.categoria && p.categoria !== f.categoria) return false;
    return !f.maximo || precioVigente(p) + (f.conEnvio ? f.envio : 0) <= f.maximo;
  }).sort(function (a, b) { return precioVigente(a) - precioVigente(b); });
}

function calcularTotal(items, platos, envio, premio) {
  if (!Array.isArray(items) || !items.length || items.length > 30) throw fallo('INVALIDO', 'El carrito está vacío');
  var restaurante = null, subtotal = 0;
  items.forEach(function (it) {
    var p = platos.filter(function (x) { return x.id === it.platoId; })[0];
    if (!p) throw fallo('INVALIDO', 'Plato desconocido');
    if (restaurante && p.restauranteId !== restaurante) throw fallo('INVALIDO', 'Un solo restaurante por pedido');
    restaurante = p.restauranteId;
    var n = it.cantidad;
    if (typeof n !== 'number' || n % 1 !== 0 || n < 1 || n > 20) throw fallo('INVALIDO', 'Cantidad no válida');
    var unidad = precioVigente(p);
    (it.extras || []).forEach(function (id) {
      var x = (p.extras || []).filter(function (e) { return e.id === id; })[0];
      if (!x) throw fallo('INVALIDO', 'Extra no válido');
      unidad += x.precio;
    });
    subtotal += unidad * n;
  });
  var descuento = Math.min(premio || 0, subtotal);
  return { subtotal: subtotal, envio: envio, descuento: descuento, total: subtotal + envio - descuento };
}

function puedeTransicionar(desde, hacia, rol) {
  if (hacia === 'cancelado') return rol === 'admin' && FINALES.indexOf(desde) < 0;
  return TRANSICIONES[desde + '>' + hacia] === rol;
}

// subtotales: compras entregadas todavía no usadas en un premio.
function calcularPremio(subtotales, subtotal, modo) {
  if (subtotales.length < 5) return 0;
  var cinco = subtotales.slice(0, 5);
  var tope = Math.round(cinco.reduce(function (a, b) { return a + b; }, 0) / 5);
  return Math.round(Math.min(subtotal, tope) * (modo === 'gratis' ? 1 : 0.5));
}

function platos_() {
  var locales = {};
  leerTabla_('RESTAURANTES').forEach(function (r) { locales[r.id] = r; });
  return leerTabla_('PLATOS').filter(function (p) { return !p.borrado; }).map(function (p) {
    var r = locales[p.restauranteId];
    delete p._fila; delete p.borrado;
    p.extras = p.extras || []; p.foto = urlFoto_(p.foto); p.restaurante = r.nombre; p.abierto = r.abierto;
    return p;
  });
}
function catalogo_() {
  return {
    envio: Number(config_('envio')),
    platos: platos_(),
    restaurantes: leerTabla_('RESTAURANTES').map(function (r) { return { id: r.id, nombre: r.nombre, abierto: r.abierto, horario: r.horario, premio: r.premio }; })
  };
}
function accionesPedidos_() {
  return {
    catalogo: { lectura: true, fn: catalogo_ }, cotizar: { lectura: true, fn: cotizar_ }, crearPedido: { fn: crearPedido_ },
    verPedido: { lectura: true, fn: verPedido_ }, subirComprobante: { fn: subirComprobante_ }, calificar: { fn: calificar_ },
    misPremios: { lectura: true, fn: misPremios_ }
  };
}

// ---------- Pedido ----------
var LIMPIO = function (s) { return String(s === null || s === undefined ? '' : s).trim(); };

function telefono_(t) {
  var x = LIMPIO(t).replace(/[\s\-()]/g, '');
  if (!/^\+?\d{7,15}$/.test(x)) throw fallo('INVALIDO', 'Revisa tu número de teléfono');
  return x;
}
function pin_() { return String(parseInt(secreto_().slice(0, 7), 16) % 1000000).padStart(6, '0'); }

// Compras entregadas que todavía no se usaron en un premio, por restaurante.
function acumuladas_(telefono, restauranteId) {
  return leerTabla_('PEDIDOS').filter(function (p) {
    return p.telefono === telefono && p.restauranteId === restauranteId && p.estado === 'entregado' && !p.canjeado;
  });
}

function cuenta_(d) {
  var platos = platos_();
  var items = (Array.isArray(d.items) ? d.items : []).map(function (i) {
    return { platoId: String(i && i.platoId), cantidad: i && i.cantidad, extras: (i && Array.isArray(i.extras) ? i.extras : []).map(String) };
  });
  items.forEach(function (i) {
    var p = platos.filter(function (x) { return x.id === i.platoId; })[0];
    if (p && (!p.disponible || !p.abierto)) throw fallo('NO_DISPONIBLE', (p.abierto ? p.nombre + ' se agotó' : p.restaurante + ' está cerrado'));
  });
  var envio = d.retiro === true ? 0 : Number(config_('envio'));
  var base = calcularTotal(items, platos, envio, 0);
  var porId = {};
  platos.forEach(function (p) { porId[p.id] = p; });
  var restauranteId = porId[items[0].platoId].restauranteId;
  var tel = LIMPIO(d.telefono) ? telefono_(d.telefono) : '';
  var previas = tel ? acumuladas_(tel, restauranteId).slice(0, 5) : [];
  var modo = buscar_('RESTAURANTES', restauranteId).premio;
  var premio = calcularPremio(previas.map(function (p) { return p.subtotal; }), base.subtotal, modo);
  var t = calcularTotal(items, platos, envio, premio);
  t.restauranteId = restauranteId;
  t.usadas = premio ? previas.map(function (p) { return p.id; }) : [];
  t.items = items.map(function (i) {
    var p = porId[i.platoId], extras = (p.extras || []).filter(function (e) { return i.extras.indexOf(e.id) >= 0; });
    return { platoId: p.id, nombre: p.nombre, cantidad: i.cantidad,
      unidad: precioVigente(p) + extras.reduce(function (a, e) { return a + e.precio; }, 0),
      extras: extras.map(function (e) { return e.nombre; }) };
  });
  return t;
}

function cotizar_(d) {
  var t = cuenta_(d);
  return { subtotal: t.subtotal, envio: t.envio, descuento: t.descuento, total: t.total };
}

function crearPedido_(d) {
  var clave = LIMPIO(d.clave).slice(0, 60), tel = telefono_(d.telefono);
  if (clave.length < 8) throw fallo('INVALIDO', 'Pedido incompleto');
  var igual = leerTabla_('PEDIDOS').filter(function (p) { return p.clave === clave && p.telefono === tel; })[0];
  if (igual) return { pedidoId: igual.id, enlace: igual.enlace };
  var nombre = LIMPIO(d.nombre).slice(0, 60);
  var retiro = d.retiro === true, direccion = retiro ? 'Retira en el local' : LIMPIO(d.direccion).slice(0, 200);
  if (!nombre || !direccion) throw fallo('INVALIDO', 'Falta tu nombre o dirección');
  var t = cuenta_(d);
  if (d.totalVisto !== t.total) throw fallo('CAMBIO', 'El total cambió: ahora es $' + (t.total / 100).toFixed(2) + '. Revisa y confirma.');
  var gps = !retiro && isFinite(d.lat) && isFinite(d.lng);
  var p = agregar_('PEDIDOS', {
    retiro: retiro, clave: clave, enlace: secreto_(), cliente: nombre, telefono: tel, direccion: direccion,
    lat: gps ? Number(d.lat) : '', lng: gps ? Number(d.lng) : '', restauranteId: t.restauranteId, items: t.items,
    subtotal: t.subtotal, envio: t.envio, descuento: t.descuento, total: t.total, estado: 'por_confirmar',
    qrRetiro: secreto_(), qrEntrega: secreto_(), pinRetiro: pin_(), pinEntrega: pin_(),
    premioUsado: t.usadas, canjeado: t.usadas.length > 0, calificado: false, creado: ahora_(), actualizado: ahora_()
  });
  t.usadas.forEach(function (id) { actualizar_('PEDIDOS', id, { canjeado: true }); });
  auditar_('cliente:' + tel, p.id, 'creado');
  return { pedidoId: p.id, enlace: p.enlace };
}

// Único lugar donde cambia el estado de un pedido.
function mover_(p, hacia, rol, actor, motivo, extra) {
  if (!puedeTransicionar(p.estado, hacia, rol)) throw fallo('ESTADO', 'El pedido ya cambió. Actualiza la pantalla.');
  var cambios = extra || {};
  cambios.estado = hacia; cambios.motivo = motivo || ''; cambios.actualizado = ahora_();
  if (hacia === 'entregado' || hacia === 'cancelado') cambios.gps = null;
  if (hacia === 'rechazado' || hacia === 'cancelado') {
    (p.premioUsado || []).forEach(function (id) { actualizar_('PEDIDOS', id, { canjeado: false }); });
  }
  actualizar_('PEDIDOS', p.id, cambios);
  auditar_(actor, p.id, p.estado + ' > ' + hacia, motivo);
}
function pedido_(id) {
  var p = buscar_('PEDIDOS', String(id || ''));
  if (!p) throw fallo('NO_AUTORIZADO', 'Pedido no encontrado');
  return p;
}
function pedidoCliente_(d) {
  var p = pedido_(d.pedidoId);
  if (!d.enlace || p.enlace !== d.enlace) throw fallo('NO_AUTORIZADO', 'Este enlace no es válido');
  return p;
}
function resumenPedido_(p) {
  return { id: p.id, estado: p.estado, items: p.items, subtotal: p.subtotal, envio: p.envio, descuento: p.descuento,
    total: p.total, retiro: p.retiro, motivo: p.motivo, creado: p.creado };
}

function verPedido_(d) {
  var p = pedidoCliente_(d), r = resumenPedido_(p);
  r.restauranteId = p.restauranteId; r.cliente = p.cliente; r.direccion = p.direccion; r.calificado = p.calificado;
  r.restaurante = buscar_('RESTAURANTES', p.restauranteId).nombre;
  if (p.repartidorId) r.repartidor = buscar_('USUARIOS', p.repartidorId).nombre;
  if (p.estado === 'por_pagar') r.banco = config_('banco');
  if (p.estado === 'en_camino' || (p.retiro && p.estado === 'preparado')) {
    r.pinEntrega = p.pinEntrega; r.qrEntrega = 'QHE:' + p.qrEntrega;
    if (p.gps) r.gps = p.gps;
  }
  return r;
}

function subirComprobante_(d) {
  var p = pedidoCliente_(d);
  if (p.estado !== 'por_pagar') throw fallo('ESTADO', 'Este pedido no está esperando pago');
  var archivo = guardarArchivo_('qh-comprobantes', d.tipo, d.base64, false);
  agregar_('PAGOS', { pedidoId: p.id, archivo: archivo, estado: 'en_revision', fecha: ahora_() });
  mover_(p, 'en_revision', 'cliente', 'cliente:' + p.telefono);
  return {};
}

function calificar_(d) {
  var p = pedidoCliente_(d);
  if (p.estado !== 'entregado' || p.calificado) throw fallo('ESTADO', 'Este pedido ya no se puede calificar');
  var o = { pedidoId: p.id, restauranteId: p.restauranteId, comentario: LIMPIO(d.comentario).slice(0, 400), fecha: ahora_() };
  ['repartidor', 'comida', 'tiempo'].forEach(function (k) {
    if ([1, 2, 3, 4, 5].indexOf(d[k]) < 0) throw fallo('INVALIDO', 'Las estrellas van de 1 a 5');
    o[k] = d[k];
  });
  agregar_('OPINIONES', o);
  actualizar_('PEDIDOS', p.id, { calificado: true });
  return {};
}

function misPremios_(d) {
  var tel = telefono_(d.telefono);
  var suyo = leerTabla_('PEDIDOS').some(function (p) { return p.telefono === tel && p.enlace === d.enlace; });
  if (!suyo) throw fallo('NO_AUTORIZADO', 'Haz un pedido para ver tus premios');
  return leerTabla_('RESTAURANTES').map(function (r) {
    return { restauranteId: r.id, nombre: r.nombre, premio: r.premio, compras: Math.min(5, acumuladas_(tel, r.id).length) };
  }).filter(function (x) { return x.compras > 0; });
}

var ACTIVOS_REPARTO = ['pagado', 'preparado', 'en_camino'];

function miPedido_(s) {
  return leerTabla_('PEDIDOS').filter(function (p) { return p.repartidorId === s.id && ACTIVOS_REPARTO.indexOf(p.estado) >= 0; })[0] || null;
}
function propio_(d, s) {
  var p = pedido_(d.pedidoId);
  if (p.repartidorId !== s.id) throw fallo('NO_AUTORIZADO', 'Esa entrega no es tuya');
  return p;
}
function ofertas_(d, s) {
  var locales = {};
  leerTabla_('RESTAURANTES').forEach(function (r) { locales[r.id] = r; });
  var mio = miPedido_(s), actual = null;
  if (mio) {
    actual = { id: mio.id, estado: mio.estado, restaurante: locales[mio.restauranteId].nombre, cliente: mio.cliente,
      telefono: mio.telefono, direccion: mio.direccion, lat: mio.lat, lng: mio.lng, envio: mio.envio };
    if (mio.estado !== 'en_camino') { actual.qrRetiro = 'QHR:' + mio.qrRetiro; actual.pinRetiro = mio.pinRetiro; }
  }
  var libres = !s.disponible || mio ? [] : leerTabla_('PEDIDOS').filter(function (p) {
    return !p.retiro && !p.repartidorId && (p.estado === 'pagado' || p.estado === 'preparado');
  }).map(function (p) {
    return { id: p.id, restaurante: locales[p.restauranteId].nombre, direccion: p.direccion, envio: p.envio };
  });
  return { nombre: s.nombre, disponible: s.disponible, actual: actual, ofertas: libres };
}
function accionesRepartidor_() {
  return {
    'rep.disponible': { rol: 'repartidor', fn: function (d, s) { actualizar_('USUARIOS', s.id, { disponible: !!d.si }); return {}; } },
    'rep.ofertas': { rol: 'repartidor', lectura: true, fn: ofertas_ },
    'rep.aceptar': { rol: 'repartidor', fn: function (d, s) {
      var p = pedido_(d.pedidoId);
      if (!s.disponible || miPedido_(s) || p.retiro || p.repartidorId || (p.estado !== 'pagado' && p.estado !== 'preparado')) {
        throw fallo('ESTADO', 'Esa entrega ya no está libre');
      }
      actualizar_('PEDIDOS', p.id, { repartidorId: s.id, actualizado: ahora_() });
      auditar_(s.usuario, p.id, 'aceptado por repartidor');
      return {};
    } },
    'rep.ubicacion': { rol: 'repartidor', fn: function (d, s) {
      var p = propio_(d, s);
      if (p.estado !== 'en_camino') throw fallo('ESTADO', 'La ubicación solo se comparte durante la entrega');
      if (!isFinite(d.lat) || !isFinite(d.lng) || Math.abs(d.lat) > 90 || Math.abs(d.lng) > 180) throw fallo('INVALIDO', 'Ubicación no válida');
      actualizar_('PEDIDOS', p.id, { gps: { lat: Number(d.lat), lng: Number(d.lng), hora: ahora_() } });
      return {};
    } },
    'rep.entregar': { rol: 'repartidor', fn: function (d, s) {
      var p = propio_(d, s);
      if (p.estado !== 'en_camino') throw fallo('ESTADO', 'Este pedido no está en camino');
      verificarPrueba_('entrega', p, d.prueba, 'QHE:' + p.qrEntrega, p.pinEntrega);
      mover_(p, 'entregado', 'repartidor', s.usuario);
      return {};
    } },
    'rep.problema': { rol: 'repartidor', fn: function (d, s) {
      var p = propio_(d, s), t = LIMPIO(d.texto).slice(0, 300);
      actualizar_('PEDIDOS', p.id, { problema: t });
      auditar_(s.usuario, p.id, 'problema', t);
      return {};
    } }
  };
}

// Locales que la demo muestra cerrados, para ver cómo se ven.
var CERRADOS = ['r10', 'r12', 'r14'];
// Datos ficticios. Ejecutar "sembrar" una vez desde el editor: los códigos salen en el registro.
function sembrar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName('USUARIOS') && ss.getSheetByName('USUARIOS').getLastRow() > 1) throw new Error('Ya hay datos. Usa "reiniciar" en el panel.');
  Object.keys(TABLAS).forEach(function (t) {
    var h = ss.getSheetByName(t) || ss.insertSheet(t), cols = columnas_(t).map(function (c) { return c.nombre; });
    if (h.getMaxColumns() < cols.length) h.insertColumnsAfter(h.getMaxColumns(), cols.length - h.getMaxColumns());
    h.getRange(1, 1, h.getMaxRows(), h.getMaxColumns()).setNumberFormat('@');
    h.getRange(1, 1, 1, cols.length).setValues([cols]);
  });
  agregar_('CONFIG', { id: 'envio', valor: '150' });
  agregar_('CONFIG', { id: 'banco', valor: 'DEMO · Banco de Ejemplo · Cuenta 000000000 · Qué Hambre (no transferir)' });
  var claves = { admin: crearUsuario_('admin', 'admin', '', 'Miguel') };
  sembrarCatalogo_();
  leerTabla_('RESTAURANTES').forEach(function (r, i) { claves['local' + (i + 1)] = crearUsuario_('local' + (i + 1), 'socio', r.id, r.nombre); });
  ['Carlos', 'Andrea', 'Luis'].forEach(function (n, i) { claves['moto' + (i + 1)] = crearUsuario_('moto' + (i + 1), 'repartidor', '', n); });
  Logger.log(JSON.stringify(claves, null, 2));
  return claves;
}

function sembrarCatalogo_() {
  var queso = { id: 'queso', nombre: 'Extra de queso', precio: 75 }, papas = { id: 'papas', nombre: 'Papas fritas', precio: 150 };
  var locales = [
    ['r1', 'La Brasa Demo', [['Burger clásica', 'Burgers', 250, 'Carne a la brasa, lechuga, tomate y salsa de la casa.', 'img/burger.jpg', [queso, papas]],
      ['Doble smash', 'Burgers', 450, 'Doble carne, queso fundido y cebolla.', 'img/smash.jpg', [queso, papas]],
      ['Pollo con papas', 'Pollo', 600, 'Presa dorada con papas fritas.', 'img/pollo.jpg', []]]],
    ['r2', 'Horno Manaba Demo', [['Pizza personal', 'Pizza', 500, 'Masa del día, mozzarella y pepperoni.', 'img/pizza.jpg', [queso]],
      ['Pizza familiar', 'Pizza', 1400, 'Ocho porciones para compartir.', 'img/pizza.jpg', [queso]],
      ['Lasaña', 'Pizza', 550, 'Al horno, con carne y queso.', '', []]]],
    ['r3', 'Sazón de Chone Demo', [['Encebollado manabita', 'Manabita', 350, 'Con albacora, yuca y chifles.', 'img/encebollado.jpg', []],
      ['Almuerzo completo', 'Almuerzos', 300, 'Sopa, segundo y jugo.', 'img/almuerzo.jpg', []],
      ['Seco de gallina', 'Manabita', 450, 'Gallina criolla con arroz y maduro.', 'img/almuerzo.jpg', []]]],
    ['r4', 'Don Tocino Burger Demo', [['Doble tocino', 'Burgers', 550, 'Dos carnes, doble queso y tocino crocante.', 'img/doble-tocino.jpg', [queso, papas]],
      ['Combo Don Tocino', 'Burgers', 700, 'Doble tocino con papas fritas.', 'img/combo.jpg', [queso]],
      ['Tocino sencilla', 'Burgers', 350, 'Una carne, queso y tocino.', 'img/burger.jpg', [queso, papas]],
      ['Porción de papas', 'Extras', 150, 'Crocantes, con sal.', 'img/papas.jpg', []]]],
    ['r5', 'La Morada Burger Demo', [['Clásica morada', 'Burgers', 400, 'Carne, queso, cebolla morada y tomate.', 'img/gourmet.jpg', [queso, papas]],
      ['Cebolla caramelizada', 'Burgers', 500, 'Tocino, queso y cebolla dorada.', 'img/cebolla.jpg', [queso, papas]],
      ['Súper doble', 'Burgers', 650, 'Doble carne y doble queso.', 'img/smash.jpg', [queso, papas]],
      ['Churros con chocolate', 'Postres', 200, 'Cinco churros con salsa de chocolate.', 'img/churros.jpg', []]]],
    ['r6', 'El Monstruo Burger Demo', [['El Monstruo', 'Burgers', 900, 'Para los de mucha hambre: doble carne, tocino y papas.', 'img/combo.jpg', [queso]],
      ['La Chonera', 'Burgers', 450, 'Carne, queso, tocino y salsa de la casa.', 'img/cebolla.jpg', [queso, papas]],
      ['Mini burger', 'Burgers', 200, 'Pequeña y sabrosa.', 'img/gourmet.jpg', [queso, papas]],
      ['Dúo smash', 'Burgers', 800, 'Dos smash para compartir.', 'img/smash.jpg', [queso]]]],
    ['r7', 'Nami Sushi Demo', [
      ['Edamame', 'Entradas', 350, 'Vainas de soya con sal.', '', []],
      ['Gyozas', 'Entradas', 450, 'Doradas, con salsa.', 'img/nami-gyozas.jpg', []],
      ['Camarones tempura', 'Entradas', 550, 'Crocantes.', '', []],
      ['Dragon Roll', 'Sushi', 950, '10 piezas.', 'img/nami-rolls.jpg', []],
      ['Tokyo Fire', 'Sushi', 1050, '10 piezas.', 'img/nami-portada.jpg', []],
      ['Crunchy Roll', 'Sushi', 850, '10 piezas.', 'img/nami-rolls.jpg', []],
      ['Tropical Roll', 'Sushi', 850, '10 piezas.', 'img/nami-portada.jpg', []],
      ['California Roll', 'Sushi', 750, '10 piezas.', 'img/nami-rolls.jpg', []],
      ['Black Samurai', 'Sushi', 1150, '10 piezas.', 'img/nami-portada.jpg', []],
      ['Tokyo Box', 'Sushi', 1600, 'Combo de 20 piezas.', 'img/nami-combo.jpg', []],
      ['Samurai Box', 'Sushi', 2200, 'Combo de 30 piezas.', 'img/nami-combo.jpg', []],
      ['Nami Party', 'Sushi', 3400, 'Combo de 50 piezas.', 'img/nami-combo.jpg', []],
      ['Sushi Lovers', 'Sushi', 2000, '24 piezas y 2 bebidas.', 'img/nami-combo.jpg', []],
      ['Limonada de hierbabuena', 'Bebidas', 250, 'Bien fría.', '', []],
      ['Maracuyá frozen', 'Bebidas', 300, 'Granizado.', '', []],
      ['Té japonés frío', 'Bebidas', 250, 'Con hielo.', 'img/nami-te.jpg', []],
      ['Gaseosa', 'Bebidas', 150, 'Personal.', '', []],
      ['Agua mineral', 'Bebidas', 100, 'Personal.', '', []],
      ['Mochis de chocolate', 'Postres', 350, 'Rellenos de chocolate.', 'img/nami-mochi.jpg', []],
      ['Cheesecake de maracuyá', 'Postres', 400, 'Porción individual.', 'img/torta.svg', []],
      ['Helado tempura', 'Postres', 450, 'Helado frito.', 'img/helado.svg', []]]],
    ['r8', 'Dulce Chone Demo', [['Churros clásicos', 'Postres', 150, 'Con azúcar y canela.', 'img/churros.jpg', []],
      ['Churros rellenos', 'Postres', 300, 'Con manjar y chocolate.', 'img/churros.jpg', []],
      ['Torta de chocolate', 'Postres', 250, 'Porción generosa.', 'img/torta.svg', []],
      ['Helado triple', 'Postres', 200, 'Tres sabores.', 'img/helado.svg', []],
      ['Tres leches', 'Postres', 250, 'Húmedo y suave.', 'img/tres-leches.svg', []]]],
    ['r9', 'Mariscos El Puerto Demo', [['Ceviche de camarón', 'Mariscos', 650, 'Con chifles y canguil.', 'img/ceviche.svg', []],
      ['Ceviche mixto', 'Mariscos', 800, 'Camarón, pescado y concha.', 'img/ceviche.svg', []],
      ['Encebollado especial', 'Mariscos', 450, 'Doble albacora.', 'img/encebollado.jpg', []],
      ['Arroz marinero', 'Mariscos', 900, 'Con mariscos frescos.', 'img/chaulafan.svg', []]]],
    ['r10', 'Chifa Dragón Demo', [['Chaulafán de pollo', 'Chifa', 350, 'Porción abundante.', 'img/chaulafan.svg', []],
      ['Chaulafán especial', 'Chifa', 500, 'Pollo, carne y camarón.', 'img/chaulafan.svg', []],
      ['Tallarín saltado', 'Chifa', 450, 'Con verduras frescas.', 'img/chaulafan.svg', []],
      ['Combo familiar chifa', 'Chifa', 1500, 'Para cuatro personas.', 'img/chaulafan.svg', []]]],
    ['r11', 'Parrilla Don Lucho Demo', [['Parrillada personal', 'Parrillas', 750, 'Carne, chorizo y pollo.', 'img/parrillada.svg', []],
      ['Parrillada para dos', 'Parrillas', 1350, 'Con papas y ensalada.', 'img/parrillada.svg', []],
      ['Pincho mixto', 'Parrillas', 300, 'Con maduro y salsa.', 'img/parrillada.svg', []],
      ['Costillas BBQ', 'Parrillas', 1100, 'Bañadas en salsa.', 'img/parrillada.svg', []]]],
    ['r12', 'Pollo Dorado Demo', [['Cuarto de pollo', 'Pollo', 375, 'Con arroz, papas y ensalada.', 'img/pollo.jpg', []],
      ['Medio pollo', 'Pollo', 700, 'Para dos personas.', 'img/pollo.jpg', []],
      ['Pollo entero', 'Pollo', 1300, 'Para toda la familia.', 'img/pollo.jpg', []],
      ['Alitas BBQ', 'Pollo', 500, 'Ocho alitas con papas.', 'img/pollo.jpg', []]]],
    ['r13', 'Café La Esquina Demo', [['Café pasado', 'Bebidas', 125, 'Café manabita.', 'img/cafe.svg', []],
      ['Batido de fruta', 'Bebidas', 200, 'Mora, guineo o frutilla.', 'img/batido.svg', []],
      ['Capuchino', 'Bebidas', 225, 'Con espuma cremosa.', 'img/cafe.svg', []],
      ['Torta del día', 'Postres', 200, 'Pregunta el sabor.', 'img/torta.svg', []]]],
    ['r14', 'Taquería La Choza Demo', [['Tres tacos de carne', 'Tacos', 400, 'Con salsa y limón.', 'img/taco.svg', []],
      ['Tres tacos de pollo', 'Tacos', 375, 'Con guacamole.', 'img/taco.svg', []],
      ['Burrito grande', 'Tacos', 525, 'Carne, arroz y fréjol.', 'img/taco.svg', []],
      ['Nachos para compartir', 'Tacos', 600, 'Con queso fundido.', 'img/taco.svg', []]]],
    ['r15', 'Maison Crêpes Demo', [
      ['Crepe Nutella y fresas', 'Crepes', 550, 'Crepe dulce.', 'img/maison-portada.jpg', []],
      ['Crepe banana y chocolate', 'Crepes', 450, 'Crepe dulce.', 'img/maison-dulce.jpg', []],
      ['Crepe dulce de leche', 'Crepes', 450, 'Crepe dulce.', 'img/maison-dulce.jpg', []],
      ['Crepe frutos rojos', 'Crepes', 550, 'Crepe dulce.', 'img/maison-dulce.jpg', []],
      ['Crepe Maison', 'Crepes', 650, 'La especialidad dulce de la casa.', 'img/maison-dulce.jpg', []],
      ['Crepe pollo y champiñones', 'Crepes', 650, 'Crepe salado.', 'img/maison-salado.jpg', []],
      ['Crepe jamón y queso', 'Crepes', 550, 'Crepe salado.', 'img/maison-salado.jpg', []],
      ['Crepe caprese', 'Crepes', 600, 'Crepe salado.', 'img/maison-salado.jpg', []],
      ['Crepe pollo BBQ', 'Crepes', 650, 'Crepe salado.', 'img/maison-salado.jpg', []],
      ['Crepe mediterráneo', 'Crepes', 700, 'Crepe salado.', 'img/maison-salado.jpg', []],
      ['Waffle clásico con miel', 'Waffles', 400, 'Recién hecho.', 'img/maison-waffle.jpg', []],
      ['Waffle Nutella y fresas', 'Waffles', 550, 'Recién hecho.', 'img/maison-waffle.jpg', []],
      ['Waffle con helado', 'Waffles', 600, 'Con una bola de helado.', 'img/maison-waffle.jpg', []],
      ['Espresso', 'Bebidas', 175, 'Café corto.', 'img/maison-cafe.jpg', []],
      ['Cappuccino', 'Bebidas', 250, 'Con espuma de leche.', 'img/maison-cafe.jpg', []],
      ['Chocolate caliente', 'Bebidas', 300, 'Cremoso.', 'img/maison-cafe.jpg', []],
      ['Frappé de vainilla', 'Bebidas', 350, 'Bien frío.', '', []],
      ['Limonada de hierbabuena', 'Bebidas', 250, 'Bien fría.', '', []],
      ['Crepe dulce + café', 'Crepes', 650, 'Combo.', 'img/maison-combo.jpg', []],
      ['Crepe salado + bebida', 'Crepes', 850, 'Combo.', 'img/maison-combo.jpg', []],
      ['Dúo Maison', 'Crepes', 1499, '2 crepes y 2 bebidas.', 'img/maison-combo.jpg', []]]],
    ['r16', 'Brasa Burger Demo', [
      ['Classic Burger', 'Burgers', 550, 'Hamburguesa clásica.', 'img/brasa-clasicas.jpg', []],
      ['Cheeseburger', 'Burgers', 600, 'Con queso cheddar.', 'img/brasa-clasicas.jpg', []],
      ['Bacon Burger', 'Burgers', 700, 'Con tocino crocante.', 'img/brasa-clasicas.jpg', []],
      ['Double Smash', 'Burgers', 850, 'Doble carne.', 'img/brasa-clasicas.jpg', []],
      ['Crispy Chicken', 'Burgers', 650, 'De pollo crocante.', 'img/brasa-clasicas.jpg', []],
      ['La Brasa', 'Burgers', 850, 'La especialidad de la casa.', 'img/brasa-portada.jpg', []],
      ['BBQ Smokehouse', 'Burgers', 900, 'Gourmet, con salsa BBQ.', 'img/brasa-portada.jpg', []],
      ['Mushroom Swiss', 'Burgers', 800, 'Con champiñones y queso suizo.', 'img/brasa-gourmet.jpg', []],
      ['Truffle Burger', 'Burgers', 950, 'Gourmet, con trufa.', 'img/brasa-gourmet.jpg', []],
      ['Veggie Burger', 'Burgers', 700, 'Sin carne.', 'img/brasa-gourmet.jpg', []],
      ['Papas clásicas', 'Acompañantes', 250, 'Crocantes.', 'img/brasa-papas.jpg', []],
      ['Papas con cheddar y bacon', 'Acompañantes', 450, 'Para compartir.', 'img/brasa-papas.jpg', []],
      ['Aros de cebolla', 'Acompañantes', 350, 'Apanados.', 'img/brasa-papas.jpg', []],
      ['Nuggets de pollo', 'Acompañantes', 400, 'Con salsa.', '', []],
      ['Gaseosa', 'Bebidas', 150, 'Personal.', '', []],
      ['Limonada artesanal', 'Bebidas', 250, 'Bien fría.', 'img/brasa-bebidas.jpg', []],
      ['Maracuyá frozen', 'Bebidas', 300, 'Granizado.', '', []],
      ['Milkshake de chocolate', 'Bebidas', 400, 'Con crema.', 'img/brasa-bebidas.jpg', []],
      ['Classic + papas + bebida', 'Burgers', 850, 'Combo.', 'img/brasa-combo.jpg', []],
      ['Double Smash + papas + bebida', 'Burgers', 1150, 'Combo.', 'img/brasa-combo.jpg', []],
      ['Dúo Brasa', 'Burgers', 1999, '2 burgers, 2 papas y 2 bebidas.', 'img/brasa-combo.jpg', []]]],
    ['r17', 'Forno Rosso Demo', [
      ['Pizza Margarita', 'Pizza', 850, 'Clásica de 30 cm.', 'img/forno-clasicas.jpg', []],
      ['Pizza Pepperoni', 'Pizza', 1000, 'Clásica de 30 cm.', 'img/forno-clasicas.jpg', []],
      ['Pizza Hawaiana', 'Pizza', 1050, 'Clásica de 30 cm.', 'img/forno-clasicas.jpg', []],
      ['Pizza jamón y champiñones', 'Pizza', 1050, 'Clásica de 30 cm.', 'img/forno-clasicas.jpg', []],
      ['Pizza cuatro quesos', 'Pizza', 1150, 'Clásica de 30 cm.', 'img/forno-clasicas.jpg', []],
      ['Pizza Forno Rosso', 'Pizza', 1350, 'Gourmet de 30 cm.', 'img/forno-gourmet.jpg', []],
      ['Pizza prosciutto y rúcula', 'Pizza', 1300, 'Gourmet de 30 cm.', 'img/forno-gourmet.jpg', []],
      ['Pizza pollo BBQ', 'Pizza', 1200, 'Gourmet de 30 cm.', 'img/forno-gourmet.jpg', []],
      ['Pizza burrata y albahaca', 'Pizza', 1400, 'Gourmet de 30 cm.', 'img/forno-gourmet.jpg', []],
      ['Pizza mediterránea', 'Pizza', 1250, 'Gourmet de 30 cm.', 'img/forno-gourmet.jpg', []],
      ['Pan de ajo', 'Acompañantes', 350, 'Para compartir.', 'img/forno-lados.jpg', []],
      ['Palitos de mozzarella', 'Acompañantes', 450, 'Para compartir.', 'img/forno-lados.jpg', []],
      ['Alitas BBQ de la casa', 'Acompañantes', 600, 'Para compartir.', 'img/forno-lados.jpg', []],
      ['Bruschettas', 'Acompañantes', 450, 'Para compartir.', 'img/forno-lados.jpg', []],
      ['Gaseosa', 'Bebidas', 150, 'Bien fría.', 'img/forno-bebidas.jpg', []],
      ['Limonada artesanal', 'Bebidas', 250, 'Bien fría.', 'img/forno-bebidas.jpg', []],
      ['Té frío', 'Bebidas', 250, 'Bien fría.', 'img/forno-bebidas.jpg', []],
      ['Maracuyá frozen', 'Bebidas', 300, 'Bien fría.', 'img/forno-bebidas.jpg', []],
      ['Pizza clásica + bebida', 'Pizza', 1199, 'Combo.', 'img/forno-combo.jpg', []],
      ['Pizza gourmet + pan de ajo', 'Pizza', 1599, 'Combo.', 'img/forno-combo.jpg', []],
      ['Combo Familiar: 2 pizzas + 4 bebidas', 'Pizza', 2499, 'Combo.', 'img/forno-combo.jpg', []]]],
    ['r18', 'Sabor de Mi Tierra Demo', [
      ['Bolón de verde con queso', 'Desayunos', 300, 'Recién hecho.', 'img/tierra-desayuno.jpg', []],
      ['Tigrillo manabita', 'Desayunos', 450, 'Recién hecho.', 'img/tierra-desayuno.jpg', []],
      ['Corviche', 'Desayunos', 200, 'Recién hecho.', 'img/tierra-desayuno.jpg', []],
      ['Empanada de verde', 'Desayunos', 150, 'Recién hecho.', 'img/tierra-desayuno.jpg', []],
      ['Encebollado', 'Manabita', 450, 'Sabor de la Costa.', 'img/tierra-costa.jpg', []],
      ['Ceviche de camarón', 'Manabita', 850, 'Sabor de la Costa.', 'img/tierra-costa.jpg', []],
      ['Viche de pescado', 'Manabita', 650, 'Sabor de la Costa.', 'img/tierra-costa.jpg', []],
      ['Arroz marinero', 'Manabita', 950, 'Sabor de la Costa.', 'img/tierra-costa.jpg', []],
      ['Seco de gallina criolla', 'Manabita', 700, 'Sabor de la Costa.', 'img/tierra-costa.jpg', []],
      ['Hornado con mote', 'Sierra', 750, 'Sabor de la Sierra.', 'img/tierra-sierra.jpg', []],
      ['Llapingachos', 'Sierra', 650, 'Sabor de la Sierra.', 'img/tierra-sierra.jpg', []],
      ['Fritada', 'Sierra', 700, 'Sabor de la Sierra.', 'img/tierra-sierra.jpg', []],
      ['Locro de papa', 'Sierra', 450, 'Sabor de la Sierra.', 'img/tierra-sierra.jpg', []],
      ['Jugo de maracuyá', 'Bebidas', 200, 'Para acompañar.', 'img/tierra-bebidas.jpg', []],
      ['Jugo de mora', 'Bebidas', 200, 'Para acompañar.', 'img/tierra-bebidas.jpg', []],
      ['Agua aromática', 'Bebidas', 100, 'Para acompañar.', 'img/tierra-bebidas.jpg', []],
      ['Café pasado', 'Bebidas', 150, 'Para acompañar.', 'img/tierra-bebidas.jpg', []],
      ['Gaseosa', 'Bebidas', 150, 'Para acompañar.', 'img/tierra-bebidas.jpg', []],
      ['Dulce de higo con queso', 'Postres', 300, 'Tradicional.', 'img/tierra-postres.jpg', []],
      ['Tres leches', 'Postres', 350, 'Tradicional.', 'img/tierra-postres.jpg', []],
      ['Cocadas manabitas', 'Postres', 200, 'Tradicional.', 'img/tierra-postres.jpg', []]]],
    ['r19', 'Marea Alta Demo', [
      ['Ceviche de camarón', 'Mariscos', 850, 'Con chifles.', 'img/marea-ceviche.jpg', []],
      ['Ceviche de pescado', 'Mariscos', 750, 'Con chifles.', 'img/marea-ceviche.jpg', []],
      ['Ceviche de concha', 'Mariscos', 900, 'Con chifles.', 'img/marea-ceviche.jpg', []],
      ['Ceviche mixto', 'Mariscos', 1050, 'Con chifles.', 'img/marea-ceviche.jpg', []],
      ['Pescado frito', 'Mariscos', 850, 'Con arroz y patacones.', 'img/marea-pescado.jpg', []],
      ['Filete a la plancha', 'Mariscos', 900, 'Con arroz y patacones.', 'img/marea-pescado.jpg', []],
      ['Pescado apanado', 'Mariscos', 950, 'Con arroz y patacones.', 'img/marea-pescado.jpg', []],
      ['Encocado de pescado', 'Mariscos', 1100, 'Con arroz y patacones.', 'img/marea-pescado.jpg', []],
      ['Arroz marinero', 'Mariscos', 1050, 'Especialidad de la casa.', 'img/marea-especial.jpg', []],
      ['Cazuela de mariscos', 'Mariscos', 1250, 'Especialidad de la casa.', 'img/marea-especial.jpg', []],
      ['Viche de pescado', 'Mariscos', 750, 'Especialidad de la casa.', 'img/marea-especial.jpg', []],
      ['Camarones al ajillo', 'Mariscos', 1150, 'Especialidad de la casa.', 'img/marea-especial.jpg', []],
      ['Pulpo a la parrilla', 'Mariscos', 1450, 'Especialidad de la casa.', 'img/marea-especial.jpg', []],
      ['Limonada natural', 'Bebidas', 200, 'Natural.', 'img/marea-bebidas.jpg', []],
      ['Jugo de maracuyá', 'Bebidas', 250, 'Natural.', 'img/marea-bebidas.jpg', []],
      ['Jugo de coco', 'Bebidas', 300, 'Natural.', 'img/marea-bebidas.jpg', []],
      ['Gaseosa', 'Bebidas', 150, 'Natural.', 'img/marea-bebidas.jpg', []],
      ['Ceviche + bebida', 'Mariscos', 1000, 'Combo.', 'img/marea-combo.jpg', []],
      ['Pescado frito + bebida', 'Mariscos', 1050, 'Combo.', 'img/marea-combo.jpg', []],
      ['Mariscada para compartir', 'Mariscos', 2699, 'Combo.', 'img/marea-combo.jpg', []]]],
    ['r20', 'Casa Agave Demo', [
      ['Tacos al pastor', 'Tacos', 550, '3 unidades.', 'img/agave-tacos.jpg', []],
      ['Tacos de carne asada', 'Tacos', 650, '3 unidades.', 'img/agave-tacos.jpg', []],
      ['Tacos de pollo al chipotle', 'Tacos', 550, '3 unidades.', 'img/agave-tacos.jpg', []],
      ['Tacos de birria', 'Tacos', 700, '3 unidades.', 'img/agave-tacos.jpg', []],
      ['Tacos de carnitas', 'Tacos', 600, '3 unidades.', 'img/agave-tacos.jpg', []],
      ['Burrito de res', 'Mexicana', 750, 'Hecho al momento.', 'img/agave-burritos.jpg', []],
      ['Burrito de pollo', 'Mexicana', 650, 'Hecho al momento.', 'img/agave-burritos.jpg', []],
      ['Quesadilla de queso', 'Mexicana', 500, 'Hecho al momento.', 'img/agave-burritos.jpg', []],
      ['Quesadilla de carne', 'Mexicana', 650, 'Hecho al momento.', 'img/agave-burritos.jpg', []],
      ['Nachos con guacamole', 'Mexicana', 550, 'Especialidad de la casa.', 'img/agave-especial.jpg', []],
      ['Enchiladas rojas', 'Mexicana', 750, 'Especialidad de la casa.', 'img/agave-especial.jpg', []],
      ['Chilaquiles', 'Mexicana', 650, 'Especialidad de la casa.', 'img/agave-especial.jpg', []],
      ['Fajitas mixtas', 'Mexicana', 950, 'Especialidad de la casa.', 'img/agave-especial.jpg', []],
      ['Elote mexicano', 'Mexicana', 350, 'Especialidad de la casa.', 'img/agave-especial.jpg', []],
      ['Agua de horchata', 'Bebidas', 250, 'Bien fría.', 'img/agave-bebidas.jpg', []],
      ['Agua de jamaica', 'Bebidas', 250, 'Bien fría.', 'img/agave-bebidas.jpg', []],
      ['Limonada', 'Bebidas', 200, 'Bien fría.', 'img/agave-bebidas.jpg', []],
      ['Gaseosa', 'Bebidas', 150, 'Bien fría.', 'img/agave-bebidas.jpg', []],
      ['3 tacos + bebida', 'Tacos', 750, 'Combo.', 'img/agave-combo.jpg', []],
      ['Burrito + nachos + bebida', 'Tacos', 1199, 'Combo.', 'img/agave-combo.jpg', []],
      ['Fiesta Mexicana: 6 tacos + 2 bebidas', 'Tacos', 1599, 'Combo.', 'img/agave-combo.jpg', []]]]
  ];
  locales.forEach(function (l) {
    agregar_('RESTAURANTES', { id: l[0], nombre: l[1], telefono: '', direccion: 'Chone, centro', horario: CERRADOS.indexOf(l[0]) < 0 ? '10:00–22:00' : '17:00–23:00', abierto: CERRADOS.indexOf(l[0]) < 0, premio: 'mitad' });
    l[2].forEach(function (p, i) {
      agregar_('PLATOS', { restauranteId: l[0], nombre: p[0], categoria: p[1], precio: p[2], precioPromo: 0, promoActiva: false,
        descripcion: p[3], foto: p[4], extras: p[5], disponible: true, orden: i + 1, borrado: false });
    });
  });
}

// Usuario + código -> token de 12 horas. Solo se guarda la huella.
function huella_(texto) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, texto)
    .map(function (b) { return ((b + 256) % 256).toString(16).padStart(2, '0'); }).join('');
}
function pimienta_() {
  var p = PropertiesService.getScriptProperties(), v = p.getProperty('PIMIENTA');
  if (!v) { v = secreto_() + secreto_(); p.setProperty('PIMIENTA', v); }
  return v;
}
function crearUsuario_(usuario, rol, idRef, nombre) {
  var codigo = secreto_().slice(0, 8);
  agregar_('USUARIOS', { usuario: usuario, huella: huella_(pimienta_() + usuario + codigo), rol: rol, idRef: idRef, nombre: nombre, activo: true, disponible: false });
  return codigo;
}
// Límite de intentos por clave: 5 fallos en 15 minutos.
function bloqueado_(clave) { return Number(CacheService.getScriptCache().get('f:' + clave) || 0) >= 5; }
function fallar_(clave) {
  var c = CacheService.getScriptCache();
  c.put('f:' + clave, Number(c.get('f:' + clave) || 0) + 1, 900);
}

function entrar_(d) {
  var usuario = String(d.usuario || '').trim().toLowerCase().slice(0, 40);
  if (bloqueado_(usuario)) throw fallo('BLOQUEADO', 'Demasiados intentos. Espera 15 minutos.');
  var u = leerTabla_('USUARIOS').filter(function (x) { return x.usuario === usuario; })[0];
  if (!u || !u.activo || u.huella !== huella_(pimienta_() + usuario + String(d.codigo || '').trim())) {
    fallar_(usuario);
    throw fallo('NO_AUTORIZADO', 'Usuario o código incorrecto');
  }
  var props = PropertiesService.getScriptProperties();
  props.getKeys().forEach(function (k) { if (k.indexOf('S:') === 0 && JSON.parse(props.getProperty(k)).vence < Date.now()) props.deleteProperty(k); });
  var token = secreto_();
  PropertiesService.getScriptProperties().setProperty('S:' + huella_(token), JSON.stringify({ id: u.id, vence: Date.now() + 12 * 3600000 }));
  return { token: token, rol: u.rol, nombre: u.nombre };
}
function cerrarSesiones_(usuarioId) {
  var props = PropertiesService.getScriptProperties();
  props.getKeys().forEach(function (k) { if (k.indexOf('S:') === 0 && JSON.parse(props.getProperty(k)).id === usuarioId) props.deleteProperty(k); });
}
function sesion_(token, rol) {
  var v = PropertiesService.getScriptProperties().getProperty('S:' + huella_(String(token || '')));
  var s = v ? JSON.parse(v) : null;
  var u = s && s.vence > Date.now() ? buscar_('USUARIOS', s.id) : null;
  if (!u || !u.activo || u.rol !== rol) throw fallo('NO_AUTORIZADO', 'Vuelve a iniciar sesión');
  return u;
}

function pedidoSocio_(d, s) {
  var p = pedido_(d.pedidoId);
  if (p.restauranteId !== s.idRef) throw fallo('NO_AUTORIZADO', 'Ese pedido no es de tu local');
  return p;
}
// Código de retiro o entrega: QR exacto o PIN, con límite de intentos por pedido y etapa.
function verificarPrueba_(etapa, p, prueba, qr, pin) {
  var clave = etapa + ':' + p.id;
  if (bloqueado_(clave)) throw fallo('BLOQUEADO', 'Demasiados intentos. Llama al administrador.');
  if (prueba !== qr && prueba !== pin) { fallar_(clave); throw fallo('INVALIDO', 'Código incorrecto'); }
}
function miPlato_(id, s) {
  var p = buscar_('PLATOS', String(id || ''));
  if (!p || p.borrado || p.restauranteId !== s.idRef) throw fallo('NO_AUTORIZADO', 'Ese plato no es de tu local');
  return p;
}
function misPlatos_(s) {
  return leerTabla_('PLATOS').filter(function (p) { return p.restauranteId === s.idRef && !p.borrado; })
    .sort(function (a, b) { return a.orden - b.orden; });
}
function resumenSocio_(d, s) {
  var r = buscar_('RESTAURANTES', s.idRef);
  var suyos = leerTabla_('PEDIDOS').filter(function (p) { return p.restauranteId === s.idRef; });
  var hoy = fechaLocal_(ahora_());
  return {
    local: { nombre: r.nombre, abierto: r.abierto, premio: r.premio },
    ventasHoy: suyos.filter(function (p) { return p.estado === 'entregado' && fechaLocal_(p.actualizado) === hoy; })
      .reduce(function (a, p) { return a + p.subtotal - p.descuento; }, 0),
    pedidos: suyos.filter(function (p) { return ['entregado', 'rechazado', 'cancelado'].indexOf(p.estado) < 0; }).map(function (p) {
      var x = resumenPedido_(p);
      x.cliente = p.cliente;
      if (p.repartidorId) x.repartidor = buscar_('USUARIOS', p.repartidorId).nombre;
      return x;
    }),
    platos: misPlatos_(s).map(function (p) { delete p._fila; delete p.borrado; p.foto = urlFoto_(p.foto); p.extras = p.extras || []; return p; })
  };
}
function precio_(v, opcional) {
  if (opcional && !v) return 0;
  if (typeof v !== 'number' || v % 1 !== 0 || v < 1 || v > 100000) throw fallo('INVALIDO', 'Revisa el precio');
  return v;
}
function guardarPlato_(d, s) {
  var anterior = d.id ? miPlato_(d.id, s) : null;
  var cambios = {
    nombre: LIMPIO(d.nombre).slice(0, 60), categoria: LIMPIO(d.categoria).slice(0, 30), descripcion: LIMPIO(d.descripcion).slice(0, 200),
    precio: precio_(d.precio), precioPromo: precio_(d.precioPromo, true), promoActiva: !!d.promoActiva, disponible: !!d.disponible,
    extras: (Array.isArray(d.extras) ? d.extras : []).slice(0, 8).map(function (e) {
      return { id: LIMPIO(e.id).slice(0, 20) || nuevoId_(), nombre: LIMPIO(e.nombre).slice(0, 40), precio: precio_(e.precio) };
    })
  };
  if (!cambios.nombre || !cambios.categoria) throw fallo('INVALIDO', 'Falta el nombre o la categoría');
  if (d.archivo) cambios.foto = guardarArchivo_('qh-fotos', d.archivo.tipo === 'application/pdf' ? '' : d.archivo.tipo, d.archivo.base64, true);
  if (anterior) actualizar_('PLATOS', anterior.id, cambios);
  else {
    cambios.restauranteId = s.idRef;
    cambios.orden = misPlatos_(s).reduce(function (a, p) { return Math.max(a, p.orden); }, 0) + 1;
    agregar_('PLATOS', cambios);
  }
  auditar_(s.usuario, anterior ? anterior.id : cambios.id, 'plato guardado', cambios.nombre + ' ' + cambios.precio);
  return {};
}
function solicitar_(d) {
  var tel = telefono_(d.telefono);
  var cache = CacheService.getScriptCache(), clave = 'sol:' + tel, n = Number(cache.get(clave) || 0);
  if (n >= 3) throw fallo('BLOQUEADO', 'Ya recibimos tu solicitud. Intenta más tarde.');
  var o = { telefono: tel, estado: 'pendiente', fecha: ahora_(), ruc: LIMPIO(d.ruc).slice(0, 20) };
  ['comercio', 'propietario', 'direccion', 'horario'].forEach(function (k) {
    o[k] = LIMPIO(d[k]).slice(0, 120);
    if (!o[k]) throw fallo('INVALIDO', 'Completa todos los campos obligatorios');
  });
  agregar_('SOLICITUDES', o);
  cache.put(clave, n + 1, 3600);
  return {};
}
function accionesSocio_() {
  return {
    solicitar: { fn: solicitar_ },
    'socio.resumen': { rol: 'socio', lectura: true, fn: resumenSocio_ },
    'socio.guardarPlato': { rol: 'socio', fn: guardarPlato_ },
    'socio.quitarPlato': { rol: 'socio', fn: function (d, s) { actualizar_('PLATOS', miPlato_(d.id, s).id, { borrado: true }); auditar_(s.usuario, d.id, 'plato quitado'); return {}; } },
    'socio.ordenar': { rol: 'socio', fn: function (d, s) {
      (Array.isArray(d.ids) ? d.ids : []).forEach(function (id, i) { actualizar_('PLATOS', miPlato_(id, s).id, { orden: i + 1 }); });
      return {};
    } },
    'socio.abierto': { rol: 'socio', fn: function (d, s) { actualizar_('RESTAURANTES', s.idRef, { abierto: !!d.si }); auditar_(s.usuario, s.idRef, d.si ? 'abrió' : 'cerró'); return {}; } },
    'socio.premio': { rol: 'socio', fn: function (d, s) { actualizar_('RESTAURANTES', s.idRef, { premio: d.modo === 'gratis' ? 'gratis' : 'mitad' }); return {}; } },
    'socio.confirmar': { rol: 'socio', fn: function (d, s) {
      var p = pedidoSocio_(d, s);
      mover_(p, d.hay ? 'por_pagar' : 'rechazado', 'socio', s.usuario, d.hay ? '' : LIMPIO(d.motivo).slice(0, 200) || 'Sin disponibilidad');
      return {};
    } },
    'socio.preparado': { rol: 'socio', fn: function (d, s) { mover_(pedidoSocio_(d, s), 'preparado', 'socio', s.usuario); return {}; } },
    'socio.entregarRetiro': { rol: 'socio', fn: function (d, s) {
      var p = pedidoSocio_(d, s);
      if (!p.retiro || p.estado !== 'preparado') throw fallo('ESTADO', 'Este pedido no está listo para que lo retiren');
      verificarPrueba_('entrega', p, d.prueba, 'QHE:' + p.qrEntrega, p.pinEntrega);
      mover_(p, 'entregado', 'socio', s.usuario);
      return {};
    } },
    'socio.retiro': { rol: 'socio', fn: function (d, s) {
      var p = pedidoSocio_(d, s);
      if (p.estado !== 'preparado' || !p.repartidorId) throw fallo('ESTADO', 'Falta marcarlo preparado o asignar repartidor');
      verificarPrueba_('retiro', p, d.prueba, 'QHR:' + p.qrRetiro, p.pinRetiro);
      mover_(p, 'en_camino', 'socio', s.usuario);
      return {};
    } }
  };
}

return { doPost, sembrar };
}

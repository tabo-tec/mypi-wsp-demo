/* =====================================================================
   SIMULACIÓN · MYPI EN WHATSAPP (opción B: mini web de Myper) · 10/12/2026
   Lee todo de ../mypi.json: productos, módulos, preguntas (las del Try Me), textos de Mypi y comerciales.
   El chat empieza vacío con «Hola, quiero información de Myper» escrito: al tocar enviar, Mypi saluda.
   Se puede escribir cualquier texto: Mypi responde con las «respuestas» de mypi.json (palabras clave) y, si pide un dato
   (nombre, correo), lo toma del chat. «Hablar con comercial» deja elegir a Kelly, a Nicole o a la primera disponible, y
   quien atiende se presenta con su caricatura. ?config=<enlace a un mypi.json> lee la configuración de otro lugar.
   Dos capas en el celular: el chat de WhatsApp y la mini web (4 pasos + «Revisa»). La mini web se crea UNA vez al
   abrirla y después solo cambia su contenido: así no vuelve a subir desde abajo con cada clic (pedido de Omar).
   Las respuestas de «Tu empresa» (las del Try Me) se guardan con el prospecto; el Try Me solo se crea si Myper lo
   aprueba, por eso Mypi no lo ofrece.
   Pruebas: node tools/pruebas.mjs sim · Hora simulada: ?hora=20:00&dia=5 (1 = lunes).
   ===================================================================== */
(function () {
  'use strict';
  var J = null, E = null, tel = document.getElementById('tel'), capaChat = null, capaWeb = null;
  var PERFIL = { celular: '+51 987 654 321' };   // WhatsApp siempre da el celular; el nombre del perfil no es confiable (Bruno), se pregunta
  // ?config= solo acepta un mypi.json del mismo sitio o de *.myper.com.pe por https: así nadie puede armar un enlace
  // que muestre textos o imágenes suyos con la marca de Myper (auditoría Team atómico, 11/12/2026)
  function configPermitida(u) { try { var x = new URL(u, location.href); return x.origin === location.origin || (x.protocol === 'https:' && /(^|\.)myper\.com\.pe$/.test(x.hostname)); } catch (e) { return false; } }
  var CFG = (function () { var q = /[?&]config=([^&]+)/.exec(location.search); if (!q) return null; var u = decodeURIComponent(q[1]); if (configPermitida(u)) return u; console.warn('config no permitida, se usa la de siempre:', u); return null; })();
  var FUENTE = new URL(CFG || '../mypi.json', location.href).href;   // de dónde se lee todo (un enlace)
  var BASE = new URL('.', FUENTE).href;                              // las imágenes van junto al archivo
  var reducir = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var PROSPECTOS = [];   // los prospectos enviados (en el bot real van a la base y al aviso de comercial)

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function url(r) { return "url('" + BASE + String(r).replace(/['"()\\]/g, '') + "')"; }
  function norm(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function nombrePropio(t) { return t.trim().replace(/\s+/g, ' ').split(' ').slice(0, 3).map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }).join(' '); }
  var CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  // formato de WhatsApp: *negrita* y saltos de línea
  function wa(t) { return esc(t).replace(/\*([^*]+)\*/g, '<b>$1</b>').replace(/\n/g, '<br>'); }
  function hora() { var q = /[?&]hora=(\d{1,2}):(\d{2})/.exec(location.search), d = new Date(); return q ? (+q[1]) * 60 + (+q[2]) : d.getHours() * 60 + d.getMinutes(); }
  function hoyDia() { var q = /[?&]dia=(\d)/.exec(location.search), d = new Date().getDay(); return q ? +q[1] : (d === 0 ? 7 : d); }
  function hhmm(x) { var p = String(x).split(':'); return (+p[0]) * 60 + (+p[1]); }
  function reloj() { var m = hora(); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  // ¿comercial atiende ahora? Si no, «mañana» o «el lunes»
  function cuandoAtiende() {
    var H = J.horario, d = hoyDia(), m = hora();
    if (H.dias.indexOf(d) >= 0 && m >= hhmm(H.desde) && m < hhmm(H.hasta)) return null;
    var sig = (m < hhmm(H.desde) && H.dias.indexOf(d) >= 0) ? d : d % 7 + 1;
    while (H.dias.indexOf(sig) < 0) sig = sig % 7 + 1;
    return sig === d ? 'hoy' : (sig === d % 7 + 1 ? 'mañana' : 'el lunes');
  }
  // por turnos: cada prospecto nuevo va al siguiente comercial (con respaldo en memoria si el navegador bloquea el almacenamiento)
  var turnoMem = 0;
  function siguienteComercial() {
    var n = turnoMem; try { n = +localStorage.getItem('mypi_turno') || turnoMem; } catch (e) { /* almacenamiento bloqueado: turno en memoria */ }
    turnoMem = n + 1;
    try { localStorage.setItem('mypi_turno', String(n + 1)); } catch (e) { /* almacenamiento bloqueado: turno en memoria */ }
    return J.comerciales[n % J.comerciales.length];
  }
  function txt(clave, extra) { return llenar(J.mensajes[clave] || '', extra); }
  // {nombre} y {empresa} salen de lo que la persona ya escribió: así cada paso le habla a ella
  function llenar(s, extra) {
    var v = Object.assign({ nombre: (E && E.contacto.nombre.split(' ')[0]) || '', empresa: (E && E.contacto.empresa) || 'tu empresa' }, extra || {});
    return String(s).replace(/\{(\w+)\}/g, function (_, k) { return v[k] != null ? v[k] : ''; });
  }
  function prod(id) { return J.productos.filter(function (p) { return p.id === id; })[0]; }
  function preguntasVisibles() {
    var vale = function (para) { return !para || para.indexOf(E.prod) >= 0; };
    return J.preguntas.filter(function (q) { return vale(q.para); })
      .map(function (q) { return Object.assign({}, q, { ops: q.ops.filter(function (o) { return vale(o.para); }) }); });
  }
  function nuevo() { return { vista: 'chat', paso: 1, prod: null, mods: [], medida: '', resp: {}, consiento: false, err: {}, aviso: '', msgs: [], escribiendo: false, comercial: null, abrioWeb: false, borrador: 'Hola, quiero información de Myper', saludado: false, contacto: { nombre: '', correo: '', empresa: '' }, espera: null, cola: 0 }; }

  /* ---------- el chat ---------- */
  function agregar(m, demora) {
    if (!demora || reducir) { E.msgs.push(m); pintarChat(); return; }
    var conv = E; E.escribiendo = true; pintarChat();
    // si se empezó de nuevo mientras Mypi escribía, el mensaje es de la conversación anterior: se descarta
    setTimeout(function () { if (E !== conv) return; E.escribiendo = false; E.msgs.push(m); pintarChat(); }, demora);
  }
  // varios mensajes seguidos de Mypi, uno tras otro con «escribiendo…»
  function decir(lista) {
    var conv = E, i = 0;
    (function sig() { if (E !== conv || i >= lista.length) return; var m = lista[i++]; agregar(m, reducir ? 0 : (m.demora || 700)); setTimeout(sig, reducir ? 0 : (m.demora || 700) + 250); })();
  }
  function burbuja(m) {
    if (m.de === 'com') return '<div class="b-grupo"><div class="b b-com"><div class="b-autor" style="color:' + (m.com.color || '#1d4ed8') + '">' + esc(m.com.nombre) + ' · Myper</div><div class="b-img b-cari" style="background-image:' + url(m.com.foto) + '"></div>' + wa(m.t) + '<span class="h">' + reloj() + '</span></div></div>';
    if (m.de === 'yo') return '<div class="b yo">' + wa(m.t) + '<span class="h">' + reloj() + ' ✓✓</span></div>';
    var img = m.img ? '<div class="b-img" style="background-image:' + url(m.img) + '"></div>' : '';
    var tarjeta = m.tarjeta ? '<div class="tarj"><div class="tarj-h"><b>' + esc(m.tarjeta.titulo) + '</b><small>' + esc(m.tarjeta.sub) + '</small></div><div class="tarj-c">' + m.tarjeta.filas.map(function (f) { return '<div>' + esc(f) + '</div>'; }).join('') + '</div></div>' : '';
    var btns = m.botones && m.botones.length ? '<div class="b-btns">' + m.botones.map(function (b) { return '<button type="button" data-q="' + esc(b.q) + '"' + (b.usado ? ' disabled' : '') + '>' + esc(b.t) + '</button>'; }).join('') + '</div>' : '';
    return '<div class="b-grupo">' + (tarjeta || '<div class="b">' + img + wa(m.t) + '<span class="h">' + reloj() + '</span></div>') + (tarjeta && m.t ? '<div class="b">' + wa(m.t) + '<span class="h">' + reloj() + '</span></div>' : '') + btns + '</div>';
  }
  function pintarChat() {
    capaChat.innerHTML = '<div class="wa-top"><span class="wa-atras">‹</span><span class="av" style="background-image:' + url(J.marca.avatar) + '"></span><div class="wa-n"><b>' + esc(J.marca.cuenta) + '</b><small>' + (E.escribiendo ? 'escribiendo…' : 'cuenta de empresa') + '</small></div><span class="wa-ics">📹 📞</span></div>'
      + '<div class="chat"><div class="dia">Hoy</div><div class="cifrado">🔒 Los mensajes están cifrados de extremo a extremo.</div>' + E.msgs.map(burbuja).join('')
      + (E.escribiendo ? '<div class="b escribiendo"><i></i><i></i><i></i></div>' : '') + '</div>'
      + '<div class="wa-pie"><span>😊</span><input class="wa-in" data-campo="borrador" placeholder="Mensaje" value="' + esc(E.borrador) + '" aria-label="Mensaje">'
      + (E.borrador.trim() ? '<button type="button" class="wa-mic wa-env" data-q="mandar" aria-label="Enviar">➤</button>' : '<span class="wa-mic">🎤</span>') + '</div>';
    var ch = capaChat.querySelector('.chat'); ch.scrollTop = ch.scrollHeight;
  }

  /* ---------- la mini web ---------- */
  function mypiDice(t) { return '<div class="mypi-dice"><span class="mypi-mini" style="background-image:' + url(J.marca.mypi.ok) + '"></span><p>' + esc(t) + '</p></div>'; }
  function campoErr(k) { return E.err[k] ? '<div class="err">' + esc(E.err[k]) + '</div>' : ''; }
  // Paso 1: a quién le enviamos la información (lo primero que se pregunta, pedido de Omar). Los tres datos son obligatorios.
  function paso1() {
    var C = J.contacto;
    return '<h2>' + esc(C.titulo) + '</h2><p class="lead">Es lo único que escribes.</p>' + mypiDice(llenar(J.mensajes.pasos['1']))
      + C.campos.map(function (f) { return '<div class="campo"><label>' + esc(f.etiqueta) + '</label><input type="' + (f.tipo === 'email' ? 'email' : 'text') + '" data-campo="c-' + esc(f.id) + '" value="' + esc(E.contacto[f.id]) + '" placeholder="' + esc(f.ejemplo || '') + '" autocomplete="' + ({ nombre: 'name', correo: 'email', empresa: 'organization' }[f.id] || 'off') + '">' + campoErr('c-' + f.id) + '</div>'; }).join('');
  }
  // Paso 2: el producto, con su ícono (casco, documentos, personas, código)
  function paso2() {
    return '<h2>¿Qué quieres resolver hoy?</h2><p class="lead">Elige un producto.</p>' + mypiDice(llenar(J.mensajes.pasos['2']))
      + J.productos.map(function (p) { var on = E.prod === p.id;
        var ic = p.icono ? '<span class="pc-ic pc-img" style="background-image:' + url(p.icono) + '"></span>' : '<span class="pc-ic">' + esc(p.sigla) + '</span>';
        return '<button type="button" class="pc' + (on ? ' on' : '') + '" data-q="elegir:' + esc(p.id) + '">' + ic + '<span class="pc-t"><b>' + esc(p.nombre) + '</b><small>' + esc(p.linea) + (p.modulos.length ? ' · ' + p.modulos.length + ' módulos' : '') + '</small></span><span class="pc-ck">' + (on ? '✓' : '') + '</span></button>'; }).join('');
  }
  function paso3() {
    var p = prod(E.prod);
    if (!p.modulos.length) return '<h2>Cuéntanos qué necesitas</h2><p class="lead">' + esc(p.nombre) + '</p>' + mypiDice(llenar(J.mensajes.pasos['3']))
      + '<div class="campo"><textarea data-campo="medida" rows="4" placeholder="Ej.: una app para registrar las inspecciones de nuestras unidades">' + esc(E.medida) + '</textarea>' + campoErr('medida') + '</div>';
    var listos = p.modulos.filter(function (m) { return !m.proximamente; });
    // los módulos que aún no están en la versión actual van en gris con «Próximamente» (no se pueden marcar)
    return '<h2>Elige tus módulos</h2><p class="lead">' + esc(p.nombre) + ' · <span class="cuenta">' + E.mods.length + ' de ' + listos.length + '</span></p>' + mypiDice(llenar(J.mensajes.pasos['3']))
      + '<div class="mods">' + p.modulos.map(function (m) { var on = E.mods.indexOf(m.id) >= 0;
        if (m.proximamente) return '<div class="md md-prox" title="' + esc(m.linea) + '"><span class="md-f" style="background-image:' + url(m.foto) + '"></span><span class="md-t">' + esc(m.nombre) + '</span><span class="md-pr">Próximamente</span></div>';
        return '<button type="button" class="md' + (on ? ' on' : '') + '" data-q="mod:' + esc(p.id) + ':' + esc(m.id) + '" title="' + esc(m.linea) + '"><span class="md-f" style="background-image:' + url(m.foto) + '"></span><span class="md-t">' + esc(m.nombre) + '</span><span class="md-ck">' + (on ? '✓' : '') + '</span></button>'; }).join('') + '</div>';
  }
  function respondida(q) { var v = E.resp[q.id]; return !(v == null || v === '' || (Array.isArray(v) && !v.length)); }
  // Paso 4: «Tu empresa». Todas las preguntas a la vista (sin ir abriendo una por una) y las opciones en una rejilla
  // pareja, todas del mismo ancho y alto (pedido de Omar: las píldoras se veían desordenadas).
  var COLS = { rubro: 4, tamano: 4 };
  function paso4() {
    var Q = preguntasVisibles(), hechas = Q.filter(respondida).length;
    var h = '<h2>' + esc(llenar('Cuéntanos de {empresa}')) + '</h2><p class="lead"><span class="cuenta">' + hechas + ' de ' + Q.length + '</span> respondidas · solo toca tus respuestas</p>' + mypiDice(llenar(J.mensajes.pasos['4']));
    return h + Q.map(function (q, i) {
      var clave = q.id === 'riesgo', ok = respondida(q);   // alto riesgo es lo que más pesa para preparar la demo
      var sub = q.tipo === 'varias' ? (q.max ? 'Elige hasta ' + q.max : 'Puedes marcar varios') : 'Elige una';
      var col = COLS[q.id] || 2;
      return '<div class="pg' + (clave ? ' pg-clave' : '') + (E.err[q.id] ? ' pg-err' : '') + '" data-preg="' + esc(q.id) + '"><div class="pg-h"><span class="pg-n' + (ok ? ' ok' : '') + '">' + (ok ? '✓' : (i + 1)) + '</span><span class="pg-t">' + (clave ? '<span class="clave">Clave</span>' : '') + esc(q.titulo) + '<small>' + sub + '</small></span></div>'
        + '<div class="og og-' + col + '">' + q.ops.map(function (o) { return opcion(q, o, col === 4); }).join('') + '</div>' + campoErr(q.id) + '</div>';
    }).join('');
  }
  function opcion(q, o, vertical) {
    var v = E.resp[q.id], on = q.tipo === 'una' ? v === o.v : (v || []).indexOf(o.v) >= 0;
    return '<button type="button" class="ob' + (vertical ? ' ob-v' : '') + (on ? ' on' : '') + '" data-q="op:' + esc(q.id) + ':' + esc(o.v) + '">' + (o.ic ? '<span class="ob-i">' + esc(o.ic) + '</span>' : '') + '<span class="ob-t">' + esc(o.t) + '</span>' + (vertical ? '' : '<span class="ob-ck">' + (on ? '✓' : '') + '</span>') + '</button>';
  }

  function resumen() {
    var p = prod(E.prod), filas = [];
    var ms = E.mods.map(function (m) { return p.modulos.filter(function (x) { return x.id === m; })[0].nombre; });
    filas.push(['📦', p.nombre + (ms.length ? ': ' + ms.join(', ') : (E.medida ? ': ' + E.medida : ''))]);
    preguntasVisibles().forEach(function (q) { var v = E.resp[q.id]; if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
      var t = (Array.isArray(v) ? v : [v]).map(function (x) { return (q.ops.filter(function (o) { return o.v === x; })[0] || {}).t; }).filter(Boolean).join(', ');
      if (t) filas.push([{ rubro: '🏭', tamano: '👷', riesgo: '⚠️', rol: '🎯' }[q.id] || '😓', t]); });
    if (E.contacto.nombre) filas.unshift(['👤', E.contacto.nombre + (E.contacto.empresa ? ' · ' + E.contacto.empresa : '') + ' · ' + E.contacto.correo]);
    return filas;
  }
  function revisa() {
    return '<h2>Revisa tu solicitud</h2><p class="lead">Si todo está bien, envíalo.</p>' + mypiDice(llenar(J.mensajes.pasos.revisa))
      + '<div class="rev">' + resumen().map(function (f) { return '<div><span>' + f[0] + '</span>' + esc(f[1]) + '</div>'; }).join('') + '</div>'
      + '<div class="campo campo-ley"><label class="ley"><input type="checkbox" data-campo="consiento"' + (E.consiento ? ' checked' : '') + '><span>' + esc(J.consentimiento) + '</span></label>' + campoErr('consiento') + '</div>';
  }
  function abrirWeb() {
    capaWeb.innerHTML = '<div class="web' + (reducir ? '' : ' abre') + '"><div class="web-url"><button type="button" data-q="cerrar" aria-label="Cerrar">✕</button><span>🔒 ' + esc(J.marca.web) + '</span><span>⋮</span></div>'
      + '<div class="web-scroll"><div class="web-h"><span class="logo" style="background-image:' + url(J.marca.logo) + '"></span><span class="paso-n"></span></div><div class="prog"><i></i><i></i><i></i><i></i></div><div class="aviso-z"></div><div class="web-c"></div></div><div class="web-pie"></div></div>';
  }
  // Solo cambia el contenido: la mini web no se vuelve a crear (no vuelve a subir) y no pierde el desplazamiento.
  function pintarWeb(cambioDePaso) {
    if (E.vista !== 'web') { capaWeb.innerHTML = ''; return; }
    if (!capaWeb.querySelector('.web')) { abrirWeb(); cambioDePaso = true; }
    var w = capaWeb.querySelector('.web'), n = E.paso === 'revisa' ? 4 : +E.paso;
    var pn = w.querySelector('.paso-n'); pn.setAttribute('data-paso', E.paso); pn.textContent = E.paso === 'revisa' ? 'Revisión' : 'Paso ' + E.paso + ' de 4';
    [].forEach.call(w.querySelectorAll('.prog i'), function (i, k) { i.className = k < n ? 'on' : ''; });
    w.querySelector('.aviso-z').innerHTML = E.aviso ? '<div class="aviso">' + esc(E.aviso) + '</div>' : '';
    var c = w.querySelector('.web-c');
    c.innerHTML = E.paso === 1 ? paso1() : E.paso === 2 ? paso2() : E.paso === 3 ? paso3() : E.paso === 4 ? paso4() : revisa();
    if (cambioDePaso && !reducir) { c.classList.remove('entra'); void c.offsetWidth; c.classList.add('entra'); w.querySelector('.web-scroll').scrollTop = 0; }
    w.querySelector('.web-pie').innerHTML = E.paso === 'revisa' ? '<button type="button" class="w-atras" data-q="atras">← Atrás</button><button type="button" class="w-sig" data-q="enviar">Enviar ✓</button>'
      : (E.paso > 1 ? '<button type="button" class="w-atras" data-q="atras">← Atrás</button>' : '<span></span>') + '<button type="button" class="w-sig" data-q="sig">Siguiente →</button>';
  }

  /* ---------- validación de cada paso ---------- */
  function validar() {
    E.err = {}; E.aviso = '';
    if (E.paso === 1) J.contacto.campos.forEach(function (f) { var v = (E.contacto[f.id] || '').trim();
      if (f.obligatorio && !v) E.err['c-' + f.id] = 'Escribe ' + f.etiqueta.toLowerCase() + '.';
      else if (f.tipo === 'email' && v && !CORREO.test(v)) E.err['c-' + f.id] = 'Ese correo no parece válido: nombre@empresa.com'; });
    if (E.paso === 2 && !E.prod) E.aviso = 'Elige un producto para seguir.';
    if (E.paso === 3) { if (prod(E.prod).modulos.length) { if (!E.mods.length) E.aviso = 'Marca al menos un módulo.'; } else if (!E.medida.trim()) E.err.medida = 'Cuéntanos en una línea qué necesitas.'; }
    if (E.paso === 4) preguntasVisibles().forEach(function (q) { if (!respondida(q)) E.err[q.id] = 'Elige una opción.'; });
    if (E.paso === 'revisa' && !E.consiento) E.err.consiento = 'Para escribirte necesitamos tu autorización.';
    return !E.aviso && !Object.keys(E.err).length;
  }
  // el prospecto enviado: lo que recibe comercial; las respuestas del Try Me quedan guardadas, sin crear la prueba
  function guardarProspecto() {
    var r = {}; preguntasVisibles().forEach(function (q) { if (E.resp[q.id] != null) r[q.id] = E.resp[q.id]; });
    var pr = { fecha: new Date().toISOString(), nombre: E.contacto.nombre, correo: E.contacto.correo, empresa: E.contacto.empresa, celular: PERFIL.celular, producto: E.prod, modulos: E.mods.slice(), medida: E.medida, respuestas: r, comercial: E.comercial.nombre, tryme: 'pendiente' };
    PROSPECTOS.unshift(pr);
    // los datos personales (nombre, correo, celular) quedan solo en memoria: no se guardan en el navegador
  }

  /* ---------- acciones ---------- */
  function accion(a) {
    var p = a.split(':');
    if (a === 'tema') { var t = document.documentElement.getAttribute('data-tema') === 'oscuro' ? 'claro' : 'oscuro'; document.documentElement.setAttribute('data-tema', t); try { localStorage.setItem('mypi_tema', t); } catch (e) { /* almacenamiento bloqueado: el tema no se recuerda */ } return; }
    if (a === 'reiniciar') { iniciar(); return; }
    if (a === 'mandar') { mandar(); return; }
    if (p[0] === 'banco') { var r0 = J.respuestas[+p[1]]; if (E.vista !== 'chat') { E.vista = 'chat'; pintarWeb(); } E.borrador = r0.ejemplo; pintarChat(); var inp = capaChat.querySelector('.wa-in'); inp.focus(); return; }
    if (a === 'armar') { if (!E.abrioWeb) { E.msgs.push({ de: 'yo', t: J.mensajes.botones.armar }); pintarChat(); } E.abrioWeb = true; E.vista = 'web'; pintarWeb(true); return; }   // el botón con enlace se puede volver a tocar
    if (a === 'comercial') { marcarUsado('comercial'); E.msgs.push({ de: 'yo', t: J.mensajes.botones.comercial }); pintarChat(); elegirComercial(); return; }
    if (p[0] === 'com') { marcarUsado('com:'); var c = p[1] === 'turno' ? siguienteComercial() : J.comerciales.filter(function (x) { return x.id === p[1]; })[0];
      E.comercial = c; E.msgs.push({ de: 'yo', t: p[1] === 'turno' ? 'La primera disponible' : c.nombre }); pintarChat(); pedirDatos(); return; }
    if (a === 'cerrar') { E.vista = 'chat'; pintarWeb(); return; }
    if (p[0] === 'elegir') { if (E.prod !== p[1]) { E.prod = p[1]; E.mods = []; E.medida = ''; E.resp = {}; } E.aviso = ''; pintarWeb(); return; }
   // un producto a la vez
    if (p[0] === 'mod') { var j = E.mods.indexOf(p[2]); if (j >= 0) E.mods.splice(j, 1); else E.mods.push(p[2]); E.aviso = ''; pintarWeb(); return; }
    if (p[0] === 'op') {
      var q = J.preguntas.filter(function (x) { return x.id === p[1]; })[0], v = p[2];
      if (q.tipo === 'una') E.resp[q.id] = v;
      else { var R = (E.resp[q.id] || []).slice(), k = R.indexOf(v);
        if (k >= 0) R.splice(k, 1); else if (q.exclusiva === v) R = [v]; else { R = R.filter(function (x) { return x !== q.exclusiva; }); if (!q.max || R.length < q.max) R.push(v); }
        E.resp[q.id] = R; }
      delete E.err[q.id]; pintarWeb(); return;
    }
    if (a === 'sig') { var ok = validar(); if (ok) { E.paso = E.paso === 4 ? 'revisa' : E.paso + 1;} pintarWeb(ok); if (!ok) { var x = capaWeb.querySelector('.err, .aviso'); if (x && x.scrollIntoView) x.scrollIntoView({ block: 'center', behavior: reducir ? 'auto' : 'smooth' }); } return; }
    if (a === 'atras') { E.err = {}; E.aviso = ''; E.paso = E.paso === 'revisa' ? 4 : Math.max(1, E.paso - 1); pintarWeb(true); return; }
    // sin paso de «confirmar» en el chat: «Enviar» ya es la confirmación
    if (a === 'enviar') { if (!validar()) { pintarWeb(); return; } marcarUsado('armar'); E.vista = 'chat'; pintarWeb(); pintarChat(); derivar(); return; }
  }
  function marcarUsado(q) { E.msgs.forEach(function (m) { (m.botones || []).forEach(function (b) { if (b.q === q || (q.slice(-1) === ':' && b.q.indexOf(q) === 0)) b.usado = true; }); }); }
  function elegirComercial() {
    decir([{ de: 'bot', t: J.mensajes.elegirComercial, botones: J.comerciales.map(function (c) { return { q: 'com:' + c.id, t: '👩 ' + c.nombre }; }).concat([{ q: 'com:turno', t: '⚡ La primera disponible' }]) }]);
  }
  // pide en el chat lo que falta (nombre y correo) y luego presenta a la comercial
  function pedirDatos() {
    if (!E.contacto.nombre) { E.espera = 'nombre'; decir([{ de: 'bot', t: J.mensajes.pideNombre }]); return; }
    if (!E.contacto.correo) { E.espera = 'correo'; decir([{ de: 'bot', t: txt('pideCorreo') }]); return; }
    if (!E.contacto.empresa) { E.espera = 'empresa'; decir([{ de: 'bot', t: txt('pideEmpresa') }]); return; }
    E.espera = null; guardarProspecto(); presentar();
  }
  function presentar() {
    var cuando = cuandoAtiende();
    decir([{ de: 'com', com: E.comercial, t: txt(cuando ? 'presentaComercialFuera' : 'presentaComercial', { comercial: E.comercial.nombre, cuando: cuando }), demora: 1100 }]);
  }
  // texto libre: primero lo que Mypi está esperando, luego las palabras clave de mypi.json
  function responder(t) {
    if (E.espera === 'nombre') { if (t.replace(/[^a-zA-ZÀ-ÿ]/g, '').length < 2) { decir([{ de: 'bot', t: J.mensajes.pideNombre }]); return; } E.contacto.nombre = nombrePropio(t); pedirDatos(); return; }
    if (E.espera === 'correo') { var c = (t.match(/[^\s@]+@[^\s@]+\.[^\s@]{2,}/) || [])[0]; if (!c) { decir([{ de: 'bot', t: J.mensajes.correoMal }]); return; } E.contacto.correo = c.toLowerCase(); pedirDatos(); return; }
    if (E.espera === 'empresa') { if (t.trim().length < 2) { decir([{ de: 'bot', t: txt('pideEmpresa') }]); return; } E.contacto.empresa = t.trim(); pedirDatos(); return; }
    var r = buscarRespuesta(t);
    if (r && r.accion === 'comercial') { elegirComercial(); return; }
    var bot = { armar: { q: 'armar', t: '🔗 ' + J.mensajes.botones.armar }, comercial: { q: 'comercial', t: '💬 ' + J.mensajes.botones.comercial } };
    var lista = r ? r.botones : ['armar', 'comercial'];
    decir([{ de: 'bot', t: r ? r.texto : J.mensajes.noEntiendo, botones: lista.map(function (k) { return bot[k]; }) }]);
  }
  // Banco de preguntas (mypi.json → respuestas): gana la que más palabras clave coincide (las largas pesan más).
  // Las claves cortas (ats, epp, emo…) se buscan como palabra entera, para que «datos» no cuente como «ats».
  function buscarRespuesta(t) {
    var n = ' ' + norm(t).replace(/[^a-z0-9@.ñ ]/g, ' ').replace(/\s+/g, ' ') + ' ', mejor = null, top = 0;
    (J.respuestas || []).forEach(function (x) { var pts = 0;
      x.claves.forEach(function (k) { var c = norm(k); if (c.length <= 4 ? n.indexOf(' ' + c + ' ') >= 0 : n.indexOf(c) >= 0) pts += c.length; });
      if (pts > top) { top = pts; mejor = x; } });
    return mejor;
  }
  // Al enviar: la tarjeta con lo que eligió y, enseguida, la comercial se presenta (un solo mensaje de ella, sin repetirse).
  function derivar() {
    if (!E.comercial) E.comercial = siguienteComercial();
    guardarProspecto();
    var filas = resumen().map(function (f) { return f[0] + ' ' + f[1]; });
    decir([{ de: 'bot', tarjeta: { titulo: 'Tu solicitud', sub: txt('resumen').replace(/\*/g, ''), filas: filas }, demora: 600 }]);
    setTimeout(function () { presentar(); }, reducir ? 0 : 900);
  }

  document.addEventListener('click', function (ev) { var b = ev.target.closest('[data-q]'); if (!b || b.disabled || !J) return; accion(b.getAttribute('data-q')); });
  document.addEventListener('input', function (ev) { var el = ev.target.closest('[data-campo="medida"]'); if (el && E) { E.medida = el.value; }
    var ci = ev.target.closest('[data-campo^="c-"]'); if (ci && E) { E.contacto[ci.getAttribute('data-campo').slice(2)] = ci.value; }
    var bo = ev.target.closest('[data-campo="borrador"]'); if (bo && E) { var antes = !!E.borrador.trim(); E.borrador = bo.value; if (antes !== !!E.borrador.trim()) { pintarChat(); var n = capaChat.querySelector('.wa-in'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); } } });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.closest('[data-campo="borrador"]')) { ev.preventDefault(); mandar(); } });
  document.addEventListener('change', function (ev) { var el = ev.target.closest('[data-campo="consiento"]'); if (el && E) { E.consiento = el.checked; if (E.err.consiento) { delete E.err.consiento; pintarWeb(); } } });

  // el banco de preguntas de mypi.json, agrupado por tema, al lado del celular
  function pintarBanco() {
    var el = document.getElementById('banco'); if (!el) return; var g = {};
    (J.respuestas || []).forEach(function (r, i) { if (!r.ejemplo) return; (g[r.categoria || 'General'] = g[r.categoria || 'General'] || []).push('<button type="button" data-q="banco:' + i + '">' + esc(r.ejemplo) + '</button>'); });
    el.innerHTML = Object.keys(g).map(function (k) { return '<div class="banco-cat"><small>' + esc(k) + '</small><div>' + g[k].join('') + '</div></div>'; }).join('');
  }
  function iniciar() {
    E = nuevo(); pintarBanco();
    tel.innerHTML = '<div class="capa-chat"></div><div class="capa-web"></div>';
    capaChat = tel.querySelector('.capa-chat'); capaWeb = tel.querySelector('.capa-web');
    pintarChat(); pintarWeb();   // el chat empieza vacío: el prospecto escribe y toca enviar
  }
  // el prospecto envía su mensaje; la primera vez Mypi responde con el saludo
  function mandar() {
    var t = E.borrador.trim(); if (!t) return;
    E.msgs.push({ de: 'yo', t: t }); E.borrador = '';
    if (E.saludado) { pintarChat(); responder(t); return; }
    E.saludado = true; var conv = E;
    // la API de WhatsApp lleva UN botón con enlace por mensaje: el saludo trae «Ver soluciones» y un segundo mensaje, «Hablar con comercial»
    agregar({ de: 'bot', img: J.marca.mypi.ok, t: txt('saludo'), botones: [{ q: 'armar', t: '🔗 ' + J.mensajes.botones.armar }] }, 900);
    setTimeout(function () { if (E === conv) agregar({ de: 'bot', t: J.mensajes.otraVia, botones: [{ q: 'comercial', t: '💬 ' + J.mensajes.botones.comercial }] }, 600); }, reducir ? 0 : 1000);
    // si el primer mensaje ya trae una pregunta del banco («¿cuánto cuesta?»), Mypi también la responde
    var r = buscarRespuesta(t);
    if (r && r.categoria !== 'Conversación' && !/quiero informaci/i.test(t)) setTimeout(function () { if (E === conv) responder(t); }, reducir ? 0 : 2200);
  }
  // data-vista del celular sigue a la capa visible (lo usan las pruebas)
  new MutationObserver(function () { if (E) tel.setAttribute('data-vista', E.vista); }).observe(tel, { childList: true, subtree: true });
  window.MypiSim = { estado: function () { return E; }, reiniciar: function () { if (J) iniciar(); }, prospectos: function () { return PROSPECTOS.slice(); }, fuente: FUENTE };
  var f = document.getElementById('fuente'); if (f) { f.textContent = FUENTE; f.href = FUENTE; }
  fetch(FUENTE, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) { J = j; iniciar(); })
    .catch(function () { tel.innerHTML = '<div class="falla">No se pudo leer mypi.json. Abre la simulación desde un servidor (no con doble clic).</div>'; });
})();

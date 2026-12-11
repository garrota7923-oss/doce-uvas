// Pantalla principal (tele u ordenador): sala, tablero reloj, turnos y minijuegos.
const W = 1280, H = 720;
const lienzo = document.getElementById('lienzo');
const g = lienzo.getContext('2d');
lienzo.width = W; lienzo.height = H;
function ajustar() {
  const r = Math.min(innerWidth / W, innerHeight / H);
  for (const c of [lienzo, document.getElementById('lienzo3d')]) {
    if (!c) continue;
    c.style.width = W * r + 'px';
    c.style.height = H * r + 'px';
  }
}
addEventListener('resize', ajustar);
ajustar();

const COLORES = [PALETA.rojo, PALETA.dorado, PALETA.verdeUva, PALETA.lila];
const ARTE_UVA = ['uva-roja', 'uva-dorada', 'uva-verde', 'uva-lila']; // personaje de cada color
const arteDe = (j) => ARTE_UVA[COLORES.indexOf(j.color)] || ARTE_UVA[0];
const NOMBRES_BOT = ['Cotillón', 'Lentejuela', 'Serpentina', 'Matasuegras'];
window.arteDe = arteDe;
window.PALETA = PALETA;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const azar = (a, b) => a + Math.random() * (b - a);
const azarEntero = (a, b) => Math.floor(azar(a, b + 1));

// ---------------- Estado ----------------
const J = {
  codigo: nuevoCodigo(),
  jugadores: [], // {pid, conn, nombre, color, uvas, pos, bot, conectado}
  fase: 'sala',
  ronda: 0,
  totalRondas: 12,
  actual: null, // jugador con el turno
  dadoMostrado: null,
  cartel: null, // {titulo, texto, hasta}
  mj: null, // minijuego en curso
  particulas: [],
  esperas: new Map(), // jugador -> resolver de acción pendiente
};
const params = new URLSearchParams(location.search);
if (params.get('rondas')) J.totalRondas = Math.max(2, Math.min(12, +params.get('rondas')));

// ---------------- Tablero ----------------
// 24 casillas alrededor de un reloj. La 0 está en las doce en punto.
const CASILLAS = (() => {
  const patron = ['uva', 'petardo', 'uva', 'cotillon', 'racimo'];
  const t = [];
  for (let i = 0; i < 24; i++) {
    if (i === 0) t.push('doce');
    else if (i % 6 === 0) t.push('campana');
    else t.push(patron[(i - 1) % patron.length]);
  }
  return t;
})();
window.CASILLAS = CASILLAS;
const CENTRO = { x: W / 2, y: H / 2 + 10 };
const RADIO = 285;
function posCasilla(i) {
  const a = -Math.PI / 2 + (i / 24) * Math.PI * 2;
  return { x: CENTRO.x + Math.cos(a) * RADIO, y: CENTRO.y + Math.sin(a) * RADIO, a };
}
const ESTILO_CASILLA = {
  doce: { color: PALETA.dorado, icono: '12' },
  uva: { color: PALETA.morado, icono: '+1' },
  racimo: { color: PALETA.nocheClara, icono: '+3' },
  petardo: { color: PALETA.rojo, icono: '-2' },
  cotillon: { color: PALETA.turquesa, icono: '?' },
  campana: { color: PALETA.doradoOscuro, icono: '♪' },
};

// ---------------- Mandos ----------------
function pantalla(j, spec) {
  j.pantalla = spec;
  enviarA(j, { t: 'pantalla', ...spec });
}
function enviarA(j, msg) {
  if (!j.bot && j.conectado) red.enviar(j.conn, msg);
}
function infoA(j) {
  enviarA(j, { t: 'info', nombre: j.nombre, color: j.color, uvas: j.uvas, arte: arteDe(j) });
}
function todosEsperan(texto) {
  J.jugadores.forEach((j) => pantalla(j, { tipo: 'espera', texto }));
}
function esperarAccion(j, accion, botMs = 900) {
  return new Promise((resolver) => {
    J.esperas.set(j, { accion, resolver });
    if (j.bot) setTimeout(() => { if (J.esperas.get(j)?.resolver === resolver) { J.esperas.delete(j); resolver(); } }, botMs);
  });
}

function alMensaje(conn, msg) {
  if (msg.t === 'hola') return unirse(conn, msg);
  const j = J.jugadores.find((x) => x.conn === conn);
  if (!j) return;
  if (msg.t === 'accion') {
    const e = J.esperas.get(j);
    if (e && e.accion === msg.a) { J.esperas.delete(j); e.resolver(); return; }
    if (msg.a === 'empezar' && J.fase === 'sala') return empezar();
  }
  if (J.mj && J.mj.entrada) J.mj.entrada(j, msg);
}

function unirse(conn, msg) {
  let j = J.jugadores.find((x) => x.pid === msg.pid && !x.bot);
  if (j) {
    j.conn = conn; j.conectado = true;
  } else if (J.fase === 'sala' && J.jugadores.length < 4) {
    const libres = COLORES.filter((c) => !J.jugadores.some((x) => x.color === c));
    j = {
      pid: msg.pid, conn, conectado: true, bot: false,
      nombre: (msg.nombre || 'Jugador').slice(0, 12), color: libres[0], uvas: 0, pos: 0,
    };
    J.jugadores.push(j);
    Sonido.bien();
  } else {
    red.enviar(conn, { t: 'pantalla', tipo: 'espera', texto: J.fase === 'sala' ? 'La sala está llena (4 jugadores).' : 'La partida ya ha empezado.' });
    return;
  }
  infoA(j);
  if (J.fase === 'sala') pantalla(j, salaMando(j));
  else if (j.pantalla) pantalla(j, j.pantalla);
  pintarSala();
}

function alSalir(conn) {
  const j = J.jugadores.find((x) => x.conn === conn);
  if (!j) return;
  if (J.fase === 'sala') J.jugadores.splice(J.jugadores.indexOf(j), 1);
  else j.conectado = false;
  pintarSala();
}

function salaMando(j) {
  const primero = J.jugadores.filter((x) => !x.bot)[0] === j;
  return primero
    ? { tipo: 'boton', texto: J.jugadores.length >= 2 ? '¡Empezar partida!' : 'Esperando a más jugadores…', accion: 'empezar' }
    : { tipo: 'espera', texto: '¡Dentro! Esperando a que empiece la partida.' };
}

// ---------------- Sala (HTML) ----------------
const red = new RedAnfitrion(J.codigo, {
  alMensaje, alSalir,
  alListo: () => { document.getElementById('estado-red').textContent = 'Sala lista. ¡Conectad los móviles!'; },
  alError: (e) => { document.getElementById('estado-red').textContent = 'Error de conexión: ' + (e.type || e.message) + '. Recarga la página.'; },
});

function urlMando() {
  const base = location.href.split('?')[0].replace(/index\.html$/, '').replace(/[^/]*$/, '');
  return base + 'mando.html?sala=' + J.codigo + (esLocal() ? '&local=1' : '');
}

function pintarSala() {
  if (J.fase !== 'sala') return;
  document.getElementById('codigo').textContent = J.codigo;
  const lista = document.getElementById('lista');
  lista.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    const j = J.jugadores[i];
    const li = document.createElement('li');
    li.className = j ? 'ocupado' : '';
    li.style.borderColor = j ? j.color : '';
    li.textContent = j ? (j.bot ? '🤖 ' : '📱 ') + j.nombre : 'Hueco libre';
    lista.appendChild(li);
  }
  document.getElementById('btn-empezar').disabled = J.jugadores.length < 2;
  document.getElementById('btn-bot').disabled = J.jugadores.length >= 4;
  J.jugadores.forEach((j) => { if (!j.bot) pantalla(j, salaMando(j)); });
}

function montarSala() {
  const url = urlMando();
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  document.getElementById('qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  document.getElementById('enlace').textContent = url;
  document.getElementById('enlace').href = url;
  document.getElementById('btn-bot').onclick = () => {
    if (J.jugadores.length >= 4) return;
    const libres = COLORES.filter((c) => !J.jugadores.some((x) => x.color === c));
    const n = NOMBRES_BOT.find((x) => !J.jugadores.some((y) => y.nombre === x));
    J.jugadores.push({ pid: 'bot' + Math.random(), bot: true, conectado: true, nombre: n, color: libres[0], uvas: 0, pos: 0 });
    pintarSala();
  };
  document.getElementById('btn-empezar').onclick = empezar;
  const sel = document.getElementById('sel-rondas');
  if (![...sel.options].some((o) => o.value === String(J.totalRondas))) sel.add(new Option(String(J.totalRondas), String(J.totalRondas)));
  sel.value = String(J.totalRondas);
  document.getElementById('sel-rondas').onchange = (e) => { J.totalRondas = +e.target.value; };
  addEventListener('keydown', (e) => { if (e.key === 'Enter' && J.fase === 'sala') empezar(); });
  pintarSala();
}

// ---------------- Partida ----------------
function empezar() {
  if (J.fase !== 'sala' || J.jugadores.length < 2) return;
  Sonido.activar();
  J.fase = 'partida';
  document.getElementById('sala').classList.add('oculto');
  partida();
}

async function cartel(titulo, texto, ms = 2200) {
  J.cartel = { titulo, texto };
  await espera(ms);
  J.cartel = null;
}

function darUvas(j, n) {
  j.uvas = Math.max(0, j.uvas + n);
  infoA(j);
  confeti(posJugadorEnPantalla(j), n > 0 ? 18 : 0);
}

async function partida() {
  const solo = params.get('minijuego'); // modo prueba: ?minijuego=final
  if (solo) {
    const def = [...MINIJUEGOS, FINAL].find((m) => m.id === solo);
    if (def) { J.ronda = 1; await jugarMinijuego(def); return podio(); }
  }
  await cartel('¡Doce Uvas!', `${J.totalRondas} campanadas. Gana quien tenga más uvas al final.`, 3000);
  for (J.ronda = 1; J.ronda <= J.totalRondas; J.ronda++) {
    Sonido.campana();
    const ultima = J.ronda === J.totalRondas;
    await cartel(`Campanada ${J.ronda}`, ultima ? '¡La última! Después llega el momento de las uvas.' : 'Tirad el dado por turnos.', 2000);
    for (const j of J.jugadores) await turno(j);
    J.actual = null;
    if (ultima) await jugarMinijuego(FINAL);
    else await jugarMinijuego(siguienteMinijuego());
  }
  await podio();
}

async function turno(j) {
  J.actual = j;
  let otraVez = true;
  while (otraVez) {
    otraVez = false;
    J.jugadores.forEach((x) => { if (x !== j) pantalla(x, { tipo: 'espera', texto: `Turno de ${j.nombre}` }); });
    pantalla(j, { tipo: 'boton', texto: '🎲 Tirar el dado', accion: 'dado' });
    await esperarAccion(j, 'dado', 1000);
    pantalla(j, { tipo: 'espera', texto: '¡Rodando!' });
    let valor = 1;
    for (let i = 0; i < 12; i++) { valor = azarEntero(1, 6); J.dadoMostrado = valor; Sonido.dado(); await espera(70); }
    await espera(500);
    J.dadoMostrado = null;
    for (let i = 0; i < valor; i++) {
      j.pos = (j.pos + 1) % 24;
      Sonido.paso();
      await espera(260);
      if (j.pos === 0) { Sonido.fanfarria(); darUvas(j, 2); await cartel('¡Pasas por las doce!', `${j.nombre} gana 2 uvas.`, 1400); }
    }
    otraVez = await casilla(j);
  }
}

async function casilla(j) {
  const tipo = CASILLAS[j.pos];
  if (tipo === 'uva') { Sonido.bien(); darUvas(j, 1); await cartel('Uva', `${j.nombre} gana 1 uva.`, 1300); }
  else if (tipo === 'racimo') { Sonido.fanfarria(); darUvas(j, 3); await cartel('¡Racimo!', `${j.nombre} gana 3 uvas.`, 1500); }
  else if (tipo === 'petardo') { Sonido.boom(); darUvas(j, -2); await cartel('¡Petardo!', `${j.nombre} pierde 2 uvas.`, 1500); }
  else if (tipo === 'campana') { Sonido.campana(); await cartel('¡Campanazo!', `${j.nombre} vuelve a tirar.`, 1600); return true; }
  else if (tipo === 'cotillon') await cotillon(j);
  return false;
}

async function cotillon(j) {
  const otros = J.jugadores.filter((x) => x !== j);
  const mas = [...otros].sort((a, b) => b.uvas - a.uvas)[0];
  const eventos = [
    async () => { Sonido.fanfarria(); darUvas(j, 3); await cartel('Cotillón: confeti dorado', `${j.nombre} gana 3 uvas.`); },
    async () => { Sonido.mal(); otros.forEach((x) => darUvas(x, -1)); await cartel('Cotillón: matasuegras', 'Todos los demás pierden 1 uva.'); },
    async () => {
      const n = Math.min(2, mas.uvas);
      darUvas(mas, -n); darUvas(j, n); Sonido.bien();
      await cartel('Cotillón: lentejas de la abuela', `${j.nombre} le quita ${n} uvas a ${mas.nombre}.`);
    },
    async () => { Sonido.mal(); darUvas(j, -2); await cartel('Cotillón: despiste', `${j.nombre} pierde 2 uvas.`); },
    async () => {
      await cartel('Cotillón: serpentina', `${j.nombre} avanza 3 casillas.`, 1500);
      for (let i = 0; i < 3; i++) { j.pos = (j.pos + 1) % 24; Sonido.paso(); await espera(260); if (j.pos === 0) { darUvas(j, 2); } }
      const t = CASILLAS[j.pos];
      if (t !== 'cotillon' && t !== 'campana') await casilla(j);
    },
  ];
  await eventos[azarEntero(0, eventos.length - 1)]();
}

let bolsaMinijuegos = [];
function siguienteMinijuego() {
  if (!bolsaMinijuegos.length) bolsaMinijuegos = [...MINIJUEGOS].sort(() => Math.random() - 0.5);
  return bolsaMinijuegos.pop();
}

async function jugarMinijuego(def) {
  todosEsperan(`Minijuego: ${def.nombre}\n${def.mandoAyuda}`);
  J.cartel = { titulo: def.nombre, texto: def.instrucciones, grande: true };
  await espera(5000);
  J.cartel = null;
  for (const n of ['3', '2', '1']) { J.cartel = { titulo: n }; Sonido.tic(); await espera(700); }
  J.cartel = null;
  const mj = def.crear(J);
  J.mj = mj;
  J.jugadores.forEach((j) => pantalla(j, mj.mando(j)));
  await new Promise((r) => { mj.alTerminar = r; });
  await espera(1200);
  J.mj = null;
  const puntos = mj.resultado(); // un número por jugador, mayor es mejor
  if (def.final) {
    J.jugadores.forEach((j, i) => darUvas(j, puntos[i]));
    await mostrarResultado(def.nombre, J.jugadores.map((j, i) => `${j.nombre}: ${puntos[i]} de 12 uvas comidas`));
    return;
  }
  const PREMIOS = [3, 2, 1, 0];
  const ordenados = [...new Set(puntos)].sort((a, b) => b - a);
  const lineas = [];
  J.jugadores.forEach((j, i) => {
    const puesto = ordenados.indexOf(puntos[i]);
    const premio = puntos[i] > 0 || puesto === 0 ? PREMIOS[puesto] || 0 : 0;
    if (premio) darUvas(j, premio);
    lineas.push({ puesto, texto: `${puesto + 1}º ${j.nombre} · ${def.formato(puntos[i])} · +${premio} uvas` });
  });
  Sonido.fanfarria();
  await mostrarResultado(def.nombre, lineas.sort((a, b) => a.puesto - b.puesto).map((l) => l.texto));
}

async function mostrarResultado(titulo, lineas) {
  J.cartel = { titulo: `Resultado: ${titulo}`, lineas, grande: true };
  await espera(4500);
  J.cartel = null;
}

async function podio() {
  J.fase = 'fin';
  const orden = [...J.jugadores].sort((a, b) => b.uvas - a.uvas);
  Sonido.campana(); Sonido.fanfarria();
  for (let i = 0; i < 6; i++) setTimeout(() => confeti({ x: azar(200, 1080), y: azar(100, 400) }, 60), i * 500);
  J.jugadores.forEach((j) => pantalla(j, { tipo: 'espera', texto: j === orden[0] ? '¡Has ganado! 🍇 ¡Feliz año!' : `Has quedado ${orden.indexOf(j) + 1}º. ¡Feliz año!` }));
  J.cartel = {
    titulo: `¡Feliz 2027! Gana ${orden[0].nombre}`,
    lineas: orden.map((j, i) => `${i + 1}º ${j.nombre} · ${j.uvas} uvas`),
    grande: true,
    pie: 'Recarga la página para jugar otra vez',
  };
}

// ---------------- Dibujo ----------------
function confeti(p, n) {
  const cols = [PALETA.dorado, PALETA.rojo, PALETA.turquesa, PALETA.lila, PALETA.crema];
  for (let i = 0; i < n; i++) {
    J.particulas.push({ x: p.x, y: p.y, vx: azar(-260, 260), vy: azar(-420, -80), vida: azar(1, 2), c: cols[i % cols.length], r: azar(0, 6) });
  }
}

function posJugadorEnPantalla(j) {
  const p3 = window.Escena3D && window.Escena3D.proyectar(j);
  if (p3) return p3;
  const i = J.jugadores.indexOf(j);
  const p = posCasilla(j.pos);
  const off = [[-14, -14], [14, -14], [-14, 14], [14, 14]][i] || [0, 0];
  return { x: p.x + off[0], y: p.y + off[1] };
}

function texto(t, x, y, { tam = 28, color = '#fff', alin = 'center', peso = '700', base = 'middle', maxAncho } = {}) {
  g.font = `${peso} ${tam}px "Trebuchet MS", system-ui, sans-serif`;
  g.fillStyle = color;
  g.textAlign = alin;
  g.textBaseline = base;
  g.fillText(t, x, y, maxAncho);
}

function caja(x, y, w, h, r, relleno, borde) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  if (relleno) { g.fillStyle = relleno; g.fill(); }
  if (borde) { g.strokeStyle = borde; g.lineWidth = 3; g.stroke(); }
}

function uva(x, y, s = 1, color = '#8e5bea') {
  if (pintar(color === '#ffd23c' ? 'uva-dorada' : 'uva-lila', x, y, 30 * s)) return;
  const pts = [[0, -8], [-7, -3], [7, -3], [-4, 4], [4, 4], [0, 11]];
  g.fillStyle = color;
  pts.forEach(([a, b]) => { g.beginPath(); g.arc(x + a * s, y + b * s, 5.5 * s, 0, 7); g.fill(); });
  g.fillStyle = '#3fae5a';
  g.fillRect(x - 1 * s, y - 16 * s, 2 * s, 6 * s);
}

function fondo(t) {
  if (!pintar('fondo', W / 2, H / 2, W, H)) {
    const gr = g.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, 800);
    gr.addColorStop(0, PALETA.nocheClara);
    gr.addColorStop(1, PALETA.nocheProfunda);
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  // estrellas que titilan
  for (let i = 0; i < 70; i++) {
    const x = (i * 197) % W, y = (i * 113) % H;
    g.globalAlpha = 0.3 + 0.3 * Math.sin(t * 2 + i);
    g.fillStyle = PALETA.crema;
    g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill();
  }
  g.globalAlpha = 1;
}

function dibujarTablero(t) {
  // esfera del reloj (SVG con números; si no ha cargado, versión sencilla)
  if (!pintar('tablero', CENTRO.x, CENTRO.y, 700)) {
    g.beginPath(); g.arc(CENTRO.x, CENTRO.y, RADIO + 38, 0, 7); g.fillStyle = PALETA.crema; g.fill();
    g.lineWidth = 10; g.strokeStyle = PALETA.doradoOscuro; g.stroke();
    for (let h = 1; h <= 12; h++) {
      const a = -Math.PI / 2 + (h / 12) * Math.PI * 2;
      texto(String(h), CENTRO.x + Math.cos(a) * (RADIO - 70), CENTRO.y + Math.sin(a) * (RADIO - 70), { tam: 30, color: PALETA.tinta });
    }
  }
  // agujas: la de las horas marca la campanada
  const aH = -Math.PI / 2 + (Math.max(J.ronda, 0) / 12) * Math.PI * 2;
  const aM = -Math.PI / 2 + t * 0.6;
  g.lineCap = 'round';
  const aguja = (a, largo, ancho, color) => {
    g.strokeStyle = PALETA.tinta; g.lineWidth = ancho + 5;
    g.beginPath(); g.moveTo(CENTRO.x, CENTRO.y); g.lineTo(CENTRO.x + Math.cos(a) * largo, CENTRO.y + Math.sin(a) * largo); g.stroke();
    g.strokeStyle = color; g.lineWidth = ancho; g.stroke();
  };
  aguja(aH, 120, 12, PALETA.rojo);
  aguja(aM, 175, 6, PALETA.morado);
  g.beginPath(); g.arc(CENTRO.x, CENTRO.y, 14, 0, 7); g.fillStyle = PALETA.dorado; g.fill();
  g.lineWidth = 3; g.strokeStyle = PALETA.tinta; g.stroke();
  if (J.ronda > 0) texto(`Campanada ${Math.min(J.ronda, J.totalRondas)} de ${J.totalRondas}`, CENTRO.x, CENTRO.y + 80, { tam: 22, color: PALETA.rojoOscuro });
  // casillas ilustradas
  CASILLAS.forEach((tipo, i) => {
    const p = posCasilla(i);
    if (pintar('casilla-' + tipo, p.x, p.y, tipo === 'doce' ? 70 : 56)) return;
    const e = ESTILO_CASILLA[tipo];
    g.beginPath(); g.arc(p.x, p.y, tipo === 'doce' ? 30 : 24, 0, 7);
    g.fillStyle = e.color; g.fill();
    g.lineWidth = 3; g.strokeStyle = '#fff8'; g.stroke();
    texto(e.icono, p.x, p.y + 1, { tam: tipo === 'doce' ? 22 : 18 });
  });
  // fichas: personajes uva (el del turno da saltitos)
  J.jugadores.forEach((j) => {
    const p = posJugadorEnPantalla(j);
    const salto = J.actual === j ? Math.abs(Math.sin(t * 6)) * 10 : 0;
    if (pintar(arteDe(j), p.x, p.y - salto - 8, 48)) return;
    g.beginPath(); g.arc(p.x, p.y - salto, 15, 0, 7);
    g.fillStyle = j.color; g.fill();
    g.lineWidth = 3; g.strokeStyle = PALETA.tinta; g.stroke();
    texto(j.nombre[0].toUpperCase(), p.x, p.y - salto + 1, { tam: 16, color: PALETA.tinta });
  });
  // dado
  if (J.dadoMostrado) {
    const giro = Math.sin(t * 30) * 0.15;
    g.save(); g.translate(CENTRO.x, CENTRO.y - 100); g.rotate(giro);
    const ok = pintar('dado-' + J.dadoMostrado, 0, 0, 110);
    g.restore();
    if (!ok) {
      caja(CENTRO.x - 50, CENTRO.y - 150, 100, 100, 18, PALETA.crema, PALETA.tinta);
      texto(String(J.dadoMostrado), CENTRO.x, CENTRO.y - 98, { tam: 64, color: PALETA.tinta });
    }
  }
}

function dibujarMarcadores() {
  const esquinas = [[20, 20], [W - 300, 20], [20, H - 110], [W - 300, H - 110]];
  J.jugadores.forEach((j, i) => {
    const [x, y] = esquinas[i];
    const activo = J.actual === j;
    caja(x, y, 280, 90, 22, activo ? '#2e1a66ee' : '#0d0724cc', activo ? PALETA.dorado : j.color);
    if (!pintar(arteDe(j), x + 40, y + 43, 66)) {
      g.beginPath(); g.arc(x + 40, y + 45, 22, 0, 7); g.fillStyle = j.color; g.fill();
      texto(j.nombre[0].toUpperCase(), x + 40, y + 46, { tam: 22, color: PALETA.tinta });
    }
    texto(j.nombre + (j.conectado ? '' : ' (desconectado)'), x + 75, y + 30, { tam: 22, alin: 'left', maxAncho: 195 });
    uva(x + 90, y + 62, 1.1);
    texto(String(j.uvas), x + 112, y + 64, { tam: 30, alin: 'left', color: PALETA.dorado });
  });
}

function dibujarCartel() {
  const c = J.cartel;
  if (!c) return;
  if (!c.texto && !c.lineas) { // cuenta atrás
    texto(c.titulo, W / 2, H / 2, { tam: 180, color: PALETA.dorado });
    return;
  }
  const alto = c.grande ? 420 : 170;
  const y = H / 2 - alto / 2;
  g.fillStyle = '#000a'; g.fillRect(0, 0, W, H);
  caja(W / 2 - 430, y, 860, alto, 28, PALETA.noche, PALETA.dorado);
  texto(c.titulo, W / 2, y + 55, { tam: 46, color: PALETA.dorado, maxAncho: 800 });
  if (c.texto) envolver(c.texto, W / 2, y + 115, 780, 30);
  if (c.lineas) c.lineas.forEach((l, i) => texto(l, W / 2, y + 125 + i * 52, { tam: 30, maxAncho: 780 }));
  if (c.pie) texto(c.pie, W / 2, y + alto - 30, { tam: 20, color: PALETA.grisSuave });
}

function envolver(t, x, y, ancho, tam) {
  g.font = `600 ${tam}px "Trebuchet MS", system-ui, sans-serif`;
  let lineaY = y;
  for (const parrafo of t.split('\n')) {
    let linea = '';
    for (const pal of parrafo.split(' ')) {
      const prueba = linea ? linea + ' ' + pal : pal;
      if (g.measureText(prueba).width > ancho && linea) { texto(linea, x, lineaY, { tam, peso: '600' }); linea = pal; lineaY += tam * 1.35; }
      else linea = prueba;
    }
    texto(linea, x, lineaY, { tam, peso: '600' });
    lineaY += tam * 1.35;
  }
}

function dibujarParticulas(dt) {
  J.particulas = J.particulas.filter((p) => (p.vida -= dt) > 0);
  J.particulas.forEach((p) => {
    p.vy += 500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 8;
    g.save(); g.translate(p.x, p.y); g.rotate(p.r);
    g.fillStyle = p.c; g.fillRect(-5, -3, 10, 6);
    g.restore();
  });
}

let ultimo = performance.now();
function bucle(ahora) {
  const dt = Math.min(0.05, (ahora - ultimo) / 1000);
  ultimo = ahora;
  const t = ahora / 1000;
  fondo(t);
  if (J.mj) {
    J.mj.actualizar(dt);
    J.mj.dibujar(g, t);
  } else if (J.fase !== 'sala') {
    if (window.Escena3D) {
      // tablero en 3D: el lienzo 2D queda transparente encima para marcadores y carteles
      g.clearRect(0, 0, W, H);
      window.Escena3D.render(J, t, dt);
    } else dibujarTablero(t);
    dibujarMarcadores();
  }
  dibujarParticulas(dt);
  dibujarCartel();
  requestAnimationFrame(bucle);
}

montarSala();
requestAnimationFrame(bucle);

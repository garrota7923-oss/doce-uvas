// Mando en el móvil: se conecta a la pantalla y muestra el control que toque.
const zona = document.getElementById('zona');
const params = new URLSearchParams(location.search);
const pid = localStorage.getItem('doceuvas-pid') || ('p' + Math.random().toString(36).slice(2, 10));
localStorage.setItem('doceuvas-pid', pid);

let red = null, codigo = '', nombre = '', conectado = false;
const inCodigo = document.getElementById('in-codigo');
const inNombre = document.getElementById('in-nombre');
inCodigo.value = (params.get('sala') || '').toUpperCase();
inNombre.value = localStorage.getItem('doceuvas-nombre') || '';
if (inCodigo.value && !inNombre.value) inNombre.focus();

document.getElementById('entrar').addEventListener('submit', (e) => {
  e.preventDefault();
  codigo = inCodigo.value.trim().toUpperCase();
  nombre = inNombre.value.trim() || 'Jugador';
  localStorage.setItem('doceuvas-nombre', nombre);
  document.getElementById('estado').textContent = 'Conectando…';
  conectar();
});

function conectar() {
  red = new RedMando(codigo, {
    alMensaje,
    alConectar: () => { conectado = true; red.enviar({ t: 'hola', pid, nombre }); },
    alCortar: () => { conectado = false; mostrar({ tipo: 'espera', texto: 'Conexión perdida. Reconectando…' }); setTimeout(conectar, 2000); },
    alError: (err) => {
      const t = err.type === 'peer-unavailable' ? 'No existe esa sala. Revisa el código.' : 'Error de conexión (' + (err.type || 'desconocido') + ').';
      const est = document.getElementById('estado');
      if (est) est.textContent = t;
      else { mostrar({ tipo: 'espera', texto: t + ' Reintentando…' }); setTimeout(conectar, 3000); }
    },
  });
}

function enviar(msg) { if (red) red.enviar(msg); }
function vibrar(ms) { if (navigator.vibrate) navigator.vibrate(ms); }

function alMensaje(msg) {
  if (msg.t === 'info') {
    document.body.style.setProperty('--mi-color', msg.color);
    const yo = document.getElementById('yo');
    yo.textContent = msg.nombre;
    if (msg.arte) { const im = document.createElement('img'); im.className = 'avatar'; im.src = 'img/' + msg.arte + '.svg'; im.alt = ''; yo.prepend(im); } else yo.prepend('● ');
    document.getElementById('yo').style.color = msg.color;
    document.getElementById('mis-uvas').textContent = '🍇 ' + msg.uvas;
  } else if (msg.t === 'pantalla') {
    mostrar(msg);
  } else if (msg.t === 'aviso') {
    const a = document.getElementById('aviso');
    a.textContent = msg.texto;
    a.classList.remove('ver'); void a.offsetWidth; a.classList.add('ver');
    if (msg.vibrar) vibrar(msg.vibrar);
  }
}

// ---------- Pantallas ----------
let quitarMovimiento = null;
function mostrar(p) {
  if (quitarMovimiento) { quitarMovimiento(); quitarMovimiento = null; }
  zona.innerHTML = '';
  zona.className = 'tipo-' + p.tipo;
  if (p.tipo === 'espera') {
    const d = document.createElement('div');
    d.className = 'mensaje';
    d.textContent = p.texto;
    zona.appendChild(d);
  } else if (p.tipo === 'boton' || p.tipo === 'agitar') {
    const b = boton(p.texto, () => { enviar({ t: 'accion', a: p.accion }); vibrar(20); });
    b.classList.add('gigante');
    if (p.color) b.style.background = p.color;
    zona.appendChild(b);
    if (p.tipo === 'agitar') activarAgitar(p.accion, b);
  } else if (p.tipo === 'flechas') {
    let izq = false, der = false;
    const mandar = () => enviar({ t: 'dir', d: (der ? 1 : 0) - (izq ? 1 : 0) });
    const flecha = (txt, poner) => {
      const b = document.createElement('button');
      b.className = 'flecha';
      b.textContent = txt;
      const on = (e) => { e.preventDefault(); poner(true); mandar(); vibrar(10); };
      const off = (e) => { e.preventDefault(); poner(false); mandar(); };
      b.addEventListener('pointerdown', on);
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => b.addEventListener(ev, off));
      return b;
    };
    zona.appendChild(flecha('◀', (v) => (izq = v)));
    zona.appendChild(flecha('▶', (v) => (der = v)));
  } else if (p.tipo === 'colores') {
    p.colores.forEach((c, i) => {
      const b = boton('', () => { enviar({ t: 'color', c: i }); vibrar(15); });
      b.className = 'color';
      b.style.background = c;
      zona.appendChild(b);
    });
  }
}

function boton(texto, alPulsar) {
  const b = document.createElement('button');
  b.textContent = texto;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('pulsado'); alPulsar(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => b.addEventListener(ev, () => b.classList.remove('pulsado')));
  return b;
}

function activarAgitar(accion, b) {
  let ultimo = 0;
  const alMover = (e) => {
    const a = e.accelerationIncludingGravity || e.acceleration;
    if (!a) return;
    const m = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2);
    const ahora = performance.now();
    if (m > 19 && ahora - ultimo > 110) { ultimo = ahora; enviar({ t: 'accion', a: accion }); }
  };
  const empezar = () => { addEventListener('devicemotion', alMover); quitarMovimiento = () => removeEventListener('devicemotion', alMover); };
  // iPhone pide permiso para usar el movimiento: se pide al primer toque.
  if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
    b.addEventListener('pointerdown', () => {
      DeviceMotionEvent.requestPermission().then((r) => { if (r === 'granted' && !quitarMovimiento) empezar(); }).catch(() => {});
    }, { once: true });
  } else empezar();
}

// Evita que la pantalla se apague mientras se juega (si el navegador lo permite).
async function noApagar() { try { await navigator.wakeLock?.request('screen'); } catch (e) {} }
document.addEventListener('pointerdown', noApagar, { once: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') noApagar(); });

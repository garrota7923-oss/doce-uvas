// Minijuegos de Doce Uvas. Cada uno devuelve un número por jugador (mayor es mejor).
// Interfaz: { mando(j), entrada(j, msg), actualizar(dt), dibujar(g, t), resultado(), alTerminar }

function idx(j) { return J.jugadores.indexOf(j); }
function terminar(mj) {
  if (mj.fin) return;
  mj.fin = true;
  J.jugadores.forEach((j) => pantalla(j, { tipo: 'espera', texto: '¡Se acabó! Mira la pantalla.' }));
  setTimeout(() => mj.alTerminar && mj.alTerminar(), 50);
}
function aviso(j, texto, vibrar = 40) { enviarA(j, { t: 'aviso', texto, vibrar }); }
function carriles() {
  const n = J.jugadores.length;
  const ancho = W / n;
  return J.jugadores.map((j, i) => ({ x: i * ancho, ancho, cx: i * ancho + ancho / 2 }));
}
function cabecera(titulo, sub) {
  texto(titulo, W / 2, 40, { tam: 38, color: PALETA.dorado });
  if (sub) texto(sub, W / 2, 80, { tam: 22, color: '#ccd' });
}
function nombreCarril(c, j, extra) {
  texto(j.nombre, c.cx, H - 40, { tam: 24, color: j.color, maxAncho: c.ancho - 20 });
  if (extra !== undefined) texto(extra, c.cx, H - 12, { tam: 20, color: '#fff' });
}

// ---------------------------------------------------------------
// 1. ¡Descorcha! Aguanta la presión del cava sin que explote.
const DESCORCHE = {
  id: 'descorche',
  nombre: '¡Descorcha!',
  instrucciones: 'La presión del cava sube sin parar. Pulsa para descorchar lo más tarde que te atrevas… pero si te pasas, ¡la botella explota y te quedas sin nada!',
  mandoAyuda: 'Pulsa el botón para descorchar.',
  formato: (p) => (p ? `${p}% de presión` : '¡explotó!'),
  crear() {
    const limite = azar(76, 99);
    const st = J.jugadores.map(() => ({ valor: null, exploto: false, bot: azar(50, 97), corchoY: 0 }));
    let p = 0, tiempo = 0;
    const descorchar = (i) => {
      const s = st[i];
      if (s.valor !== null || s.exploto) return;
      s.valor = Math.floor(p);
      Sonido.pop();
      pantalla(J.jugadores[i], { tipo: 'espera', texto: `🍾 Descorchado al ${s.valor}%` });
    };
    return {
      mando: () => ({ tipo: 'boton', texto: '🍾 ¡Descorchar!', accion: 'corcho' }),
      entrada(j, m) { if (m.t === 'accion' && m.a === 'corcho' && !this.fin) descorchar(idx(j)); },
      actualizar(dt) {
        st.forEach((s) => { if (s.valor !== null) s.corchoY += dt * 600; });
        if (this.fin) return;
        tiempo += dt;
        p = Math.min(100, p + dt * (8 + tiempo * 3.2));
        st.forEach((s, i) => { if (J.jugadores[i].bot && p >= s.bot) descorchar(i); });
        if (p >= limite) {
          st.forEach((s, i) => {
            if (s.valor === null && !s.exploto) {
              s.exploto = true;
              Sonido.boom();
              confeti({ x: carriles()[i].cx, y: 380 }, 30);
              pantalla(J.jugadores[i], { tipo: 'espera', texto: '💥 ¡Te ha explotado!' });
            }
          });
        }
        if (st.every((s) => s.valor !== null || s.exploto)) terminar(this);
      },
      dibujar(g, t) {
        cabecera('¡Descorcha!', this.fin ? `La botella aguantaba hasta el ${Math.floor(limite)}%` : 'Pulsa antes de que explote');
        // manómetro común
        caja(W / 2 - 300, 105, 600, 34, 17, '#0008', '#fff');
        const col = p < 60 ? '#2ee6c8' : p < 85 ? '#ffc93c' : '#ff4d5e';
        caja(W / 2 - 296, 109, 592 * (p / 100), 26, 13, col);
        texto(`${Math.floor(p)}%`, W / 2 + 340, 123, { tam: 26, alin: 'left', color: col });
        carriles().forEach((c, i) => {
          const s = st[i];
          const x = c.cx, y = 560;
          const tiembla = s.valor === null && !s.exploto ? Math.sin(t * 60) * (p / 30) : 0;
          if (s.exploto) {
            texto('💥', x, y - 120, { tam: 120 });
          } else {
            g.save(); g.translate(x + tiembla, 0);
            caja(-45, y - 190, 90, 190, 22, '#1f6b3a', '#0d3');
            caja(-18, y - 270, 36, 90, 10, '#1f6b3a', '#0d3');
            caja(-45, y - 120, 90, 50, 4, '#f2e3b3');
            texto('CAVA', 0, y - 95, { tam: 20, color: '#5a3a10' });
            caja(-16, y - 300 - s.corchoY, 32, 34, 8, '#c49352', '#7a5520');
            g.restore();
          }
          nombreCarril(c, J.jugadores[i], s.exploto ? '¡explotó!' : s.valor !== null ? `${s.valor}%` : '');
        });
      },
      resultado: () => st.map((s) => (s.exploto ? 0 : s.valor || 0)),
    };
  },
};

// ---------------------------------------------------------------
// 2. Lluvia de uvas: atrapa uvas con tu cesta y esquiva los petardos.
const LLUVIA = {
  id: 'lluvia',
  nombre: 'Lluvia de uvas',
  instrucciones: 'Mueve tu cesta a izquierda y derecha. Uva morada: +1. Uva dorada: +3. ¡Esquiva los petardos o perderás 2 y te quedarás aturdido!',
  mandoAyuda: 'Mantén pulsadas las flechas para mover la cesta.',
  formato: (p) => `${p} puntos`,
  crear() {
    const DURACION = 25, Y_CESTA = 600;
    const cs = carriles();
    const st = J.jugadores.map((j, i) => ({ x: cs[i].cx, dir: 0, puntos: 0, aturdido: 0, objetos: [] }));
    let tiempo = 0, proxima = 0.6;
    return {
      mando: () => ({ tipo: 'flechas' }),
      entrada(j, m) { if (m.t === 'dir') st[idx(j)].dir = Math.max(-1, Math.min(1, m.d)); },
      actualizar(dt) {
        if (this.fin) return;
        tiempo += dt;
        if (tiempo >= DURACION) return terminar(this);
        proxima -= dt;
        if (proxima <= 0) {
          proxima = Math.max(0.28, 0.55 - tiempo * 0.01);
          const r = Math.random();
          const tipo = r < 0.12 ? 'dorada' : r < 0.36 ? 'petardo' : 'uva';
          const rel = azar(0.12, 0.88);
          st.forEach((s) => s.objetos.push({ tipo, rel, y: 140, cogido: false }));
        }
        const vel = 230 + tiempo * 7;
        st.forEach((s, i) => {
          const c = cs[i];
          const j = J.jugadores[i];
          if (j.bot) {
            const obj = s.objetos.filter((o) => !o.cogido && o.tipo !== 'petardo' && o.y < Y_CESTA).sort((a, b) => b.y - a.y)[0];
            const dest = obj ? c.x + obj.rel * c.ancho : c.cx;
            s.dir = Math.abs(dest - s.x) < 14 ? 0 : Math.sign(dest - s.x) * (Math.random() < 0.85 ? 1 : 0);
          }
          s.aturdido = Math.max(0, s.aturdido - dt);
          if (!s.aturdido) s.x = Math.max(c.x + 45, Math.min(c.x + c.ancho - 45, s.x + s.dir * 520 * dt));
          s.objetos.forEach((o) => {
            if (o.cogido) return;
            o.y += vel * dt;
            const ox = c.x + o.rel * c.ancho;
            if (Math.abs(o.y - Y_CESTA) < 22 && Math.abs(ox - s.x) < 52) {
              o.cogido = true;
              if (o.tipo === 'petardo') { s.puntos = Math.max(0, s.puntos - 2); s.aturdido = 0.9; Sonido.boom(); aviso(j, '💥 ¡Petardo! -2', 300); }
              else { const v = o.tipo === 'dorada' ? 3 : 1; s.puntos += v; Sonido.bien(); aviso(j, `🍇 +${v}`); }
            }
          });
          s.objetos = s.objetos.filter((o) => !o.cogido && o.y < H + 30);
        });
      },
      dibujar(g, t) {
        cabecera('Lluvia de uvas', `Quedan ${Math.max(0, Math.ceil(DURACION - tiempo))} s`);
        cs.forEach((c, i) => {
          const s = st[i];
          const j = J.jugadores[i];
          if (i > 0) { g.fillStyle = '#fff2'; g.fillRect(c.x - 1, 100, 2, H - 100); }
          s.objetos.forEach((o) => {
            const ox = c.x + o.rel * c.ancho;
            if (o.tipo === 'petardo') { caja(ox - 9, o.y - 22, 18, 44, 5, '#d8433b', '#fff'); g.fillStyle = PALETA.dorado; g.fillRect(ox - 1, o.y - 32 + Math.sin(t * 40) * 3, 3, 10); }
            else uva(ox, o.y, 1.3, o.tipo === 'dorada' ? '#ffd23c' : '#8e5bea');
          });
          g.globalAlpha = s.aturdido ? 0.4 + 0.4 * Math.sin(t * 30) : 1;
          caja(s.x - 50, Y_CESTA - 10, 100, 40, 12, '#a0662c', j.color);
          g.globalAlpha = 1;
          nombreCarril(c, j, `${s.puntos} puntos`);
        });
      },
      resultado: () => st.map((s) => s.puntos),
    };
  },
};

// ---------------------------------------------------------------
// 3. Petardo: reflejos. Pulsa justo cuando explote, ni antes ni después.
const PETARDO = {
  id: 'petardo',
  nombre: 'Petardo',
  instrucciones: 'La mecha se va consumiendo. Pulsa en cuanto oigas el ¡BUM! Quien sea más rápido gana la ronda. Si pulsas antes de tiempo, te quedas fuera de esa ronda. Son 3 rondas.',
  mandoAyuda: 'Pulsa cuando explote, ¡no antes!',
  formato: (p) => `${p} ${p === 1 ? 'ronda' : 'rondas'}`,
  crear() {
    const RONDAS = 3;
    const st = J.jugadores.map(() => ({ puntos: 0, fuera: false, reaccion: null }));
    let ronda = 1, fase = 'mecha', reloj = 0, explota = azar(2, 5), ganador = null;
    const nuevaRonda = () => {
      fase = 'mecha'; reloj = 0; explota = azar(2, 5); ganador = null;
      st.forEach((s, i) => {
        s.fuera = false; s.reaccion = J.jugadores[i].bot ? azar(0.26, 0.6) : null;
        s.botPronto = J.jugadores[i].bot && Math.random() < 0.08 ? azar(0.5, explota) : null;
        pantalla(J.jugadores[i], this_mando);
      });
    };
    const this_mando = { tipo: 'boton', texto: '💥 ¡YA!', accion: 'ya', color: '#d8433b' };
    const pulsar = (i) => {
      const s = st[i];
      if (s.fuera || fase === 'pausa') return;
      if (fase === 'mecha') {
        s.fuera = true; Sonido.mal();
        pantalla(J.jugadores[i], { tipo: 'espera', texto: '😬 ¡Demasiado pronto! Fuera esta ronda.' });
        return;
      }
      if (fase === 'boom' && !ganador) {
        ganador = J.jugadores[i]; s.puntos++; Sonido.fanfarria();
        fase = 'pausa'; reloj = 0;
        aviso(ganador, '🏆 ¡El más rápido!', 200);
      }
    };
    const mj = {
      mando: () => this_mando,
      entrada(j, m) { if (m.t === 'accion' && m.a === 'ya' && !this.fin) pulsar(idx(j)); },
      actualizar(dt) {
        if (this.fin) return;
        reloj += dt;
        if (fase === 'mecha') {
          st.forEach((s, i) => { if (s.botPronto && reloj >= s.botPronto) { s.botPronto = null; pulsar(i); } });
          if (reloj >= explota) { fase = 'boom'; reloj = 0; Sonido.boom(); confeti({ x: W / 2, y: 330 }, 50); }
        } else if (fase === 'boom') {
          st.forEach((s, i) => { if (s.reaccion && reloj >= s.reaccion) { s.reaccion = null; pulsar(i); } });
          if (reloj > 2.5) { fase = 'pausa'; reloj = 0; }
        } else if (fase === 'pausa' && reloj > 1.8) {
          if (ronda >= RONDAS) return terminar(this);
          ronda++; nuevaRonda();
        }
      },
      dibujar(g, t) {
        cabecera('Petardo', `Ronda ${ronda} de ${RONDAS}`);
        if (fase === 'mecha') {
          caja(W / 2 - 40, 250, 80, 200, 14, '#d8433b', '#fff');
          texto('★', W / 2, 350, { tam: 50, color: PALETA.dorado });
          g.strokeStyle = '#ddd'; g.lineWidth = 4; g.beginPath(); g.moveTo(W / 2, 250); g.quadraticCurveTo(W / 2 + 40, 210, W / 2 + 10, 180); g.stroke();
          for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? PALETA.dorado : '#ff8a3c'; g.fillRect(W / 2 + 10 + azar(-14, 14), 180 + azar(-14, 14), 4, 4); }
        } else if (fase === 'boom') {
          texto('¡BUM!', W / 2 + azar(-6, 6), 350 + azar(-6, 6), { tam: 160, color: PALETA.dorado });
        } else {
          texto(ganador ? `¡${ganador.nombre} ha sido el más rápido!` : 'Nadie ha pulsado a tiempo', W / 2, 350, { tam: 44, color: ganador ? ganador.color : '#fff' });
        }
        carriles().forEach((c, i) => nombreCarril(c, J.jugadores[i], st[i].fuera ? 'fuera' : '★'.repeat(st[i].puntos) || '–'));
      },
      resultado: () => st.map((s) => s.puntos),
    };
    nuevaRonda.call(mj);
    return mj;
  },
};

// ---------------------------------------------------------------
// 4. Brindis: llena tu copa agitando el móvil (o pulsando muy rápido).
const BRINDIS = {
  id: 'brindis',
  nombre: 'Brindis',
  instrucciones: 'Agita el móvil (o pulsa muy rápido) para llenar tu copa de cava. ¡La primera copa llena gana!',
  mandoAyuda: 'Agita el móvil o pulsa sin parar.',
  formato: (p) => (p >= 100 ? '¡copa llena!' : `${Math.round((p / 60) * 100)}% de copa`),
  crear() {
    const META = 60, DURACION = 15;
    const st = J.jugadores.map(() => ({ nivel: 0, ultimo: 0, llena: null, ritmo: azar(6, 9), acum: 0 }));
    let tiempo = 0, llenas = 0;
    const sumar = (i) => {
      const s = st[i];
      if (s.llena !== null) return;
      const ahora = performance.now();
      if (ahora - s.ultimo < 60) return;
      s.ultimo = ahora;
      s.nivel++;
      if (s.nivel >= META) { s.llena = llenas++; Sonido.fanfarria(); pantalla(J.jugadores[i], { tipo: 'espera', texto: '🥂 ¡Copa llena!' }); }
    };
    return {
      mando: () => ({ tipo: 'agitar', texto: '🥂 ¡Agita o pulsa!', accion: 'agita' }),
      entrada(j, m) { if (m.t === 'accion' && m.a === 'agita' && !this.fin) sumar(idx(j)); },
      actualizar(dt) {
        if (this.fin) return;
        tiempo += dt;
        st.forEach((s, i) => {
          if (!J.jugadores[i].bot) return;
          s.acum += dt * s.ritmo * azar(0.6, 1.4);
          while (s.acum >= 1) { s.acum--; s.ultimo = 0; sumar(i); }
        });
        if (tiempo >= DURACION || llenas === st.length) terminar(this);
      },
      dibujar(g, t) {
        cabecera('Brindis', `Quedan ${Math.max(0, Math.ceil(DURACION - tiempo))} s`);
        carriles().forEach((c, i) => {
          const s = st[i];
          const x = c.cx, base = 560, alto = 300, arriba = base - alto;
          const f = Math.min(1, s.nivel / META);
          // copa (trapecio) y líquido
          g.save();
          g.beginPath(); g.moveTo(x - 80, arriba); g.lineTo(x + 80, arriba); g.lineTo(x + 30, base); g.lineTo(x - 30, base); g.closePath();
          g.clip();
          const yl = base - alto * f;
          g.fillStyle = '#f5d76e'; g.fillRect(x - 90, yl, 180, alto);
          g.fillStyle = '#fff8';
          for (let b = 0; b < 8; b++) { g.beginPath(); g.arc(x + Math.sin(b * 7) * 30, base - ((t * 80 + b * 40) % (alto * f + 1)), 4, 0, 7); g.fill(); }
          g.restore();
          g.strokeStyle = '#fff'; g.lineWidth = 4;
          g.beginPath(); g.moveTo(x - 80, arriba); g.lineTo(x + 80, arriba); g.lineTo(x + 30, base); g.lineTo(x - 30, base); g.closePath(); g.stroke();
          g.fillStyle = '#fff'; g.fillRect(x - 4, base, 8, 70); g.fillRect(x - 50, base + 70, 100, 8);
          nombreCarril(c, J.jugadores[i], s.llena !== null ? `¡llena! (${s.llena + 1}º)` : `${Math.round(f * 100)}%`);
        });
      },
      resultado: () => st.map((s) => (s.llena !== null ? 100 + (st.length - s.llena) * 10 : s.nivel)),
    };
  },
};

// ---------------------------------------------------------------
// 5. Lentejuelas: memoriza la secuencia de colores y repítela.
const COLORES_LENTEJUELA = ['#ff4d5e', '#ffc93c', '#2ee6c8', '#b07cff'];
const LENTEJUELAS = {
  id: 'lentejuelas',
  nombre: 'Lentejuelas',
  instrucciones: 'El vestido de fiesta brilla en una secuencia de colores. Memorízala y repítela en tu móvil. Cada ronda es una más larga. ¡Si fallas, quedas fuera!',
  mandoAyuda: 'Mira la pantalla y repite los colores.',
  formato: (p) => `${p} lentejuelas`,
  crear() {
    const secuencia = [];
    const st = J.jugadores.map(() => ({ vivo: true, prog: 0, hecho: false, mejor: 0, botT: 0 }));
    let fase = 'mostrar', reloj = 0, limite = 0;
    const nuevaRonda = () => {
      secuencia.push(azarEntero(0, 3));
      if (secuencia.length < 3) { secuencia.push(azarEntero(0, 3)); secuencia.push(azarEntero(0, 3)); }
      fase = 'mostrar'; reloj = 0;
      st.forEach((s, i) => { s.prog = 0; s.hecho = false; s.botT = 0; pantalla(J.jugadores[i], { tipo: 'espera', texto: s.vivo ? '👀 ¡Mira la pantalla!' : 'Estás fuera. ¡Anima a los demás!' }); });
    };
    const pulsar = (i, c) => {
      const s = st[i];
      if (fase !== 'responder' || !s.vivo || s.hecho) return;
      if (secuencia[s.prog] === c) {
        s.prog++;
        if (s.prog === secuencia.length) { s.hecho = true; s.mejor = secuencia.length; Sonido.bien(); pantalla(J.jugadores[i], { tipo: 'espera', texto: '✨ ¡Correcto!' }); }
      } else {
        s.vivo = false; Sonido.mal();
        pantalla(J.jugadores[i], { tipo: 'espera', texto: '❌ ¡Fallo! Estás fuera.' });
      }
    };
    const tiempoPorColor = () => Math.max(0.35, 0.7 - secuencia.length * 0.03);
    const mj = {
      mando: () => ({ tipo: 'espera', texto: '👀 ¡Mira la pantalla!' }),
      entrada(j, m) { if (m.t === 'color' && !this.fin) pulsar(idx(j), m.c); },
      actualizar(dt) {
        if (this.fin) return;
        reloj += dt;
        if (fase === 'mostrar') {
          const k = Math.floor(reloj / tiempoPorColor());
          if (k !== this.ultimoK && k < secuencia.length) { this.ultimoK = k; Sonido.tic(); }
          if (reloj > secuencia.length * tiempoPorColor() + 0.4) {
            fase = 'responder'; reloj = 0; this.ultimoK = -1;
            limite = 3 + secuencia.length * 0.9;
            st.forEach((s, i) => { if (s.vivo) pantalla(J.jugadores[i], { tipo: 'colores', colores: COLORES_LENTEJUELA }); });
          }
        } else if (fase === 'responder') {
          st.forEach((s, i) => {
            if (!J.jugadores[i].bot || !s.vivo || s.hecho) return;
            s.botT += dt;
            if (s.botT > 0.5) { s.botT = 0; const ok = Math.random() < 0.985 - secuencia.length * 0.035; pulsar(i, ok ? secuencia[s.prog] : (secuencia[s.prog] + 1) % 4); }
          });
          const pendientes = st.filter((s) => s.vivo && !s.hecho);
          if (!pendientes.length || reloj > limite) {
            pendientes.forEach((s, i) => { s.vivo = false; });
            st.forEach((s, i) => { if (!s.vivo && J.jugadores[i].pantalla?.tipo === 'colores') pantalla(J.jugadores[i], { tipo: 'espera', texto: '⌛ ¡Se acabó el tiempo!' }); });
            fase = 'pausa'; reloj = 0;
          }
        } else if (fase === 'pausa' && reloj > 1.3) {
          const vivos = st.filter((s) => s.vivo).length;
          if (vivos <= 1 || secuencia.length >= 12) return terminar(this);
          nuevaRonda();
        }
      },
      dibujar(g, t) {
        cabecera('Lentejuelas', `Secuencia de ${secuencia.length} colores`);
        const k = fase === 'mostrar' ? Math.floor(reloj / tiempoPorColor()) : -1;
        const dentro = fase === 'mostrar' && reloj % tiempoPorColor() < tiempoPorColor() * 0.75 && k < secuencia.length;
        COLORES_LENTEJUELA.forEach((c, n) => {
          const x = W / 2 - 270 + n * 180, y = 300;
          const on = dentro && secuencia[k] === n;
          g.globalAlpha = on ? 1 : 0.25;
          g.beginPath(); g.arc(x, y, on ? 78 : 64, 0, 7); g.fillStyle = c; g.fill();
          if (on) { g.lineWidth = 8; g.strokeStyle = '#fff'; g.stroke(); }
          g.globalAlpha = 1;
        });
        texto(fase === 'mostrar' ? '¡Memoriza!' : fase === 'responder' ? `¡Repite en el móvil! ${Math.max(0, Math.ceil(limite - reloj))} s` : '', W / 2, 440, { tam: 34 });
        carriles().forEach((c, i) => {
          const s = st[i];
          nombreCarril(c, J.jugadores[i], !s.vivo ? `fuera (${s.mejor})` : s.hecho ? '✔' : fase === 'responder' ? '•'.repeat(s.prog) || '…' : `${s.mejor}`);
        });
      },
      resultado: () => st.map((s) => s.mejor),
    };
    nuevaRonda();
    return mj;
  },
};

// ---------------------------------------------------------------
// Final: Las doce campanadas. Cada uva al compás suma 1 uva de verdad.
const FINAL = {
  id: 'final',
  final: true,
  nombre: 'Las doce campanadas',
  instrucciones: 'Ha llegado la medianoche. Suenan 12 campanadas: pulsa justo cuando suene cada una para comerte la uva. Cada uva que te comas a tiempo es una uva más en tu marcador. Si pulsas a destiempo, ¡te atragantas!',
  mandoAyuda: 'Pulsa en cada campanada.',
  formato: (p) => `${p} uvas`,
  crear() {
    const INICIO = 2, PASO = 1.6, VENTANA = 0.3, DESFASE = 0.08;
    const beats = Array.from({ length: 12 }, (_, k) => INICIO + k * PASO);
    const st = J.jugadores.map(() => ({ comidas: new Array(12).fill(false), atraganto: 0, botPlan: beats.map((b) => (Math.random() < 0.78 ? b + azar(-0.2, 0.25) : null)) }));
    let tiempo = 0, sonadas = 0;
    const comer = (i) => {
      const s = st[i];
      const j = J.jugadores[i];
      if (s.atraganto > tiempo) return;
      const k = beats.findIndex((b) => Math.abs(tiempo - (b + DESFASE)) <= VENTANA);
      if (k >= 0 && !s.comidas[k]) { s.comidas[k] = true; aviso(j, `🍇 ¡Uva ${s.comidas.filter(Boolean).length}!`); }
      else { s.atraganto = tiempo + 0.6; aviso(j, '😵 ¡Te atragantas!', 250); }
    };
    return {
      mando: () => ({ tipo: 'boton', texto: '🍇 ¡Uva!', accion: 'uva', color: '#7d4bd8' }),
      entrada(j, m) { if (m.t === 'accion' && m.a === 'uva' && !this.fin) comer(idx(j)); },
      actualizar(dt) {
        if (this.fin) return;
        const antes = tiempo;
        tiempo += dt;
        while (sonadas < 12 && tiempo >= beats[sonadas]) { sonadas++; Sonido.campana(); }
        st.forEach((s, i) => {
          if (!J.jugadores[i].bot) return;
          s.botPlan.forEach((bt, k) => { if (bt !== null && antes < bt && tiempo >= bt) comer(i); });
        });
        if (tiempo > beats[11] + 1.5) {
          Sonido.fanfarria();
          for (let k = 0; k < 5; k++) setTimeout(() => confeti({ x: azar(200, 1080), y: azar(100, 300) }, 50), k * 250);
          terminar(this);
        }
      },
      dibujar(g, t) {
        cabecera('Las doce campanadas', sonadas ? `Campanada ${sonadas} de 12` : 'Preparad las uvas…');
        // campana que se balancea
        const prox = beats[Math.min(sonadas, 11)];
        const fase = sonadas > 0 ? Math.max(0, 1 - (tiempo - beats[sonadas - 1]) / 0.6) : 0;
        g.save(); g.translate(W / 2, 160); g.rotate(Math.sin(tiempo * 6) * 0.35 * fase);
        g.fillStyle = '#e0a93a';
        g.beginPath(); g.moveTo(-70, 140); g.quadraticCurveTo(-60, 20, 0, 10); g.quadraticCurveTo(60, 20, 70, 140); g.closePath(); g.fill();
        g.beginPath(); g.arc(0, 150, 16, 0, 7); g.fill();
        g.restore();
        // anillo que se cierra hacia la próxima campanada
        if (sonadas < 12) {
          const falta = prox - tiempo;
          if (falta < PASO && falta > -0.2) {
            g.strokeStyle = PALETA.dorado; g.lineWidth = 6;
            g.beginPath(); g.arc(W / 2, 250, 95 + Math.max(0, falta) * 45, 0, 7); g.stroke();
          }
          g.strokeStyle = '#fff6'; g.lineWidth = 3; g.beginPath(); g.arc(W / 2, 250, 95, 0, 7); g.stroke();
        }
        // filas de uvas por jugador
        J.jugadores.forEach((j, i) => {
          const y = 420 + i * 72;
          texto(j.nombre, 250, y, { tam: 26, color: j.color, alin: 'right', maxAncho: 220 });
          st[i].comidas.forEach((c, k) => {
            const x = 300 + k * 62;
            if (c) uva(x, y, 1.4, '#8e5bea');
            else { g.beginPath(); g.arc(x, y, 14, 0, 7); g.strokeStyle = k < sonadas ? '#ff4d5e88' : '#fff4'; g.lineWidth = 2; g.stroke(); }
          });
          texto(String(st[i].comidas.filter(Boolean).length), 1080, y, { tam: 30, color: PALETA.dorado });
        });
      },
      resultado: () => st.map((s) => s.comidas.filter(Boolean).length),
    };
  },
};

const MINIJUEGOS = [DESCORCHE, LLUVIA, PETARDO, BRINDIS, LENTEJUELAS];

// Sonidos sintetizados con WebAudio (no hace falta ningún archivo de audio).
const Sonido = (() => {
  let ctx = null;
  function c() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tono(freq, dur, { tipo = 'sine', vol = 0.2, desliza = 0, retardo = 0 } = {}) {
    const a = c();
    const t = a.currentTime + retardo;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(freq, t);
    if (desliza) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + desliza), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  function ruido(dur, vol = 0.3) {
    const a = c();
    const buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = a.createBufferSource();
    const g = a.createGain();
    g.gain.value = vol;
    s.buffer = buf;
    s.connect(g).connect(a.destination);
    s.start();
  }
  return {
    activar: c,
    campana() {
      // Campana: fundamental + parciales inarmónicos con caída larga.
      [[220, 0.35], [440, 0.18], [528, 0.12], [660, 0.1], [880, 0.06]].forEach(([f, v]) => tono(f, 2.4, { vol: v }));
    },
    paso() { tono(660, 0.07, { tipo: 'triangle', vol: 0.12 }); },
    dado() { tono(300 + Math.random() * 400, 0.04, { tipo: 'square', vol: 0.05 }); },
    bien() { tono(660, 0.12, { tipo: 'triangle', vol: 0.15 }); tono(990, 0.2, { tipo: 'triangle', vol: 0.15, retardo: 0.1 }); },
    mal() { tono(220, 0.35, { tipo: 'sawtooth', vol: 0.1, desliza: -120 }); },
    pop() { tono(900, 0.12, { tipo: 'sine', vol: 0.3, desliza: -700 }); ruido(0.08, 0.15); },
    boom() { ruido(0.6, 0.5); tono(90, 0.5, { vol: 0.4, desliza: -50 }); },
    fanfarria() { [523, 659, 784, 1047].forEach((f, i) => tono(f, 0.35, { tipo: 'triangle', vol: 0.15, retardo: i * 0.13 })); },
    tic() { tono(1200, 0.03, { tipo: 'square', vol: 0.04 }); },
  };
})();

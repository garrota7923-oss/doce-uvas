// Red de Doce Uvas.
// - PeerJS: los móviles se conectan directamente a la pantalla (sin servidor propio).
// - BroadcastChannel (?local=1): para probar con varias pestañas en el mismo PC.

const PREFIJO = 'doceuvas-2027-';

function nuevoCodigo() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let s = '';
  for (let i = 0; i < 4; i++) s += letras[Math.floor(Math.random() * letras.length)];
  return s;
}

function esLocal() {
  return window.DOCE_UVAS_LOCAL === true || new URLSearchParams(location.search).has('local');
}

// ---------- Lado pantalla (anfitrión) ----------
class RedAnfitrion {
  constructor(codigo, { alMensaje, alSalir, alListo, alError }) {
    this.codigo = codigo;
    this.alMensaje = alMensaje;
    this.alSalir = alSalir;
    this.conexiones = new Map(); // idConexion -> objeto con send()

    if (esLocal()) {
      this.canal = new BroadcastChannel('doceuvas-' + codigo);
      this.canal.onmessage = (e) => {
        const { de, para, msg } = e.data;
        if (para !== 'host') return;
        if (!this.conexiones.has(de)) {
          this.conexiones.set(de, { send: (m) => this.canal.postMessage({ de: 'host', para: de, msg: m }) });
        }
        if (msg.t === 'adios') { this.conexiones.delete(de); alSalir(de); return; }
        alMensaje(de, msg);
      };
      setTimeout(() => alListo && alListo(), 0);
      return;
    }

    this.peer = new Peer(PREFIJO + codigo);
    this.peer.on('open', () => alListo && alListo());
    this.peer.on('error', (err) => alError && alError(err));
    this.peer.on('disconnected', () => { try { this.peer.reconnect(); } catch (e) {} });
    this.peer.on('connection', (conn) => {
      conn.on('open', () => this.conexiones.set(conn.peer, conn));
      conn.on('data', (msg) => alMensaje(conn.peer, msg));
      const cerrar = () => { this.conexiones.delete(conn.peer); alSalir(conn.peer); };
      conn.on('close', cerrar);
      conn.on('error', cerrar);
    });
  }

  enviar(idConexion, msg) {
    const c = this.conexiones.get(idConexion);
    if (c) { try { c.send(msg); } catch (e) {} }
  }
}

// ---------- Lado móvil (mando) ----------
class RedMando {
  constructor(codigo, { alMensaje, alConectar, alCortar, alError }) {
    this.alMensaje = alMensaje;
    if (esLocal()) {
      this.id = 'tab-' + Math.random().toString(36).slice(2, 9);
      this.canal = new BroadcastChannel('doceuvas-' + codigo);
      this.canal.onmessage = (e) => { if (e.data.para === this.id) alMensaje(e.data.msg); };
      window.addEventListener('beforeunload', () => this.enviar({ t: 'adios' }));
      setTimeout(() => alConectar && alConectar(), 0);
      return;
    }
    this.peer = new Peer();
    this.peer.on('error', (err) => alError && alError(err));
    this.peer.on('open', () => {
      this.conn = this.peer.connect(PREFIJO + codigo, { reliable: true });
      this.conn.on('open', () => alConectar && alConectar());
      this.conn.on('data', (msg) => alMensaje(msg));
      this.conn.on('close', () => alCortar && alCortar());
      this.conn.on('error', () => alCortar && alCortar());
    });
  }

  enviar(msg) {
    if (this.canal) { this.canal.postMessage({ de: this.id, para: 'host', msg }); return; }
    if (this.conn && this.conn.open) this.conn.send(msg);
  }
}

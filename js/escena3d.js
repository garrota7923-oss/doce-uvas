// Escena 3D del tablero de Doce Uvas (Three.js).
// host.js sigue llevando la partida; aquí solo se dibuja: tablero reloj, casillas,
// personajes uva, dado, agujas, fuegos artificiales y cámara.
import * as THREE from 'three';

const W = 1280, H = 720;
const lienzo = document.getElementById('lienzo3d');
const render3d = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true });
render3d.setPixelRatio(Math.min(devicePixelRatio, 2));
render3d.setSize(W, H, false);
render3d.shadowMap.enabled = true;
render3d.shadowMap.type = THREE.PCFSoftShadowMap;
render3d.outputColorSpace = THREE.SRGBColorSpace;
render3d.toneMapping = THREE.ACESFilmicToneMapping;
render3d.toneMappingExposure = 1.1;

const P = window.PALETA;
const escena = new THREE.Scene();
escena.background = new THREE.Color(P.nocheProfunda);
escena.fog = new THREE.Fog(P.nocheProfunda, 26, 60);

const camara = new THREE.PerspectiveCamera(42, W / H, 0.1, 200);
const VISTA_GENERAL = { pos: new THREE.Vector3(0, 12.5, 11.5), mira: new THREE.Vector3(0, 0, 0.8) };
camara.position.copy(VISTA_GENERAL.pos);
const miraActual = VISTA_GENERAL.mira.clone();

// ---------- Luces ----------
escena.add(new THREE.HemisphereLight(0xb48cff, 0x2a1433, 1.1));
const sol = new THREE.DirectionalLight(0xffe2b0, 2.2);
sol.position.set(6, 14, 8);
sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048);
Object.assign(sol.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 });
escena.add(sol);
const luzRoja = new THREE.PointLight(0xff5468, 30, 30); luzRoja.position.set(-9, 5, -4); escena.add(luzRoja);
const luzTurquesa = new THREE.PointLight(0x3fe0c5, 25, 30); luzTurquesa.position.set(9, 5, -4); escena.add(luzTurquesa);

// ---------- Texturas a partir de los SVG del proyecto ----------
function texturaSVG(nombre, tam = 256, giro = Math.PI / 2) {
  const lienzoTex = document.createElement('canvas');
  lienzoTex.width = lienzoTex.height = tam;
  const tex = new THREE.CanvasTexture(lienzoTex);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.center.set(0.5, 0.5);
  tex.rotation = giro; // las tapas de los cilindros vienen giradas 90°
  const im = new Image();
  im.onload = () => { lienzoTex.getContext('2d').drawImage(im, 0, 0, tam, tam); tex.needsUpdate = true; };
  im.src = `img/${nombre}.svg`;
  return tex;
}

// ---------- Suelo con confeti ----------
const suelo = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: P.noche, roughness: 0.9 }));
suelo.rotation.x = -Math.PI / 2;
suelo.position.y = -0.35;
suelo.receiveShadow = true;
escena.add(suelo);
{
  const cols = [P.dorado, P.rojo, P.turquesa, P.lila, P.crema].map((c) => new THREE.Color(c));
  const n = 500;
  const conf = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.02, 0.09), new THREE.MeshStandardMaterial({ roughness: 0.5 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const r = 8.6 + Math.random() * 14, a = Math.random() * Math.PI * 2;
    e.set(0, Math.random() * 6, 0); q.setFromEuler(e);
    m.compose(new THREE.Vector3(Math.cos(a) * r, -0.33, Math.sin(a) * r), q, new THREE.Vector3(1, 1, 1));
    conf.setMatrixAt(i, m);
    conf.setColorAt(i, cols[i % cols.length]);
  }
  escena.add(conf);
}

// ---------- Tablero reloj ----------
const R_TABLERO = 7.5;
const R_CASILLA = (285 / 350) * R_TABLERO;
const tablero = new THREE.Group();
escena.add(tablero);
{
  const lateral = new THREE.MeshStandardMaterial({ color: P.dorado, metalness: 0.6, roughness: 0.3 });
  const tapa = new THREE.MeshStandardMaterial({ map: texturaSVG('tablero', 2048), roughness: 0.6 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R_TABLERO, R_TABLERO + 0.25, 0.6, 96), [lateral, tapa, lateral]);
  base.castShadow = true; base.receiveShadow = true;
  tablero.add(base);
  const peana = new THREE.Mesh(new THREE.CylinderGeometry(R_TABLERO + 0.7, R_TABLERO + 1.1, 0.3, 96), new THREE.MeshStandardMaterial({ color: P.nocheClara, roughness: 0.7 }));
  peana.position.y = -0.3; peana.receiveShadow = true;
  tablero.add(peana);
  // bombillas alrededor
  const bombilla = new THREE.SphereGeometry(0.09, 12, 8);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const col = [P.rojo, P.crema, P.turquesa][i % 3];
    const b = new THREE.Mesh(bombilla, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.2 }));
    b.position.set(Math.cos(a) * (R_TABLERO + 0.35), -0.05, Math.sin(a) * (R_TABLERO + 0.35));
    b.userData.fase = i;
    tablero.add(b);
  }
}
const ALTO_TAPA = 0.3;

function posCasilla3d(i) {
  const a = -Math.PI / 2 + (i / 24) * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a) * R_CASILLA, ALTO_TAPA, Math.sin(a) * R_CASILLA);
}

const casillas = [];
function crearCasillas(tipos) {
  const geo = new THREE.CylinderGeometry(0.55, 0.6, 0.2, 40);
  const lado = new THREE.MeshStandardMaterial({ color: P.tinta, roughness: 0.6 });
  tipos.forEach((tipo, i) => {
    const tapa = new THREE.MeshStandardMaterial({ map: texturaSVG('casilla-' + tipo), roughness: 0.45 });
    const c = new THREE.Mesh(geo, [lado, tapa, lado]);
    const p = posCasilla3d(i);
    c.position.set(p.x, ALTO_TAPA + 0.1, p.z);
    const s = tipo === 'doce' ? 1.3 : 1;
    c.scale.set(s, 1, s);
    c.castShadow = true; c.receiveShadow = true;
    tablero.add(c);
    casillas.push(c);
  });
}

// ---------- Agujas ----------
function aguja(largo, ancho, color) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(ancho, 0.08, largo), new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.4 }));
  m.position.z = -largo / 2;
  m.castShadow = true;
  g.add(m);
  const punta = new THREE.Mesh(new THREE.ConeGeometry(ancho * 1.1, ancho * 2, 4), m.material);
  punta.rotation.x = -Math.PI / 2; punta.position.z = -largo - ancho * 0.8;
  g.add(punta);
  g.position.y = ALTO_TAPA + 0.08;
  tablero.add(g);
  return g;
}
const agujaHora = aguja(2.6, 0.26, P.rojo);
const agujaMin = aguja(3.6, 0.14, P.morado);
agujaMin.position.y += 0.06;
{
  const eje = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 24), new THREE.MeshStandardMaterial({ color: P.dorado, metalness: 0.7, roughness: 0.25 }));
  eje.position.y = ALTO_TAPA + 0.12;
  tablero.add(eje);
}

// ---------- Personajes uva ----------
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.35, ...extra });
const ESFERA = new THREE.SphereGeometry(1, 32, 24);

function crearUva(arte, color) {
  const g = new THREE.Group();
  const cuerpo = new THREE.Group();
  g.add(cuerpo);
  const add = (geo, material, pos, escala, rot) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(...pos);
    if (escala) m.scale.set(...escala);
    if (rot) m.rotation.set(...rot);
    m.castShadow = true;
    cuerpo.add(m);
    return m;
  };
  add(ESFERA, mat(color), [0, 0.45, 0], [0.42, 0.44, 0.42]);
  // brillo
  add(ESFERA, mat('#ffffff', { transparent: true, opacity: 0.35 }), [-0.15, 0.65, 0.28], [0.09, 0.06, 0.05], [0, 0, 0.6]);
  // tallo y hoja
  add(new THREE.CylinderGeometry(0.035, 0.045, 0.22, 8), mat('#5a3a1a'), [0, 0.95, 0], null, [0, 0, 0.25]);
  add(ESFERA, mat(P.verdeHoja || '#3fae5a'), [0.14, 0.97, 0], [0.16, 0.04, 0.08], [0, 0, 0.5]);
  // ojos
  const blanco = mat('#ffffff'), negro = mat(P.tinta);
  for (const sx of [-1, 1]) {
    add(ESFERA, blanco, [sx * 0.14, 0.56, 0.34], [0.09, 0.11, 0.06]);
    add(ESFERA, negro, [sx * 0.14, 0.55, 0.39], [0.05, 0.065, 0.03]);
  }
  // boca sonriente
  add(new THREE.TorusGeometry(0.11, 0.025, 8, 20, Math.PI), negro, [0, 0.38, 0.38], null, [0, 0, Math.PI]);
  // mofletes
  for (const sx of [-1, 1]) add(ESFERA, mat('#ff9aa6', { transparent: true, opacity: 0.8 }), [sx * 0.27, 0.42, 0.29], [0.07, 0.045, 0.03]);
  // complemento de cada personaje
  if (arte === 'uva-roja') {
    add(new THREE.ConeGeometry(0.16, 0.42, 20), mat(P.dorado), [0.16, 0.98, -0.02], null, [0, 0, -0.35]);
    add(ESFERA, mat(P.crema), [0.24, 1.18, -0.02], [0.06, 0.06, 0.06]);
  } else if (arte === 'uva-dorada') {
    for (const sx of [-1, 1]) add(new THREE.ConeGeometry(0.1, 0.18, 12), mat(P.rojo), [sx * 0.1, 0.12, 0.3], null, [0, 0, sx * Math.PI / 2]);
    add(ESFERA, mat(P.rojoOscuro), [0, 0.12, 0.32], [0.05, 0.05, 0.05]);
  } else if (arte === 'uva-verde') {
    add(new THREE.BoxGeometry(0.62, 0.16, 0.1), mat(P.morado), [0, 0.56, 0.31], null, [0, 0, 0]);
  } else if (arte === 'uva-lila') {
    add(new THREE.CylinderGeometry(0.035, 0.05, 0.35, 10), mat(P.rojo), [0.05, 0.38, 0.55], null, [Math.PI / 2, 0, 0]);
    add(new THREE.TorusGeometry(0.07, 0.025, 8, 16, Math.PI * 1.5), mat(P.dorado), [0.05, 0.43, 0.74], null, [0, Math.PI / 2, 0]);
  }
  // aro de turno
  const aro = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 40), mat(P.dorado, { emissive: P.dorado, emissiveIntensity: 1 }));
  aro.rotation.x = Math.PI / 2;
  aro.position.y = 0.04;
  aro.visible = false;
  g.add(aro);
  g.userData = { cuerpo, aro };
  escena.add(g);
  return g;
}

// estado visual por jugador
const fichas = new Map(); // jugador -> {grupo, casilla, desde, hasta, t}
const OFFSETS = [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]];
function posFicha(j, i, casilla) {
  const p = posCasilla3d(casilla);
  const [ox, oz] = OFFSETS[i] || [0, 0];
  return new THREE.Vector3(p.x + ox, ALTO_TAPA + 0.2, p.z + oz);
}

// ---------- Dado ----------
const VALOR_CARA = [3, 4, 1, 6, 2, 5]; // +x, -x, +y, -y, +z, -z
const NORMALES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((v) => new THREE.Vector3(...v));
const dado = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  VALOR_CARA.map((v) => new THREE.MeshStandardMaterial({ map: texturaSVG('dado-' + v), roughness: 0.3 })),
);
dado.castShadow = true;
dado.visible = false;
escena.add(dado);
let dadoUltimo = null;
const dadoObjetivo = new THREE.Quaternion();
function objetivoDado(valor) {
  const k = VALOR_CARA.indexOf(valor);
  const q = new THREE.Quaternion().setFromUnitVectors(NORMALES[k], new THREE.Vector3(0, 1, 0));
  // girar un poco para que la cara mire a la cámara
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.5).multiply(q);
}

// ---------- Fuegos artificiales ----------
const fuegos = [];
function fuegoArtificial() {
  const n = 70;
  const pos = new Float32Array(n * 3);
  const vel = [];
  const centro = new THREE.Vector3((Math.random() - 0.5) * 30, 7 + Math.random() * 5, -10 - Math.random() * 8);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(3 + Math.random() * 1.5);
    vel.push(v);
    pos.set([centro.x, centro.y, centro.z], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const color = [P.dorado, P.rojo, P.turquesa, P.lila, P.crema][Math.floor(Math.random() * 5)];
  const puntos = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.25, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  escena.add(puntos);
  fuegos.push({ puntos, vel, vida: 0 });
}
function actualizarFuegos(dt) {
  for (let k = fuegos.length - 1; k >= 0; k--) {
    const f = fuegos[k];
    f.vida += dt;
    const arr = f.puntos.geometry.attributes.position.array;
    f.vel.forEach((v, i) => {
      v.y -= 2.5 * dt; v.multiplyScalar(1 - dt * 0.8);
      arr[i * 3] += v.x * dt; arr[i * 3 + 1] += v.y * dt; arr[i * 3 + 2] += v.z * dt;
    });
    f.puntos.geometry.attributes.position.needsUpdate = true;
    f.puntos.material.opacity = Math.max(0, 1 - f.vida / 2);
    if (f.vida > 2) { escena.remove(f.puntos); f.puntos.geometry.dispose(); f.puntos.material.dispose(); fuegos.splice(k, 1); }
  }
}
// estrellas
{
  const n = 600, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(80);
    v.y = Math.abs(v.y) * 0.8 + 5;
    pos.set([v.x, v.y, v.z], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  escena.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: P.crema, size: 0.35, fog: false })));
}

// ---------- Bucle ----------
let siguienteFuego = 0;
const tmp = new THREE.Vector3();

function render(J, t, dt) {
  if (!casillas.length) crearCasillas(window.CASILLAS);

  // personajes
  J.jugadores.forEach((j, i) => {
    let f = fichas.get(j);
    if (!f) {
      f = { grupo: crearUva(window.arteDe(j), j.color), casilla: j.pos, desde: null, t: 1 };
      f.grupo.position.copy(posFicha(j, i, j.pos));
      fichas.set(j, f);
    }
    const g = f.grupo;
    if (f.t >= 1 && f.casilla !== j.pos) {
      // saltito a la siguiente casilla (siempre hacia delante)
      f.desde = g.position.clone();
      f.casilla = (f.casilla + 1) % 24;
      f.t = 0;
    }
    if (f.t < 1) {
      f.t = Math.min(1, f.t + dt / 0.22);
      const hasta = posFicha(j, i, f.casilla);
      g.position.lerpVectors(f.desde, hasta, f.t);
      g.position.y += Math.sin(f.t * Math.PI) * 0.7;
    } else {
      g.position.copy(posFicha(j, i, f.casilla));
    }
    const activo = J.actual === j;
    g.userData.aro.visible = activo;
    g.userData.aro.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
    // botecito de espera
    const bote = activo ? Math.abs(Math.sin(t * 5)) * 0.25 : Math.abs(Math.sin(t * 2 + i)) * 0.05;
    g.userData.cuerpo.position.y = bote;
    g.userData.cuerpo.scale.set(1 + (activo ? 0.04 * Math.sin(t * 10) : 0), 1, 1);
    // mirar a la cámara
    tmp.set(camara.position.x, g.position.y, camara.position.z);
    g.lookAt(tmp);
  });

  // agujas: la de las horas marca la campanada
  agujaHora.rotation.y = -(Math.max(J.ronda, 0) / 12) * Math.PI * 2;
  agujaMin.rotation.y = -t * 0.5;

  // bombillas que parpadean
  tablero.children.forEach((c) => { if (c.userData.fase !== undefined) c.material.emissiveIntensity = 0.6 + 0.8 * (Math.sin(t * 4 + c.userData.fase) > 0.3 ? 1 : 0); });

  // dado
  const actual = J.actual && fichas.get(J.actual);
  if (J.dadoMostrado) {
    if (!dado.visible) { dado.visible = true; dado.scale.setScalar(0.01); }
    const base = actual ? actual.grupo.position : new THREE.Vector3();
    dado.position.set(base.x, base.y + 2.3 + Math.sin(t * 6) * 0.08, base.z);
    dado.scale.lerp(new THREE.Vector3(0.9, 0.9, 0.9), 1 - Math.exp(-dt * 10));
    if (J.dadoMostrado !== dadoUltimo) {
      dadoUltimo = J.dadoMostrado;
      dado.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 3, Math.random() * 3, Math.random() * 3)));
      dadoObjetivo.copy(objetivoDado(J.dadoMostrado));
    }
    dado.quaternion.slerp(dadoObjetivo, 1 - Math.exp(-dt * 9));
  } else if (dado.visible) {
    dado.scale.multiplyScalar(1 - Math.min(1, dt * 12));
    if (dado.scale.x < 0.05) { dado.visible = false; dadoUltimo = null; }
  }

  // cámara: sigue al jugador del turno, si no, vista general
  let destinoPos = VISTA_GENERAL.pos, destinoMira = VISTA_GENERAL.mira;
  if (actual && !J.cartel) {
    const p = actual.grupo.position;
    destinoMira = new THREE.Vector3(p.x * 0.85, 0.5, p.z * 0.85);
    destinoPos = new THREE.Vector3(p.x * 0.9, 7.5, p.z * 0.9 + 8.5);
  }
  const k = 1 - Math.exp(-dt * 2.2);
  camara.position.lerp(destinoPos, k);
  miraActual.lerp(destinoMira, k);
  camara.lookAt(miraActual);

  // fuegos artificiales
  siguienteFuego -= dt;
  if (siguienteFuego <= 0) { fuegoArtificial(); siguienteFuego = 0.5 + Math.random() * 1.2; }
  actualizarFuegos(dt);

  render3d.render(escena, camara);
}

function proyectar(j) {
  const f = fichas.get(j);
  if (!f) return null;
  const v = f.grupo.position.clone().add(new THREE.Vector3(0, 0.6, 0)).project(camara);
  return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
}

window.Escena3D = { listo: true, render, proyectar, lienzo };

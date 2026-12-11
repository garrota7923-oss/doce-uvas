// Arte SVG de Doce Uvas. Carga las imágenes de img/ y lee la paleta de css/paleta.css.
// Si una imagen no ha cargado, pintar() devuelve false y se usa el dibujo de respaldo.
const PALETA = (() => {
  const css = getComputedStyle(document.documentElement);
  const v = (n, def) => (css.getPropertyValue('--' + n).trim() || def);
  return {
    noche: v('noche', '#1a0f3d'), nocheProfunda: v('noche-profunda', '#0d0724'), nocheClara: v('noche-clara', '#2e1a66'),
    tinta: v('tinta', '#2a1433'), morado: v('morado', '#7b3fe4'), lila: v('lila', '#b48cff'),
    dorado: v('dorado', '#ffc23d'), doradoClaro: v('dorado-claro', '#ffe08a'), doradoOscuro: v('dorado-oscuro', '#c98a12'),
    crema: v('crema', '#fff4dc'), rojo: v('rojo', '#ff5468'), rojoOscuro: v('rojo-oscuro', '#b8213d'),
    verdeUva: v('verde-uva', '#8fe07a'), turquesa: v('turquesa', '#3fe0c5'), grisSuave: v('gris-suave', '#b9aee0'),
  };
})();

const ARTE = {};
[
  'fondo', 'tablero',
  'uva-roja', 'uva-dorada', 'uva-verde', 'uva-lila',
  'casilla-doce', 'casilla-uva', 'casilla-racimo', 'casilla-petardo', 'casilla-cotillon', 'casilla-campana',
  'dado-1', 'dado-2', 'dado-3', 'dado-4', 'dado-5', 'dado-6',
].forEach((n) => { const im = new Image(); im.src = `img/${n}.svg`; ARTE[n] = im; });

// Dibuja la imagen n centrada en (x, y) con ancho w y alto h (por defecto cuadrada).
function pintar(n, x, y, w, h = w) {
  const im = ARTE[n];
  if (!im || !im.complete || !im.naturalWidth) return false;
  g.drawImage(im, x - w / 2, y - h / 2, w, h);
  return true;
}

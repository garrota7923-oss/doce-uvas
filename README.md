# 🍇 Doce Uvas

Juego de fiesta de Nochevieja para 2 a 4 jugadores. La tele (o el portátil) muestra el tablero y cada jugador usa su **móvil como mando**, sin instalar nada.

## Cómo se juega

1. Abre la pantalla del juego en la tele o el ordenador: **https://garrota7923-oss.github.io/doce-uvas/**
2. Cada jugador escanea el código QR con el móvil (o entra en el enlace y pone el código de sala de 4 letras).
3. Si sois pocos, añade jugadores máquina. Elige el número de campanadas y pulsa **¡Empezar!**

El tablero es un reloj gigante. Cada campanada es una ronda: todos tiran el dado, avanzan y caen en casillas:

| Casilla | Efecto |
| --- | --- |
| **12** | Pasar por las doce da +2 uvas |
| **+1 / +3** | Uva o racimo |
| **-2** | Petardo: pierdes 2 uvas |
| **?** | Cotillón: evento sorpresa |
| **♪** | Campanazo: vuelves a tirar |

Después de cada campanada hay un minijuego (el 1º gana 3 uvas, el 2º 2 y el 3º 1):

- **¡Descorcha!**: aguanta la presión del cava sin que explote.
- **Lluvia de uvas**: atrapa uvas con tu cesta y esquiva petardos.
- **Petardo**: reflejos, pulsa justo cuando explote.
- **Brindis**: agita el móvil para llenar tu copa.
- **Lentejuelas**: memoriza la secuencia de colores.

En la última campanada llega la gran final, **Las doce campanadas**: cada uva que te comas al compás de las campanas suma una uva. Gana quien tenga más uvas al final.

## Técnica

- HTML, CSS y JavaScript sin compilar. Se publica tal cual con GitHub Pages.
- Los móviles se conectan directamente a la pantalla con [PeerJS](https://peerjs.com/) (WebRTC). Todos necesitan internet, aunque no estén en la misma wifi.
- Sonidos sintetizados con WebAudio.

### Probar en un solo ordenador

- `index.html?local=1`: la sala usa pestañas del mismo navegador en lugar de móviles (abre el enlace del mando en otra pestaña).
- `index.html?minijuego=lluvia`: juega solo un minijuego (`descorche`, `lluvia`, `petardo`, `brindis`, `lentejuelas`, `final`).
- `index.html?rondas=2`: partida con 2 campanadas.

Para servirlo en local: `python -m http.server 8000` y abre http://localhost:8000.

## Licencias

Código del juego: propio. Librerías incluidas en `lib/`: PeerJS (MIT) y qrcode-generator de Kazuhiko Arase (MIT).

Antes y después en carrusel con videos + dirección con número

- Dirección: ahora es "Av. Constitución 688, Del Viso". El link y el mapa de
  Google Maps usan la dirección completa (Del Viso, Pilar, CP B1669) para que
  el pin caiga en el número exacto (Ruta 26 a la altura de Domingo Matheu).
- "Antes y después" pasa a ser un carrusel automático de 3 pantallas con el
  mismo patrón (pieza grande a la izquierda + dos chicas a la derecha),
  intercalando fotos y videos:
  1. Fotos: volumen, extensiones, alisado.
  2. Video extensiones 55 cm, video plumas, foto pony tail.
  3. Video cristales y brillo, video extensiones adhesivas, tarjeta
     "¿Querés tu después?" que abre WhatsApp.
- Avanza solo; el puntito activo se llena como barra de progreso (en pantallas
  con video espera a que se vea). Se frena con el mouse encima, si un video
  tiene sonido, con el visor abierto, fuera de pantalla o con la pestaña oculta.
- Videos en silencio y en loop mientras se ven; al tocar uno suena solo ese.
  Las piezas verticales se ven enteras sobre un fondo difuminado de sí mismas.
- Celular: una pieza por vez con la siguiente asomando, swipe + avance automático.
- Videos y fotos optimizados con `scripts/generar-antes-despues.mjs`
  (originales en `_fuentes/antes-despues/`).

---

Hero: scroll fluido y más calidad en la secuencia

- Se acabó la traba al scrollear: antes cada frame se decodificaba en el momento
  de dibujarlo, en medio del scroll (~10 cuadros por segundo). Ahora:
  - los frames se bajan comprimidos en orden grueso → fino;
  - se decodifican fuera del hilo principal (`createImageBitmap`), solo los
    cercanos a la posición actual y hacia donde va el scroll (memoria acotada,
    también en celular); nunca se dibuja un frame sin decodificar;
  - el dibujo va en `requestAnimationFrame` con suavizado propio y fundido entre
    frames vecinos, así el movimiento es continuo;
  - el canvas usa la resolución justa (densidad de pantalla sin pasar la de la imagen).
  Resultado medido: ~60 cuadros por segundo en desktop y celular.
- Más calidad: frames desktop a webp q90 (8.5MB) y celular a q80 (13MB, antes q72).

---

El salón: fondo con 4 fotos que se van pasando

- La foto fija de fondo de "El salón" pasó a ser un carrusel de 4 fotos del
  local con fundido suave cada 3 segundos (y un zoom muy leve en cada foto).
- Desktop usa las fotos horizontales (`compu-N.webp`) y el celular (≤ 820px) las
  verticales (`celu-N.webp`); con `<picture>` cada dispositivo descarga solo las suyas.
- Mismo velo cálido en las dos versiones, apenas más marcado para que el texto
  se lea siempre sin apagar las fotos.
- Solo rota mientras la sección está en pantalla y la pestaña visible.
- Fotos optimizadas con `scripts/generar-salon.mjs` (originales en `_fuentes/salon/`).

---

Hero en alta calidad, colección de pelucas, sección El salón y pulido general

- Hero (image sequence):
  - Frames re-escalados con Lanczos3 + enfoque suave (`scripts/mejorar-hero.mjs`):
    desktop 1920x1080 (6.4MB), mobile 1080x1920 (10MB). El primer frame va a q94.
  - El canvas usa la densidad real de la pantalla (hasta 3x) y suavizado "high";
    antes se limitaba a 2x y el navegador estiraba la imagen en celulares 3x.
  - Mobile: la imagen ocupa toda la pantalla (modo cover) a opacidad completa,
    sin franjas arriba/abajo. El texto pasó a la parte de abajo para no tapar la cara.
  - El primer frame se precarga desde el `<head>`, se decodifica antes de dibujarse
    y el canvas se redibuja ante cualquier cambio real de tamaño (ResizeObserver).
- Nueva sección "Pelucas" (`src/js/pelucas.js`): foto destacada del showroom,
  tarjetas por modelo (en desktop cambian a la segunda vista al pasar el mouse),
  tarjeta "a medida", carrusel con snap en mobile y visor a pantalla completa
  (teclado, swipe). Cada tarjeta abre WhatsApp con el modelo ya escrito.
  Fotos optimizadas con `scripts/generar-pelucas.mjs` en `public/img/pelucas/`.
- Nueva sección "Cortinas & pony tails" (`src/js/cortinas.js`), entre Pelucas y
  Antes/Después: dos tarjetas de categoría (perchero de cortinas y pony tail puesto),
  grilla de tonos con filtro Todos / Cortinas / Pony tails, muestra de color por tono
  y "Consultar" por WhatsApp con el producto ya escrito. En mobile, carrusel con snap.
  Fotos optimizadas con `scripts/generar-cortinas.mjs` en `public/img/cortinas/`.
- El visor a pantalla completa pasó a `src/js/visor.js` y lo comparten Pelucas y Cortinas.
- Marquesina más chica (mismo estilo).
- Nueva sección "El salón": la foto del local queda fija de fondo y la sección
  pasa por encima (funciona también en iOS), con velo cálido y tarjeta translúcida.
- Pulido: marquesina de servicios, tarjetas de servicios con elevación, flechas
  animadas en botones, link activo en el header, entrada animada del título del hero.
- Fixes: el `<em>` del título de "Calidad" era marrón sobre marrón (invisible);
  la X del menú mobile quedaba detrás del panel.
- Nav: se agregan "El salón", "Pelucas" y "Cortinas"; debajo de 1200px pasa al menú hamburguesa.

Cómo probar: `npm run dev` y abrir http://localhost:3000 (también desde el
celular en la misma red, con la IP que muestra Vite).

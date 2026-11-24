/* ==========================================================================
   HERO — Canvas image sequence scrubbing
   Dos secuencias de fotogramas webp (generadas con scripts/mejorar-hero.mjs):
     - Desktop: 120 frames 1920x1080 en /seq/
     - Mobile:  120 frames 1080x1920 en /seq-mobile/
   La secuencia se elige por orientación (vertical → mobile).

   Para que el scroll nunca se trabe:
     1. Los frames se bajan como archivos comprimidos (Blob, ~16MB en total)
        en orden grueso → fino, así toda la secuencia tiene cobertura rápido.
     2. Se decodifican FUERA del hilo principal (createImageBitmap) y solo
        los que están cerca de la posición actual: una ventana acotada,
        así el celular no se queda sin memoria. Lo que sale de la ventana
        se libera (bitmap.close()).
     3. Nunca se dibuja un frame sin decodificar (eso era lo que trababa:
        el navegador lo decodificaba en el momento, en medio del scroll).
        Si el frame pedido todavía no está listo, se muestra el más cercano.
     4. El dibujo va en requestAnimationFrame con suavizado propio y
        FUNDIDO entre frames vecinos (posición fraccionaria), así el
        movimiento es continuo aunque la secuencia tenga 120 frames.
     5. El canvas usa la resolución justa: la densidad de pantalla, pero
        sin superar la de la imagen (pintar más píxeles no suma nitidez,
        solo trabajo de GPU).
   ========================================================================== */

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const CONFIGS = {
  desktop: { ruta: '/seq/', frames: 120, width: 1920, height: 1080, focal: 0.6, ventana: 28 },
  mobile: { ruta: '/seq-mobile/', frames: 120, width: 1080, height: 1920, focal: 0.5, ventana: 18 },
};

const MAX_DPR = 3;
const DESCARGAS_SIMULTANEAS = 6;
const DECODES_SIMULTANEOS = 3;
/* Suavizado del scrub: tiempo (ms) en el que se recorre ~63% de la
   distancia al frame pedido. Más alto = más "manteca", más bajo = más directo */
const SUAVIZADO_MS = 110;

const framePath = (config, i) =>
  `${config.ruta}frame_${String(i + 1).padStart(3, '0')}.webp`;

function pickKey() {
  return window.innerHeight > window.innerWidth ? 'mobile' : 'desktop';
}

/* Orden de descarga: 1 de cada 8, después de cada 4, de cada 2 y el resto */
function ordenDeCarga(total, cerca) {
  const orden = [];
  const visto = new Set();
  const add = (i) => {
    if (i >= 0 && i < total && !visto.has(i)) {
      visto.add(i);
      orden.push(i);
    }
  };
  add(0);
  add(cerca);
  for (let d = 1; d <= 6; d++) add(cerca + d);
  for (const paso of [8, 4, 2, 1]) {
    for (let i = 0; i < total; i += paso) add(i);
  }
  add(total - 1);
  return orden;
}

/* Decodifica un blob a algo dibujable, sin bloquear el hilo principal */
async function decodificar(blob) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(blob);
    } catch {
      /* navegador sin soporte de webp en createImageBitmap: sigue abajo */
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function liberar(frame) {
  if (frame && typeof frame.close === 'function') frame.close();
}

export function initHero() {
  const section = document.querySelector('#hero');
  if (!section) return;

  const stage = section.querySelector('.hero-stage');
  const canvas = section.querySelector('.hero-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  const intro = section.querySelector('.hero-intro');
  const outro = section.querySelector('.hero-outro');
  const hint = section.querySelector('.hero-hint');
  const progressFill = section.querySelector('.hero-progress-fill');

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Posición ---------- */
  let objetivo = 0; // frame (fraccionario) que pide el scroll
  let actual = 0; // frame (fraccionario) que se está mostrando

  /* ---------- Estado de la secuencia activa ---------- */
  function crearEstado(key) {
    const config = CONFIGS[key];
    return {
      key,
      config,
      blobs: new Array(config.frames).fill(null),
      frames: new Map(), // índice -> ImageBitmap | HTMLImageElement decodificado
      decodificando: new Set(),
      fallidos: new Set(),
      abort: new AbortController(),
      descargasActivas: 0,
      pedidos: new Set(),
      cola: [],
    };
  }

  let st = crearEstado(pickKey());

  function descartarEstado(viejo) {
    viejo.abort.abort();
    viejo.frames.forEach(liberar);
    viejo.frames.clear();
    viejo.blobs = [];
    viejo.cola = [];
  }

  /* ---------- Descarga ---------- */
  function bombearDescargas(s) {
    while (s === st && s.descargasActivas < DESCARGAS_SIMULTANEAS && s.cola.length) {
      const i = s.cola.shift();
      if (s.pedidos.has(i)) continue;
      s.pedidos.add(i);
      s.descargasActivas++;
      fetch(framePath(s.config, i), {
        signal: s.abort.signal,
        priority: i === 0 ? 'high' : 'auto',
      })
        .then((r) => {
          if (!r.ok) throw new Error(r.status);
          return r.blob();
        })
        .then((blob) => {
          if (s !== st) return;
          s.blobs[i] = blob;
          bombearDecodes();
        })
        .catch(() => {
          if (s === st) s.fallidos.add(i);
        })
        .finally(() => {
          s.descargasActivas--;
          bombearDescargas(s);
        });
    }
  }

  function arrancarDescargas(s) {
    const cerca = Math.round(objetivo);
    s.cola = ordenDeCarga(s.config.frames, cerca);
    bombearDescargas(s);
  }

  /* ---------- Decodificación por ventana ---------- */
  let direccion = 1;

  /* Índices que conviene tener decodificados, del más al menos urgente:
     el actual, los vecinos inmediatos y más hacia donde va el scroll */
  function ventanaDeseada(s) {
    const { frames: total, ventana } = s.config;
    const centro = Math.round(actual);
    const adelante = Math.ceil(ventana * 0.65);
    const atras = ventana - adelante;
    const lista = [centro];
    for (let d = 1; d <= adelante; d++) {
      lista.push(centro + d * direccion);
      if (d <= atras) lista.push(centro - d * direccion);
    }
    return lista.filter((i) => i >= 0 && i < total);
  }

  function bombearDecodes() {
    const s = st;
    if (s.decodificando.size >= DECODES_SIMULTANEOS) return;
    const deseados = ventanaDeseada(s);
    const mantener = new Set(deseados);
    mantener.add(0); // el primer frame siempre listo (volver arriba)

    /* liberar lo que quedó lejos */
    s.frames.forEach((f, i) => {
      if (!mantener.has(i)) {
        liberar(f);
        s.frames.delete(i);
      }
    });

    for (const i of [0, ...deseados]) {
      if (s.decodificando.size >= DECODES_SIMULTANEOS) break;
      if (s.frames.has(i) || s.decodificando.has(i) || !s.blobs[i]) continue;
      s.decodificando.add(i);
      decodificar(s.blobs[i])
        .then((f) => {
          if (s !== st) return liberar(f);
          /* si mientras decodificaba el scroll se fue lejos, no guardarlo */
          const sigueCerca = i === 0 || Math.abs(i - Math.round(actual)) <= s.config.ventana;
          if (!sigueCerca) return liberar(f);
          s.frames.set(i, f);
          if (i === 0) stage.classList.add('is-listo');
          sucio = true;
          despertar();
        })
        .catch(() => s.fallidos.add(i))
        .finally(() => {
          s.decodificando.delete(i);
          if (s === st) bombearDecodes();
        });
    }
  }

  /* Frame decodificado más cercano a i (-1 si no hay ninguno) */
  function masCercano(i) {
    if (st.frames.has(i)) return i;
    for (let d = 1; d < st.config.frames; d++) {
      if (st.frames.has(i - d)) return i - d;
      if (st.frames.has(i + d)) return i + d;
    }
    return -1;
  }

  /* ---------- Canvas ---------- */
  let cssW = 0;
  let cssH = 0;
  let geo = null; // geometría del "cover" en px de CSS

  function resizeCanvas() {
    cssW = stage.clientWidth;
    cssH = stage.clientHeight;
    if (!cssW || !cssH) return;
    const { width, height, focal } = st.config;
    const scale = Math.max(cssW / width, cssH / height);
    /* Densidad efectiva: la de la pantalla, sin pasar la de la imagen */
    const dprPantalla = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const dpr = Math.max(1, Math.min(dprPantalla, 1 / scale));
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const drawW = width * scale;
    const drawH = height * scale;
    let dx = cssW / 2 - focal * drawW;
    dx = Math.min(0, Math.max(cssW - drawW, dx));
    geo = { dx, dy: (cssH - drawH) / 2, drawW, drawH };
    sucio = true;
  }

  let ultimoDibujo = '';
  let sucio = true;

  function dibujar() {
    if (!geo) return;
    const total = st.config.frames;
    const pos = Math.max(0, Math.min(total - 1, actual));
    const a = Math.floor(pos);
    const b = Math.min(total - 1, a + 1);
    const t = pos - a;

    let capas;
    if (st.frames.has(a) && (t < 0.02 || !st.frames.has(b))) {
      capas = [[a, 1]];
    } else if (st.frames.has(a) && st.frames.has(b)) {
      /* fundido entre los dos frames vecinos: movimiento continuo */
      capas = t > 0.98 ? [[b, 1]] : [[a, 1], [b, t]];
    } else {
      const n = masCercano(Math.round(pos));
      if (n === -1) return;
      capas = [[n, 1]];
    }

    const clave = capas.map(([i, al]) => `${i}:${al.toFixed(3)}`).join('|');
    if (clave === ultimoDibujo && !sucio) return;
    ultimoDibujo = clave;
    sucio = false;

    const { dx, dy, drawW, drawH } = geo;
    for (const [i, alpha] of capas) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(st.frames.get(i), dx, dy, drawW, drawH);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- Bucle de render (solo mientras el hero está en pantalla) ---------- */
  let rafId = 0;
  let ultimoT = 0;
  let enPantalla = true;

  function tick(now) {
    rafId = 0;
    const dt = ultimoT ? Math.min(64, now - ultimoT) : 16;
    ultimoT = now;

    const diff = objetivo - actual;
    if (Math.abs(diff) < 0.004) {
      actual = objetivo;
    } else {
      actual += diff * (1 - Math.exp(-dt / SUAVIZADO_MS));
    }

    dibujar();
    if (diff !== 0) bombearDecodes();

    if (actual !== objetivo) {
      rafId = requestAnimationFrame(tick);
    } else {
      ultimoT = 0;
    }
  }

  function despertar() {
    if (!rafId && enPantalla) rafId = requestAnimationFrame(tick);
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => {
      enPantalla = e.isIntersecting;
      if (enPantalla) {
        sucio = true;
        despertar();
      }
    }).observe(stage);
  }

  /* ---------- Arranque ---------- */
  resizeCanvas();
  arrancarDescargas(st);

  /* ---------- Reduced motion: último frame estático, sin pin ---------- */
  if (reducedMotion) {
    section.classList.add('hero--static');
    objetivo = actual = st.config.frames - 1;
    st.cola = [st.config.frames - 1];
    if (hint) hint.remove();
    if (outro) outro.remove();
    return;
  }

  /* ---------- Resize / cambio de orientación ---------- */
  let resizeTimer;
  function onResize() {
    if (stage.clientWidth !== cssW || stage.clientHeight !== cssH) {
      resizeCanvas();
      despertar();
    }
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const nueva = pickKey();
      if (nueva !== st.key) {
        const viejo = st;
        st = crearEstado(nueva);
        descartarEstado(viejo);
        ultimoDibujo = '';
        resizeCanvas();
        arrancarDescargas(st);
      }
    }, 200);
  }
  if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(stage);
  window.addEventListener('resize', onResize);

  window.addEventListener('load', () => {
    resizeCanvas();
    despertar();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      resizeCanvas();
      despertar();
    }
  });

  /* ---------- Scroll → frame objetivo ---------- */
  let hintHidden = false;
  let primerUpdate = true;

  ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate(self) {
      const p = self.progress;
      const nuevo = p * (st.config.frames - 1);
      if (nuevo !== objetivo) direccion = nuevo > objetivo ? 1 : -1;
      objetivo = nuevo;
      /* al cargar a mitad del hero (recarga, "atrás") ir directo, sin recorrer */
      if (primerUpdate) {
        primerUpdate = false;
        actual = nuevo;
        arrancarDescargas(st);
      }
      despertar();

      progressFill.style.transform = `scaleX(${p})`;

      if (!hintHidden && p > 0.01) {
        hintHidden = true;
        gsap.to(hint, { autoAlpha: 0, y: 10, duration: 0.4 });
      } else if (hintHidden && p <= 0.01) {
        hintHidden = false;
        gsap.to(hint, { autoAlpha: 1, y: 0, duration: 0.4 });
      }

      // título: visible al inicio, fade + subida entre 15% y 35%
      const introP = gsap.utils.clamp(0, 1, (p - 0.15) / 0.2);
      intro.style.opacity = String(1 - introP);
      intro.style.transform = `translate3d(0, ${introP * -40}px, 0)`;
      intro.style.visibility = introP >= 1 ? 'hidden' : 'visible';

      // cierre: aparece en el último 15%
      const outroP = gsap.utils.clamp(0, 1, (p - 0.85) / 0.15);
      outro.style.opacity = String(outroP);
      outro.style.transform = `translate3d(0, ${(1 - outroP) * 30}px, 0)`;
      outro.style.visibility = outroP <= 0 ? 'hidden' : 'visible';
      outro.setAttribute('aria-hidden', outroP <= 0 ? 'true' : 'false');
    },
  });

  /* Entrada del título al cargar */
  gsap.from(intro.children, {
    opacity: 0,
    y: 28,
    duration: 1.1,
    ease: 'power3.out',
    stagger: 0.12,
    delay: 0.15,
    clearProps: 'transform',
  });

  /* Hint: rebote sutil */
  gsap.to(hint, { y: 6, duration: 0.9, repeat: -1, yoyo: true, ease: 'sine.inOut' });

  /* CTA: scroll suave a #servicios */
  section.querySelectorAll('.hero-cta').forEach((cta) => {
    cta.addEventListener('click', (e) => {
      e.preventDefault();
      const target = document.querySelector('#servicios');
      if (target) target.scrollIntoView({ behavior: 'smooth' });
    });
  });
}

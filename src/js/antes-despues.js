/* ==========================================================================
   ANTES Y DESPUÉS — carrusel automático de fotos y videos del salón
   - Desktop: cada diapositiva es una pieza grande + dos chicas a la derecha.
   - Celular (≤ 820px): cada pieza es su propia tarjeta (las diapositivas
     pasan a display: contents) y se desliza de a una.
   - Avanza solo; el puntito activo se va llenando y al completarse pasa.
     Se frena con el mouse encima, si un video tiene sonido, si el visor
     está abierto, si la sección no está en pantalla o la pestaña oculta.
   - Los videos van en silencio y en loop mientras se ven; al tocar uno se
     le activa el sonido (solo a ese) y tocarlo de nuevo lo silencia.
   - Las fotos abren el visor a pantalla completa.
   ========================================================================== */

import { createVisor } from './visor.js';

const FOTOS = [
  { full: '/img/antes-despues/extensiones.webp', caption: 'Extensiones' },
  { full: '/img/antes-despues/volumen.webp', caption: 'Se agregó volumen' },
  { full: '/img/antes-despues/alisado.webp', caption: 'Alisado' },
  { full: '/img/antes-despues/pony-tail.webp', caption: 'Pony tail' },
];

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const conMouse = window.matchMedia('(hover: hover) and (pointer: fine)');

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function initAntesDespues() {
  const seccion = document.querySelector('#antes-despues');
  const carrusel = seccion?.querySelector('.ad-carrusel');
  if (!carrusel) return;

  const pista = carrusel.querySelector('.ad-pista');
  const slides = [...pista.querySelectorAll('.ad-slide')];
  const puntosWrap = carrusel.querySelector('.ad-puntos');

  /* ---------- Fotos → visor ---------- */
  const abrirVisor = createVisor(FOTOS, 'Antes y después');
  const pausas = new Set();

  pista.querySelectorAll('[data-ad-foto]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pausas.add('visor');
      actualizarPausa();
      abrirVisor(Number(btn.dataset.adFoto));
    });
  });
  abrirVisor.dialog?.addEventListener('close', () => {
    pausas.delete('visor');
    actualizarPausa();
  });

  /* ---------- Videos ---------- */
  const videos = [...pista.querySelectorAll('.ad-video')].map((btn) => ({
    btn,
    video: btn.querySelector('video'),
    titulo: btn.dataset.titulo,
    enPista: false,
  }));
  let seccionVisible = false;

  const reproducir = (video) => {
    if (video.preload === 'none') video.preload = 'auto';
    const p = video.play();
    if (p && p.catch) p.catch(() => {});
  };

  function marcar(v, conSonido) {
    v.video.muted = !conSonido;
    v.btn.setAttribute('aria-pressed', String(conSonido));
    v.btn.setAttribute('aria-label', `${conSonido ? 'Silenciar' : 'Activar sonido'}: ${v.titulo}`);
    v.btn.classList.toggle('is-sonando', conSonido);
  }

  function sincronizarVideos() {
    videos.forEach((v) => {
      const debe = v.enPista && seccionVisible && !document.hidden;
      if (debe) {
        reproducir(v.video);
      } else {
        v.video.pause();
        if (!v.video.muted) marcar(v, false);
      }
    });
    if (!videos.some((v) => !v.video.muted)) pausas.delete('sonido');
    actualizarPausa();
  }

  videos.forEach((v) => {
    v.btn.addEventListener('click', () => {
      const activar = v.video.muted;
      videos.forEach((otro) => otro !== v && marcar(otro, false));
      marcar(v, activar);
      if (activar) {
        v.btn.classList.add('is-usado');
        reproducir(v.video);
        pausas.add('sonido');
      } else {
        pausas.delete('sonido');
      }
      actualizarPausa();
    });
  });

  /* ---------- Páginas (diapositivas en desktop, tarjetas en celular) ---------- */
  let paginas = [];
  let actual = 0;

  const esMobile = () => slides[0] && getComputedStyle(slides[0]).display === 'contents';

  function duracionDe(pagina) {
    const durs = [...pagina.querySelectorAll('video')].map((v) => {
      const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Number(v.dataset.dur);
      return d || 8;
    });
    if (!durs.length) return esMobile() ? 5 : 7;
    return clamp(Math.max(...durs), esMobile() ? 6 : 8, 13);
  }

  function armarPaginas() {
    paginas = esMobile() ? [...pista.querySelectorAll('.ad-foto')] : slides;
    puntosWrap.innerHTML = '';
    paginas.forEach((_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ad-punto';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-label', `Ir a ${i + 1} de ${paginas.length}`);
      b.innerHTML = '<span class="ad-punto-barra"></span>';
      b.addEventListener('click', () => irA(i));
      puntosWrap.appendChild(b);
    });
    actual = clamp(actual, 0, paginas.length - 1);
    marcarPunto(true);
  }

  function centroDe(p) {
    return p.offsetLeft + p.offsetWidth / 2 - pista.clientWidth / 2;
  }

  function irA(i, suave = true) {
    const n = paginas.length;
    const destino = ((i % n) + n) % n;
    pista.scrollTo({ left: centroDe(paginas[destino]), behavior: suave && !reducedMotion ? 'smooth' : 'auto' });
    setActual(destino);
  }

  function marcarPunto(reiniciar) {
    [...puntosWrap.children].forEach((b, i) => {
      const activo = i === actual;
      b.classList.toggle('is-activo', activo);
      b.setAttribute('aria-selected', String(activo));
      if (activo && reiniciar) {
        b.style.setProperty('--dur', `${duracionDe(paginas[i])}s`);
        /* reinicia la animación de la barra */
        b.classList.remove('is-corriendo');
        void b.offsetWidth;
        if (!reducedMotion) b.classList.add('is-corriendo');
      } else if (!activo) {
        b.classList.remove('is-corriendo');
      }
    });
  }

  function setActual(i) {
    if (i === actual) return;
    actual = i;
    marcarPunto(true);
  }

  /* Avance automático: cuando la barra del punto activo se completa */
  puntosWrap.addEventListener('animationend', (e) => {
    if (e.target.closest('.ad-punto')?.classList.contains('is-activo')) irA(actual + 1);
  });

  function actualizarPausa() {
    carrusel.classList.toggle('is-pausado', pausas.size > 0);
  }

  /* Índice actual según el scroll (swipe, rueda, teclado) */
  let raf = 0;
  pista.addEventListener(
    'scroll',
    () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const centro = pista.scrollLeft;
        let mejor = 0;
        let dist = Infinity;
        paginas.forEach((p, i) => {
          const d = Math.abs(centroDe(p) - centro);
          if (d < dist) {
            dist = d;
            mejor = i;
          }
        });
        setActual(mejor);
      });
    },
    { passive: true }
  );

  carrusel.querySelector('.ad-prev').addEventListener('click', () => irA(actual - 1));
  carrusel.querySelector('.ad-next').addEventListener('click', () => irA(actual + 1));

  /* Pausas por interacción */
  carrusel.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse' && conMouse.matches) {
      pausas.add('hover');
      actualizarPausa();
    }
  });
  carrusel.addEventListener('pointerleave', () => {
    pausas.delete('hover');
    actualizarPausa();
  });
  pista.addEventListener(
    'touchstart',
    () => {
      pausas.add('toque');
      actualizarPausa();
    },
    { passive: true }
  );
  pista.addEventListener('touchend', () => {
    pausas.delete('toque');
    actualizarPausa();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pausas.add('oculto');
    else pausas.delete('oculto');
    sincronizarVideos();
  });

  /* Recalcular al cruzar el corte celular/desktop */
  window.matchMedia('(max-width: 820px)').addEventListener('change', () => {
    armarPaginas();
    irA(actual, false);
  });

  armarPaginas();

  if (!('IntersectionObserver' in window)) {
    videos.forEach((v) => (v.enPista = true));
    seccionVisible = true;
    sincronizarVideos();
    return;
  }

  /* Qué videos se ven dentro del carrusel */
  const ioPista = new IntersectionObserver(
    (entradas) => {
      entradas.forEach((e) => {
        const v = videos.find((x) => x.btn === e.target);
        if (v) v.enPista = e.isIntersecting;
      });
      sincronizarVideos();
    },
    { root: pista, threshold: 0.6 }
  );
  videos.forEach((v) => ioPista.observe(v.btn));

  /* La sección está en pantalla */
  const ioSeccion = new IntersectionObserver(
    ([e]) => {
      seccionVisible = e.isIntersecting;
      if (seccionVisible) pausas.delete('fuera');
      else pausas.add('fuera');
      sincronizarVideos();
    },
    { threshold: 0.25 }
  );
  ioSeccion.observe(carrusel);
}

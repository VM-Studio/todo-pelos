/* ==========================================================================
   SECCIONES — Servicios / Antes y Después / Calidad
   Animaciones de entrada
   ========================================================================== */

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const reducedMotion = window.matchMedia(
  '(prefers-reduced-motion: reduce)'
).matches;

/* ---------- Animaciones de entrada (fade + subida, una sola vez) ---------- */
function initReveals() {
  if (reducedMotion) return;

  const groups = [
    ['#quienes-somos .section-head', '#quienes-somos .quienes-somos-item', '#quienes-somos .quienes-somos-cierre', '#quienes-somos .quienes-somos-firma'],
    ['#salon .salon-card'],
    ['#servicios .section-head', '#servicios .servicio', '#servicios .servicios-cta-wrap'],
    ['#instagram .section-head', '#instagram .ig-reel', '#instagram .ig-cta-wrap'],
    ['#antes-despues .section-head', '#antes-despues .ad-carrusel', '#antes-despues .comparador-caption'],
    ['#calidad .section-head', '#calidad .calidad-item', '#calidad .calidad-cierre'],
  ];

  groups.forEach((selectors) => {
    const els = selectors.flatMap((s) => gsap.utils.toArray(s));
    if (!els.length) return;
    gsap.from(els, {
      opacity: 0,
      y: 40,
      duration: 0.9,
      ease: 'power2.out',
      stagger: 0.12,
      /* sin transform inline al terminar: si no, pisa los hover con translate */
      clearProps: 'transform',
      scrollTrigger: {
        trigger: els[0],
        start: 'top 80%',
        once: true,
      },
    });
  });
}

/* ---------- El salón: leve zoom-out de las fotos fijas mientras se las recorre ---------- */
function initSalon() {
  const slides = document.querySelector('.salon-slides');
  if (!slides || reducedMotion) return;
  gsap.fromTo(
    slides,
    { scale: 1.14 },
    {
      scale: 1,
      ease: 'none',
      scrollTrigger: {
        trigger: '#salon',
        start: 'top bottom',
        end: 'bottom top',
        scrub: true,
      },
    }
  );
}

/* ---------- El salón: las fotos de fondo se van pasando cada 3 s ----------
   Solo rota mientras la sección está en pantalla y la pestaña visible, así
   al llegar siempre se ve un fundido completo y no se gasta batería. */
const SALON_INTERVALO = 3000;

function initSalonSlides() {
  const slides = gsap.utils.toArray('.salon-slide');
  const seccion = document.querySelector('#salon');
  if (slides.length < 2 || !seccion) return;

  let actual = 0;
  let timer = null;
  let enPantalla = false;

  const siguiente = () => {
    const prox = (actual + 1) % slides.length;
    const img = slides[prox].querySelector('img');
    /* mostrar la próxima recién cuando está decodificada (sin parpadeo) */
    const listo = img && img.decode ? img.decode().catch(() => {}) : Promise.resolve();
    listo.then(() => {
      slides[actual].classList.remove('is-activa');
      slides[prox].classList.add('is-activa');
      actual = prox;
    });
  };

  const arrancar = () => {
    if (timer || !enPantalla || document.hidden) return;
    timer = setInterval(siguiente, SALON_INTERVALO);
  };
  const parar = () => {
    clearInterval(timer);
    timer = null;
  };

  new IntersectionObserver(
    ([entry]) => {
      enPantalla = entry.isIntersecting;
      enPantalla ? arrancar() : parar();
    },
    { threshold: 0.05 }
  ).observe(seccion);

  document.addEventListener('visibilitychange', () => {
    document.hidden ? parar() : arrancar();
  });
}

export function initSections() {
  initReveals();
  initSalon();
  initSalonSlides();
  /* El contenido nuevo cambia las alturas: recalcular triggers del hero */
  ScrollTrigger.refresh();
}
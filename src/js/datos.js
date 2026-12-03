/* ==========================================================================
   DATOS DE LA MARCA — editá acá y se actualiza toda la página
   ========================================================================== */

export const DATOS = {
  nombre: 'Todo Pelos',
  tagline: 'Hair & Beauty Salon',
  whatsapp: '5491112345678', // [NUMERO CON CODIGO DE PAIS]
  direccion: 'Av. Constitución 688, Del Viso',
  horarios: 'Lunes a viernes de 9 a 18hs',
  instagram: 'todo.pelos', // sin @
  // Dirección completa (con localidad, partido y CP) para que Google Maps
  // marque el número exacto y no solo la avenida.
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent('Av. Constitución 688, B1669 Del Viso, Pilar, Provincia de Buenos Aires, Argentina'),
  mapsEmbedUrl:
    'https://www.google.com/maps?q=' +
    encodeURIComponent('Av. Constitución 688, B1669 Del Viso, Pilar, Provincia de Buenos Aires, Argentina') +
    '&z=17&output=embed',
};

export const MENSAJE_WHATSAPP = 'Hola! Quiero reservar un turno';

export const waLink = (mensaje = MENSAJE_WHATSAPP) =>
  `https://wa.me/${DATOS.whatsapp}?text=${encodeURIComponent(mensaje)}`;

/* Número formateado para mostrar: +54 9 11 1234-5678 (aproximado) */
export const whatsappFormateado = () => {
  const n = DATOS.whatsapp;
  if (!/^\d{10,15}$/.test(n)) return n;
  return `+${n.slice(0, 2)} ${n.slice(2, 3)} ${n.slice(3, 5)} ${n.slice(5, 9)}-${n.slice(9)}`;
};

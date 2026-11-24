/* Optimiza las fotos del fondo de "El salón" (_fuentes/salon/) a webp.
     - compuN.png -> img/salon/compu-N.webp  1920 de ancho (desktop)
     - celuN.png  -> img/salon/celu-N.webp   1080 de ancho (celular)
   Uso: node scripts/generar-salon.mjs */
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const SRC = '_fuentes/salon';
const OUT = 'public/img/salon';
mkdirSync(OUT, { recursive: true });

for (let n = 1; n <= 4; n++) {
  await sharp(`${SRC}/compu${n}.png`)
    .resize({ width: 1920, kernel: 'lanczos3' })
    .sharpen({ sigma: 0.5, m1: 0.3, m2: 1.2 })
    .webp({ quality: n === 1 ? 86 : 82, effort: 6 })
    .toFile(`${OUT}/compu-${n}.webp`);

  await sharp(`${SRC}/celu${n}.png`)
    .resize({ width: 1080, kernel: 'lanczos3' })
    .sharpen({ sigma: 0.5, m1: 0.3, m2: 1.2 })
    .webp({ quality: n === 1 ? 86 : 82, effort: 6 })
    .toFile(`${OUT}/celu-${n}.webp`);
}
console.log('salon OK');

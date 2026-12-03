/* Prepara los videos y fotos nuevos del carrusel "Antes y después".
   Originales en _fuentes/antes-despues/ (fuera de git).
     - video-*.mp4  -> public/img/antes-despues/<nombre>.mp4   (H.264 + AAC, faststart)
                    -> public/img/antes-despues/<nombre>.webp  (póster: primer cuadro nítido)
     - foto-*.jpeg  -> public/img/antes-despues/<nombre>.webp
   Uso: node scripts/generar-antes-despues.mjs  (necesita ffmpeg en el PATH) */
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';

const SRC = '_fuentes/antes-despues';
const OUT = 'public/img/antes-despues';
mkdirSync(OUT, { recursive: true });

const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);

for (const archivo of readdirSync(SRC)) {
  const nombre = archivo.replace(/^(video|foto)-/, '').replace(/\.[^.]+$/, '');
  const entrada = `${SRC}/${archivo}`;

  if (archivo.startsWith('video-')) {
    ffmpeg(
      '-i', entrada,
      '-map', '0:v:0', '-map', '0:a:0?',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-profile:v', 'high',
      '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:a', 'aac', '-b:a', '96k',
      '-movflags', '+faststart',
      `${OUT}/${nombre}.mp4`
    );
    const tmp = `${OUT}/${nombre}.tmp.png`;
    ffmpeg('-ss', '0.3', '-i', entrada, '-frames:v', '1', tmp);
    await sharp(tmp).webp({ quality: 80, effort: 6 }).toFile(`${OUT}/${nombre}.webp`);
    rmSync(tmp);
  } else {
    /* trim: saca el marco blanco del collage */
    await sharp(entrada)
      .trim({ background: '#ffffff', threshold: 30 })
      .resize({ width: 1080, withoutEnlargement: true, kernel: 'lanczos3' })
      .webp({ quality: 84, effort: 6 })
      .toFile(`${OUT}/${nombre}.webp`);
  }
  console.log('ok', nombre);
}

// Genera los iconos y las pantallas de arranque de la PWA a partir del logo de Pulso.
// Uso: node scripts/generate-pwa-assets.mjs   (los PNG resultantes se suben al repositorio)
// Usa sharp, que ya viene instalado con Next.js.
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const BG = "#17212B";

/** Marca de Pulso (línea de pulso + cuatro puntos con los colores de cada sección) en una caja de 512. */
const MARK = `
  <polyline points="72,280 168,280 204,196 252,352 300,148 340,280 440,280"
    fill="none" stroke="#FFFFFF" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="108" cy="380" r="16" fill="#2A46D6"/>
  <circle cx="204" cy="412" r="16" fill="#0B8486"/>
  <circle cx="308" cy="412" r="16" fill="#3B8A34"/>
  <circle cx="404" cy="380" r="16" fill="#7546C9"/>`;

/** Icono cuadrado con la marca escalada (scale < 1 deja margen para iconos "maskable"). */
function iconSvg(scale = 1) {
  const offset = (512 * (1 - scale)) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${BG}"/>
  <g transform="translate(${offset} ${offset}) scale(${scale})">${MARK}</g>
</svg>`;
}

/** Pantalla de arranque: fondo de marca y la marca centrada. */
function splashSvg(w, h) {
  const size = Math.round(Math.min(w, h) * 0.42);
  const x = (w - size) / 2;
  const y = (h - size) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${BG}"/>
  <g transform="translate(${x} ${y}) scale(${size / 512})">${MARK}</g>
</svg>`;
}

// iPhone en vertical: puntos CSS (ancho × alto) y densidad. Lista compartida con src/app/layout.tsx.
const { SPLASH_SCREENS } = await import("../src/lib/pwa/splash-screens.mjs");

async function png(svg, size, out) {
  await sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toFile(out);
}

await mkdir("public/icons", { recursive: true });
await mkdir("public/splash", { recursive: true });

await writeFile("public/icons/icon.svg", iconSvg(1) + "\n");
await png(iconSvg(1), 192, "public/icons/icon-192.png");
await png(iconSvg(1), 512, "public/icons/icon-512.png");
// Android recorta los iconos "maskable" en círculo: la marca ocupa el 80 % central.
await png(iconSvg(0.78), 512, "public/icons/icon-maskable-512.png");
// iOS no admite transparencia en el icono de la pantalla de inicio: fondo opaco.
await png(iconSvg(1), 180, "public/icons/apple-touch-icon.png");

for (const s of SPLASH_SCREENS) {
  const w = s.width * s.ratio;
  const h = s.height * s.ratio;
  await sharp(Buffer.from(splashSvg(w, h))).png({ compressionLevel: 9 }).toFile(`public/splash/${s.file}`);
}

console.log(`Iconos y ${SPLASH_SCREENS.length} pantallas de arranque generados.`);

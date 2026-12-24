/** Rasterises the logo into the icons used by browsers and home screens. */
import { chromium } from '@playwright/test';

const out = new URL('../public/icons/', import.meta.url).pathname;

/** `scale` is the share of the tile covered by the 32-unit mark. */
const svg = ({ size, scale, radius, tile }) => {
  const inner = size * scale;
  const offset = (size - inner) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
    ${tile ? `<rect width="${size}" height="${size}" rx="${size * radius}" fill="#ffffff"/>` : ''}
    <svg x="${offset}" y="${offset}" width="${inner}" height="${inner}" viewBox="0 0 32 32" fill="none">
      <path d="M14 6.6a10.4 10.4 0 1 0 11.4 11.4" stroke="#17171a" stroke-width="4.2" stroke-linecap="round"/>
      <rect x="18.2" y="3.6" width="10.2" height="10.2" rx="3.2" fill="#3478f6"/>
    </svg>
  </svg>`;
};

const ICONS = {
  'icon-32.png': { size: 32, scale: 1, radius: 0, tile: false },
  'apple-touch-icon.png': { size: 180, scale: 0.66, radius: 0, tile: true },
  'icon-192.png': { size: 192, scale: 0.7, radius: 0.22, tile: true },
  'icon-512.png': { size: 512, scale: 0.7, radius: 0.22, tile: true },
  // Launchers crop maskable icons to a circle, so the mark stays in the central 80%.
  'icon-maskable-512.png': { size: 512, scale: 0.54, radius: 0, tile: true },
};

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, options] of Object.entries(ICONS)) {
  await page.setViewportSize({ width: options.size, height: options.size });
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${svg(options)}`);
  await page.screenshot({ path: out + name, omitBackground: true });
}
await browser.close();
console.log(Object.keys(ICONS).join(', '));

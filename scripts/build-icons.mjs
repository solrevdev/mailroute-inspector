// Renders the toolbar and store icons from the SVG sources with rsvg-convert.
// Run with `npm run icons` after editing src/assets/*.svg; the PNGs are committed.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const outDir = resolve(root, 'public/icons');
mkdirSync(outDir, { recursive: true });

// The full mark turns to mush at 16px, so that size uses the simplified source.
const sources = {
  16: 'src/assets/icon-small.svg',
  32: 'src/assets/icon.svg',
  48: 'src/assets/icon.svg',
  128: 'src/assets/icon.svg',
};

try {
  execFileSync('rsvg-convert', ['--version'], { stdio: 'ignore' });
} catch {
  console.error('rsvg-convert not found. On macOS: brew install librsvg');
  process.exit(1);
}

for (const [size, src] of Object.entries(sources)) {
  const out = resolve(outDir, `icon-${size}.png`);
  execFileSync('rsvg-convert', [
    '--width', size,
    '--height', size,
    '--keep-aspect-ratio',
    '--format', 'png',
    '--output', out,
    resolve(root, src),
  ]);
  console.log(`wrote public/icons/icon-${size}.png`);
}

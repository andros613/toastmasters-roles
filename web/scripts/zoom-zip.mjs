// Zips the logo-free Zoom backgrounds (../zoom-backgrounds/no-logo/*.png) into public/downloads/
// so the site can offer them as one download. Runs at the start of every dev and build.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync } from 'fflate';

export const ZOOM_ZIP = 'downloads/toastmasters-timer_zoom-backgrounds.zip';
const EXPECTED = ['green.png', 'overtime.png', 'red.png', 'yellow.png'];

export function writeZoomZip(webDir) {
  const src = join(webDir, '..', 'zoom-backgrounds', 'no-logo');
  const found = readdirSync(src).filter((f) => f.endsWith('.png')).sort();
  if (found.join() !== EXPECTED.join()) {
    throw new Error(`Expected ${EXPECTED.join(', ')} in ${src}, found: ${found.join(', ') || 'nothing'}`);
  }
  // PNGs are already compressed, so store them as-is (level 0). mtime is fixed so the zip is reproducible.
  const zip = zipSync(Object.fromEntries(found.map((f) => [f, [readFileSync(join(src, f)), { level: 0, mtime: new Date('2026-01-01') }]])));
  const out = join(webDir, 'public', ZOOM_ZIP);
  mkdirSync(join(out, '..'), { recursive: true });
  writeFileSync(out, zip);
}

/** Astro integration: build the zip before dev/build copies public/. */
export function zoomZip() {
  return {
    name: 'zoom-zip',
    hooks: { 'astro:config:setup': ({ config }) => writeZoomZip(new URL('.', config.root).pathname) },
  };
}

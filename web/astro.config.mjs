// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import { zoomZip } from './scripts/zoom-zip.mjs';

export default defineConfig({
  site: 'https://andros613.com',
  base: '/toastmasters-roles/',
  output: 'static',
  integrations: [react(), zoomZip()],
});

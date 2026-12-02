// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  site: 'https://andros613.com',
  base: '/toastmasters-timer/',
  output: 'static',
  integrations: [react()],
});

// Static Astro build for bulkhead.studio (Cloudflare Workers Static Assets).
// INVARIANT: no inline script or style in the output, so the strict CSP holds without 'unsafe-inline'.
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://bulkhead.studio',
  output: 'static',
  trailingSlash: 'never',
  compressHTML: true,
  build: {
    format: 'directory',
    inlineStylesheets: 'never',
  },
  vite: {
    build: {
      assetsInlineLimit: 0,
    },
  },
});

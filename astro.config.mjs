// Static Astro build configuration for bulkhead.studio (Cloudflare Workers Static Assets).
// INVARIANT: Pure static output with external stylesheets so strict CSP works without 'unsafe-inline'.
// WHY: Zero runtime framework bloat, instant edge TTFB, and zero external requests.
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

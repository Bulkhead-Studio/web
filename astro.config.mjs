// Static Astro build for bulkhead.studio (Cloudflare Workers Static Assets).
// INVARIANT: no inline script or style in the output, so the strict CSP holds without 'unsafe-inline'.
// WHY the plugin: shaders are imported as text, and minifiers do not look inside strings. It drops their comments and indents.
import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';

const leanShaders = {
  name: 'lean-shaders',
  enforce: 'pre',
  load(id) {
    if (!id.endsWith('.glsl?raw')) return null;
    const source = readFileSync(id.slice(0, -'?raw'.length), 'utf8');
    return `export default ${JSON.stringify(source.replace(/\/\/.*$/gm, '').replace(/^\s+|\s+$/gm, ''))}`;
  },
};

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
    plugins: [leanShaders],
    build: {
      assetsInlineLimit: 0,
    },
  },
});

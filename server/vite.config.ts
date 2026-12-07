// The production server's bundle: `npm run build:server` writes server/dist/serve.mjs, which `npm start` runs.

import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  build: {
    ssr: `${here}serve.ts`,
    outDir: `${here}dist`,
    emptyOutDir: true,
    target: 'node22',
    rollupOptions: { output: { entryFileNames: 'serve.mjs' } }
  }
});

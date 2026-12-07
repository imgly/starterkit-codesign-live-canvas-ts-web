import { fileURLToPath } from 'node:url';

import { defineConfig, loadEnv } from 'vite';

import { checkLicenceEnv } from './shared/vite/licence.js';

import { backendPlugin } from './server/vite-plugin.js';
import { mapTiles } from './vite/map-tiles.js';

const here = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => {
  // Every variable, prefixed or not; only VITE_* ever reach the page.
  const env = loadEnv(mode, here, '');
  checkLicenceEnv(env);
  return {
    base: './',
    plugins: [
      mapTiles({ cacheDir: `${here}.cache/natural-earth` }),
      // The backend's routes on this origin, as serve.ts answers them in production.
      backendPlugin(env)
    ],
    build: { target: 'es2022' },
    server: {
      port: 5199,
      watch: { ignored: ['**/server/dist/**', '**/.cache/**'] }
    }
  };
});

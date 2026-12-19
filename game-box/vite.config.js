import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Each game is its own page, so games never interfere with each other.
// BASE_PATH is set by the deploy workflow (e.g. /personal-coding/); locally it's /.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  build: {
    rollupOptions: {
      input: {
        home: resolve(import.meta.dirname, 'index.html'),
        globe: resolve(import.meta.dirname, 'globe/index.html'),
        crossword: resolve(import.meta.dirname, 'crossword/index.html'),
      },
    },
  },
  test: { environment: 'node' },
});

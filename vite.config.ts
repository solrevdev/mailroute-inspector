import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// The built extension lives in dist/. Load that folder with "Load unpacked".
export default defineConfig({
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // MV3 forbids remote code; keep everything bundled and readable for store review.
    minify: false,
    sourcemap: false,
    target: 'chrome120',
    modulePreload: false,
    rollupOptions: {
      input: {
        popup: resolve(import.meta.dirname, 'src/popup/popup.html'),
      },
    },
  },
});

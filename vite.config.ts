import { defineConfig } from 'vite';

// Relative paths, so the build works at any address, including GitHub Pages.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 900 },
});

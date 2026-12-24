import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Names the one-file build so it is easy to recognise in a downloads folder. */
const name: Plugin = {
  name: 'offline-name',
  enforce: 'post',
  generateBundle(_, files) {
    const page = files['index.html'];
    if (page) page.fileName = 'Wilderness-Trail.html';
  },
};

export default defineConfig(({ mode }) => mode === 'offline'
  // Everything inside one page, which opens with a double-click and needs no internet.
  ? {
    base: './',
    plugins: [viteSingleFile(), name],
    build: { target: 'es2023', outDir: 'offline', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000 },
  }
  // Relative paths, so the build works at any address, including GitHub Pages.
  : { base: './', build: { chunkSizeWarningLimit: 900, target: 'es2023' } });

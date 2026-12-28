import { defineConfig } from 'vite';
import { extensions, classicEmberSupport, ember } from '@embroider/vite';
import { babel } from '@rollup/plugin-babel';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

// The browser tests replace rs.js, see acceptance/rs-stub/README.md.
const stub = fileURLToPath(new URL('./acceptance/rs-stub/index.mjs', import.meta.url));

export default defineConfig(({ mode }) => {
  return {
    // The tests run a server with and one without the stand-in, which must not share prepared files.
    cacheDir: process.env.RS_STUB ? 'node_modules/.vite-rs-stub' : undefined,
    resolve: {
      alias: process.env.RS_STUB ? [{ find: /^remotestoragejs$/, replacement: stub }] : [],
    },
    build: {
      outDir: mode === 'production' ? 'release' : 'dist',
    },
    plugins: [
      classicEmberSupport(),
      ember(),
      babel({
        babelHelpers: 'runtime',
        extensions,
      }),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'inline',
        manifest: false,
        workbox: {
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,png,svg,woff,ttf,eot,ico,json}'],
        },
      }),
    ],
  };
});
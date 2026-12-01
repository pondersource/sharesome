import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { extensions, classicEmberSupport, ember } from '@embroider/vite';
import { babel } from '@rollup/plugin-babel';
import { VitePWA } from 'vite-plugin-pwa';

const atomicService = fileURLToPath(new URL('./drive/storage-service.js', import.meta.url));

function assetData(path) {
  const types = {
    '.eot': 'application/vnd.ms-fontobject',
    '.svg': 'image/svg+xml',
    '.ttf': 'font/ttf',
    '.woff': 'font/woff',
  };
  const mime = types[extname(path)];
  return `data:${mime};base64,${readFileSync(new URL('./public' + path, import.meta.url)).toString('base64')}`;
}

function atomicBundle() {
  return {
    name: 'sharesome-atomic-bundle',
    enforce: 'pre',
    transform(_code, id) {
      if (id.endsWith('/app/services/remotestorage.js')) {
        return `export { default } from ${JSON.stringify(atomicService)};`;
      }
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const css = Object.values(bundle)
          .filter(asset => asset.type === 'asset' && asset.fileName.endsWith('.css'))
          .map(asset => String(asset.source))
          .join('\n')
          .replace(/\/assets\/(?:fonts|images)\/[a-zA-Z0-9._-]+(?:\?#[a-zA-Z0-9_-]+|#[a-zA-Z0-9_-]+)?/g,
            path => assetData(path.split(/[?#]/)[0]));
        const entry = bundle['sharesome-0.2.0.js'];
        const placeholder = /(['"])__SHARESOME_ATOMIC_STYLES__\1/;
        if (!css || !entry || !placeholder.test(entry.code)) {
          throw new Error('The Sharesome Drive bundle is missing its original styles.');
        }
        entry.code = entry.code.replace(placeholder, () => JSON.stringify(css));
        for (const asset of Object.values(bundle)) {
          if (asset !== entry) delete bundle[asset.fileName];
        }
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  const atomic = process.env.SHARESOME_ATOMIC === '1';

  return {
    define: {
      'import.meta.env.VITE_SHARESOME_ATOMIC': JSON.stringify(atomic),
      ...(atomic ? {
        'import.meta.env.VITE_SHARESOME_COPY_ICON': JSON.stringify(assetData('/assets/images/copy.svg')),
        'import.meta.env.VITE_SHARESOME_CHECK_ICON': JSON.stringify(assetData('/assets/images/checkmark.svg')),
      } : {}),
    },
    build: atomic ? {
      outDir: 'dist-atomic',
      copyPublicDir: false,
      target: 'esnext',
      cssCodeSplit: false,
      rollupOptions: {
        input: 'drive/entry.js',
        preserveEntrySignatures: 'strict',
        output: { entryFileNames: 'sharesome-0.2.0.js', inlineDynamicImports: true },
      },
    } : {
      outDir: mode === 'production' ? 'release' : 'dist',
    },
    plugins: [
      atomic && atomicBundle(),
      classicEmberSupport(),
      ember(),
      babel({
        babelHelpers: 'runtime',
        extensions,
      }),
      !atomic && VitePWA({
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

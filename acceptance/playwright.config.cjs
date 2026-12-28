const { defineConfig } = require('@playwright/test');

const app = (port, env) => ({
  command: `npm start -- --host 127.0.0.1 --port ${port} --strictPort`,
  cwd: '..',
  env,
  url: `http://127.0.0.1:${port}`,
  timeout: 120_000,
  stderr: 'ignore',
});

module.exports = defineConfig({
  testDir: '.',
  // The first page waits while Vite prepares the app.
  timeout: 120_000,
  forbidOnly: !!process.env.CI,
  use: { locale: 'en-US', serviceWorkers: 'block' },
  projects: [
    { name: 'stub', testIgnore: 'remotestorage.spec.cjs', use: { baseURL: 'http://127.0.0.1:8113' } },
    { name: 'real rs.js', testMatch: 'remotestorage.spec.cjs', use: { baseURL: 'http://127.0.0.1:8114' } },
  ],
  webServer: [
    // RS_STUB replaces rs.js with rs-stub/, see vite.config.mjs.
    app(8113, { RS_STUB: '1' }),
    app(8114, {}),
    { command: 'node rs-stub/storage-server.cjs 8115', url: 'http://127.0.0.1:8115' },
  ],
});

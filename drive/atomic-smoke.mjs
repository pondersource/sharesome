import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Run the actual production module inside the Drive iframe permissions. The
// test host grants picker, share, download and confirm actions in memory.
async function exercise(source) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  async function find(selector) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const element = document.querySelector(selector);
      if (element) return element;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('Missing ' + selector);
  }
  const core = 'https://atomicdata.dev/properties/';
  const table = 'https://example.test/drive/sharesome/data';
  const rowClass = table + '/row';
  const subject = 'https://example.test/drive/file';
  const rows = new Map();
  const props = {
    filename: 'example.txt', filesize: 8, mimetype: 'text/plain', downloadURL: 'https://example.test/download/example.txt',
    isA: ['https://atomicdata.dev/classes/File'],
  };
  let buttonAction;
  const file = { subject, get: property => props[property.replace(core, '')] };
  const store = {
    getData: async () => ({ table, rowClass }),
    query: async () => [...rows.keys()],
    getMany: async subjects => subjects.map(subject => rows.get(subject)),
    getResource: async () => file,
    newResource: async ({ parent, isA, propVals }) => {
      const row = table + '/saved';
      const fields = { [core + 'parent']: parent, [core + 'isA']: isA, ...propVals };
      rows.set(row, { subject: row, get: property => fields[property], destroy: () => rows.delete(row) });
    },
    ui: {
      pickFile: async () => subject,
      share: async () => { props.read = ['https://atomicdata.dev/agents/publicAgent']; },
      openExternal: async url => { buttonAction = url; return true; },
      confirm: async () => true,
    },
  };
  const root = document.querySelector('#app');
  const moduleURL = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  const { view } = await import(moduleURL);
  URL.revokeObjectURL(moduleURL);
  const dispose = await view({ root, store });
  assert(!root.querySelector('#rs-widget-container'), 'The storage widget was mounted.');
  assert(getComputedStyle(await find('.file-dropzone')).position !== 'static', 'Missing hosted styles.');
  (await find('.native-picker')).click();
  assert((await find('.meta-data .name')).textContent === 'example.txt', 'Missing file preview.');
  (await find('button.upload')).click();
  assert((await find('.vex-content input')).value === subject, 'Missing the direct URL.');
  (await find('.vex-dialog-button-primary')).click();
  assert(!document.querySelector('.vex-content') || document.querySelector('.vex-closing'), 'Direct URL dialog did not close.');
  (await find('#history a')).click();
  assert((await find('.generic-file .meta')).textContent === 'example.txt', 'Missing history entry.');
  (await find('.go-to-url')).click();
  assert(buttonAction === subject, 'Download did not use the host.');
  (await find('.delete')).click();
  await find('.no-items');
  assert(rows.size === 0, 'Removing a history entry left a row behind.');
  dispose();
}

const source = await readFile(new URL('../dist-atomic/sharesome-0.2.0.js', import.meta.url), 'utf8');
const nonce = 'sharesome-smoke';
const csp = `default-src 'none'; script-src 'nonce-${nonce}' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data:; font-src data:; connect-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'`;
const moduleSource = JSON.stringify(source).replaceAll('<', '\\u003c');
const frame = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="${csp}">
<div id="app"></div>
<script type="application/json" id="module-source">${moduleSource}</script>
<script type="module" nonce="${nonce}">
  try {
    await (${exercise})(JSON.parse(document.querySelector('#module-source').textContent));
    parent.postMessage({ result: 'passed' }, '*');
  } catch (error) {
    parent.postMessage({ result: error?.stack || String(error) }, '*');
  }
</script>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const hostURL = 'http://127.0.0.1/sharesome-atomic-smoke';
  const srcdoc = frame.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  await page.route(hostURL, route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><body><output></output><script>
      addEventListener('message', ({ source, data }) => {
        if (source !== document.querySelector('iframe')?.contentWindow || typeof data?.result !== 'string') return;
        document.querySelector('output').textContent = data.result;
      });
    </script><iframe sandbox="allow-scripts allow-modals" srcdoc="${srcdoc}"></iframe></body>`,
  }));
  await page.goto(hostURL, { waitUntil: 'domcontentloaded' });
  try {
    await page.waitForFunction(() => document.querySelector('output').textContent, null, { timeout: 10_000 });
  } catch (error) {
    throw new Error(`The Sharesome iframe did not report a result. ${errors.join(' ')}`, { cause: error });
  }
  assert.equal(await page.locator('output').textContent(), 'passed');
  console.log('Sharesome passed the Atomic iframe smoke test.');
} finally {
  await browser.close();
}

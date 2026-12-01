import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { promisify } from 'node:util';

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
  const direct = 'https://example.test/download/example.txt';
  const rows = new Map();
  const props = {
    filename: 'example.txt', filesize: 8, mimetype: 'text/plain', downloadURL: direct,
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
  assert((await find('.vex-content input')).value === direct, 'Missing the direct URL.');
  (await find('.vex-dialog-button-primary')).click();
  assert(!document.querySelector('.vex-content') || document.querySelector('.vex-closing'), 'Direct URL dialog did not close.');
  (await find('#history a')).click();
  assert((await find('.generic-file .meta')).textContent === 'example.txt', 'Missing history entry.');
  (await find('.go-to-url')).click();
  assert(buttonAction === direct, 'Download did not use the host.');
  (await find('.delete')).click();
  await find('.no-items');
  assert(rows.size === 0, 'Removing a history entry left a row behind.');
  dispose();
}

const source = await readFile(new URL('../dist-atomic/sharesome-0.2.0.js', import.meta.url), 'utf8');
const inner = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src blob: 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:">
<div id="app"></div><script>
  addEventListener('message', async ({ data }) => {
    try { await (${exercise})(data); parent.postMessage('passed', '*'); }
    catch (error) { parent.postMessage(error.stack, '*'); }
  }, { once: true });
</script>`;
const srcdoc = JSON.stringify(inner).replaceAll('<', '\\u003c');
const server = createServer((request, response) => {
  if (request.url === '/bundle') return response.end(source);
  response.setHeader('content-type', 'text/html');
  response.end(`<html><body data-result="pending"><script>
    const frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts allow-modals');
    addEventListener('message', ({ source, data }) => {
      if (source !== frame.contentWindow) return;
      document.body.dataset.result = data === 'passed' ? 'passed' : 'failed';
      document.body.append(document.createTextNode(data));
    });
    frame.onload = async () => frame.contentWindow.postMessage(await fetch('/bundle').then(r => r.text()), '*');
    frame.srcdoc = ${srcdoc};
    document.body.append(frame);
  </script></body></html>`);
});
await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
try {
  const { stdout } = await promisify(execFile)(process.env.CHROME_BIN || 'google-chrome', [
    '--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--virtual-time-budget=12000', '--dump-dom', `http://127.0.0.1:${server.address().port}/`,
  ], { timeout: 30000 });
  assert.match(stdout, /data-result="passed"/, stdout);
  console.log('Sharesome passed the Atomic iframe smoke test.');
} finally {
  server.close();
}

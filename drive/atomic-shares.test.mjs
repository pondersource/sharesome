import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atomicShares, publicLink } from './atomic-shares.mjs';

const core = 'https://atomicdata.dev/properties/';
const fileClass = 'https://atomicdata.dev/classes/File';
const publicAgent = 'https://atomicdata.dev/agents/publicAgent';
const app = 'https://example.test/drive/apps/sharesome';
const table = app + '/data';
const rowClass = app + '/row';
const subject = app + '/file';
const direct = 'https://example.test/download/file.png';

function resource(subject, properties, onDestroy = () => {}) {
  return { subject, get: property => properties[property.slice(core.length)], destroy: onDestroy };
}

function file(onDestroy) {
  return resource(subject, {
    isA: [fileClass],
    parent: app,
    filename: 'file.png',
    mimetype: 'image/png',
    downloadURL: direct,
    read: [publicAgent],
  }, onDestroy);
}

function row(index, linkedSubject, onDestroy, extra = {}) {
  return resource(table + '/' + index, {
    parent: table,
    isA: [rowClass],
    description: 'sharesome-file/v1:' + linkedSubject,
    name: 'Previous file name',
    ...extra,
  }, onDestroy);
}

test('loads the whole Atomic history and keeps entries whose files are unavailable', async () => {
  const rows = new Map(Array.from({ length: 101 }, (_, index) => {
    const item = row(index, index === 100 ? subject : app + '/missing/' + index);
    return [item.subject, item];
  }));
  const pages = [];
  const store = {
    getData: async () => ({ table, rowClass }),
    query: async ({ page, pageSize }) => {
      pages.push(page);
      return [...rows.keys()].slice(page * pageSize, (page + 1) * pageSize);
    },
    getMany: async subjects => subjects.map(subject => rows.get(subject)),
    getResource: async value => value === subject ? file() : Promise.reject(Error('Missing')),
  };

  const items = await atomicShares(store).list();
  assert.deepEqual(pages, [0, 1]);
  assert.equal(items.length, 101);
  assert.equal(items[0].fileAvailable, false);
  assert.equal(items[0].name, 'Previous file name');
  assert.equal(items.at(-1).name, 'file.png');
  assert.equal(items.at(-1).url, subject);
});

test('retry after a history write error shares the file already uploaded', async () => {
  const calls = [];
  let first = true;
  let saved;
  const store = {
    getData: async () => ({ table, rowClass }),
    getResource: async () => file(),
    query: async () => saved ? [saved.subject] : [],
    getMany: async () => [saved],
    newResource: async ({ propVals }) => {
      if (first) {
        first = false;
        throw new Error('Try again');
      }
      assert.equal(propVals[core + 'shortname'], 'sharesome-upload-v2');
      saved = row(0, subject);
    },
    files: { upload: async input => { calls.push(input); return subject; } },
    ui: { share: async subject => calls.push(subject) },
  };
  const shares = atomicShares(store);
  const input = { inputFile: 'upload' };
  await assert.rejects(shares.save(input), /Try again/);
  assert.equal(await shares.save(input), subject);
  assert.deepEqual(calls, ['upload', subject]);
});

test('removing a legacy entry preserves the original File resource', async () => {
  const destroyed = [];
  const previous = row(0, subject, () => destroyed.push('row'));
  const added = row(1, subject, () => destroyed.push('added'), { shortname: 'sharesome-upload-v2' });
  const store = {
    getData: async () => ({ table, rowClass }),
    getApp: async () => app,
    query: async () => [previous.subject, added.subject],
    getMany: async () => [previous, added],
    getResource: async () => file(() => destroyed.push('file')),
    ui: { confirm: async () => true },
  };
  const shares = atomicShares(store);
  await shares.remove({ rowSubject: previous.subject, subject });
  assert.deepEqual(destroyed, ['row']);
  await shares.remove({ rowSubject: added.subject, subject });
  assert.deepEqual(destroyed, ['row', 'file', 'added']);
});

test('generates only ACL-controlled links for explicitly public files', () => {
  assert.equal(publicLink(file()), subject);
  const did = 'did:ad:example';
  assert.equal(publicLink(resource(did, { read: [publicAgent], downloadURL: direct })),
    'https://example.test/app/show?subject=did%3Aad%3Aexample');
  assert.equal(publicLink(resource(subject, { downloadURL: direct })), null);
  assert.equal(publicLink(resource(did, { read: [publicAgent], downloadURL: 'javascript:alert(1)' })), null);
});

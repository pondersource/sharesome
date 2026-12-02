const core = 'https://atomicdata.dev/properties/';
const fileClass = 'https://atomicdata.dev/classes/File';
const publicAgent = 'https://atomicdata.dev/agents/publicAgent';
const prefix = 'sharesome-file/v1:';
const uploadedMarker = 'sharesome-upload-v2';
const pageSize = 100;

export function publicLink(file) {
  if (!file.get(core + 'read')?.includes(publicAgent)) return null;

  try {
    const hasHttpSubject = /^https?:\/\//.test(file.subject);
    const url = new URL(hasHttpSubject ? file.subject : file.get(core + 'downloadURL'));
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    if (hasHttpSubject) return url.href;

    // The content-addressed download URL serves raw bytes before the File
    // resource's ACL. Share the resource link so removing public read takes effect.
    return new URL('/app/show?' + new URLSearchParams({ subject: file.subject }), url.origin).href;
  } catch {
    return null;
  }
}

export function atomicShares(store) {
  const hasUpload = typeof store.files?.upload === 'function';
  const hasPreview = typeof store.files?.read === 'function';

  async function fileOf(subject) {
    const file = await store.getResource(subject);
    if (!file.get(core + 'isA')?.includes(fileClass)) throw new Error('Choose a file to share.');
    return file;
  }

  function details(file) {
    return {
      subject: file.subject,
      name: file.get(core + 'filename') || file.title || 'File',
      type: file.get(core + 'mimetype') || '',
      size: file.get(core + 'filesize') || 0,
      url: publicLink(file),
    };
  }

  async function entries(table, rowClass) {
    const saved = [];
    let page = 0;
    for (;;) {
      const subjects = await store.query({ property: core + 'parent', value: table, page, pageSize });
      if (!subjects.length) break;

      for (const row of await store.getMany(subjects)) {
        if (row.error) throw new Error('Atomic could not read a saved share.');
        const value = row.get(core + 'description');
        if (row.get(core + 'parent') === table && row.get(core + 'isA')?.includes(rowClass) &&
            typeof value === 'string' && value.startsWith(prefix)) {
          saved.push({ row, subject: value.slice(prefix.length) });
        }
      }

      if (subjects.length < pageSize) break;
      page++;
    }

    return saved;
  }

  async function list() {
    const { table, rowClass } = await store.getData();
    const saved = await entries(table, rowClass);

    return Promise.all(saved.map(async ({ row, subject }) => {
      const file = await fileOf(subject).catch(() => undefined);
      const item = file ? details(file) : { name: row.get(core + 'name') || 'File', subject };
      return {
        ...item,
        rowSubject: row.subject,
        uploaded: row.get(core + 'shortname') === uploadedMarker,
        date: Number(row.get(core + 'createdAt') ?? file?.get(core + 'createdAt') ?? 0),
        fileAvailable: Boolean(file),
      };
    }));
  }

  async function pick() {
    if (!store.ui?.pickFile) throw new Error('Update Atomic to use the file picker.');
    const subject = await store.ui.pickFile();
    if (!subject) return null;
    return details(await fileOf(subject));
  }

  async function share(subject) {
    if (!store.ui?.share) throw new Error('Update Atomic to use sharing settings.');
    await store.ui.share(subject);
    return publicLink(await fileOf(subject));
  }

  async function save(file) {
    if (!store.ui?.share) throw new Error('Update Atomic to use sharing settings.');
    if (!file.subject && !hasUpload) throw new Error('Update Atomic for drag-and-drop uploads.');

    const { table, rowClass } = await store.getData();
    const uploaded = !file.subject;
    const subject = file.subject || await store.files.upload(file.inputFile);
    if (!subject) return null;

    // Keep the subject as soon as the host has written the file. If a history
    // write fails, retrying links the same file instead of uploading again.
    file.subject = subject;
    file.uploaded ||= uploaded;
    const resource = await fileOf(subject);
    if (!(await entries(table, rowClass)).some(entry => entry.subject === subject)) {
      await store.newResource({
        parent: table,
        isA: [rowClass],
        propVals: {
          [core + 'name']: details(resource).name,
          [core + 'description']: prefix + subject,
          ...(file.uploaded ? { [core + 'shortname']: uploadedMarker } : {}),
        },
      });
    }
    return share(subject);
  }

  async function preview(subject) {
    if (!hasPreview) return null;
    const file = await fileOf(subject);
    if (!String(file.get(core + 'mimetype') || '').startsWith('image/')) return null;
    const blob = await store.files.read(subject);
    return blob?.type.startsWith('image/') ? blob : null;
  }

  async function open(subject, link) {
    if (link && store.ui?.openExternal) return store.ui.openExternal(link);
    if (store.ui?.openResource) return store.ui.openResource(subject);
    return false;
  }

  async function remove(item) {
    const { table, rowClass } = await store.getData();
    const entry = (await entries(table, rowClass))
      .find(({ row, subject }) => row.subject === item.rowSubject && subject === item.subject);
    if (!entry) return true;

    const file = entry.row.get(core + 'shortname') === uploadedMarker
      ? await fileOf(entry.subject).catch(() => undefined) : undefined;
    const app = file ? await store.getApp() : undefined;
    const canDeleteFile = Boolean(app && file.get(core + 'parent') === app);
    const title = canDeleteFile ? 'Delete this file?' : 'Remove this file from Sharesome history?';
    const body = canDeleteFile
      ? 'This deletes the uploaded file and its history entry.'
      : 'The file stays in your drive and its sharing permissions stay in place.';
    const confirmed = store.ui?.confirm
      ? await store.ui.confirm({ title, body, danger: true })
      : window.confirm(title + '\n' + body);
    if (!confirmed) return false;

    if (canDeleteFile && store.apply) {
      await store.apply([
        { op: 'destroy', subject: file.subject },
        { op: 'destroy', subject: entry.row.subject },
      ]);
    } else {
      if (canDeleteFile) await file.destroy();
      await entry.row.destroy();
    }
    return true;
  }

  return { hasUpload, hasPreview, list, pick, save, share, preview, open, remove };
}

import { module, test } from 'qunit';
import { setupRenderingTest } from 'ember-qunit';
import { click, render, triggerEvent } from '@ember/test-helpers';
import { hbs } from 'ember-cli-htmlbars';
import Service from '@ember/service';

module('Integration | Component | upload-form', function(hooks) {
  setupRenderingTest(hooks);

  hooks.beforeEach(function() {
    this.vex = window.vex;
    this.messages = [];
    this.uploads = [];
    window.vex = { dialog: { alert: ({ unsafeMessage }) => this.messages.push(unsafeMessage) } };
  });

  hooks.afterEach(function() {
    window.vex = this.vex;
  });

  for (const [backend, name] of [['atomic', 'Atomic'], ['lws', 'Linked Web Storage (LWS)']]) {
    test(`says that ${name} has no public links instead of trying to upload`, async function(assert) {
      const { messages, uploads } = this;
      this.owner.register('service:remotestorage', class extends Service {
        rs = {
          backend,
          shares: { storeFile: async (type, name) => { uploads.push(name); } }
        };
      });

      await render(hbs`<UploadForm />`);
      await triggerEvent('input[type=file]', 'change', {
        files: [new File(['hello'], 'note.txt', { type: 'text/plain' })]
      });
      await click('button.upload');

      assert.deepEqual(uploads, []);
      assert.strictEqual(messages.length, 1);
      assert.ok(messages[0].includes(`files from ${name} yet`));
      assert.ok(messages[0].includes('was not uploaded'));
      assert.ok(this.element.querySelector('button.upload'), 'the chosen file is kept');
    });
  }
});

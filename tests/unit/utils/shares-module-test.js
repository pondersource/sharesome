import SharesModule from 'sharesome/utils/shares-module';
import { module, test } from 'qunit';

module('Unit | Utility | shares module', function() {
  test('lists files when the entries of the listing cannot be deleted', async function(assert) {
    const listing = {};
    for (const name of ['photo.png', 'thumbnails/']) {
      Object.defineProperty(listing, name, { value: {}, enumerable: true });
    }
    const { exports: shares } = SharesModule.builder({}, { getListing: async () => listing });

    assert.deepEqual(await shares.list(), { 'photo.png': {} });
  });

  test('lists nothing when there is no folder yet', async function(assert) {
    const { exports: shares } = SharesModule.builder({}, { getListing: async () => undefined });
    assert.deepEqual(await shares.list(), {});
  });
});

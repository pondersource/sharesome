import Service, { inject as service } from '@ember/service';
import { atomicShares } from './atomic-shares.mjs';

export default Service.extend({
  store: service('atomic-store'),
  atomic: true,
  connected: true,
  connecting: false,
  disconnected: false,
  unauthorized: false,

  init() {
    this._super(...arguments);
    this.set('shares', atomicShares(this.store));
  },
});

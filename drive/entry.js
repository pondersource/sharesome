import '@embroider/virtual/vendor.js';
import Application from '../app/app.js';

const styles = '__SHARESOME_ATOMIC_STYLES__';

export async function view({ root, store }) {
  const style = document.createElement('style');
  style.textContent = styles;
  root.appendChild(style);

  const app = Application.create({ autoboot: false, rootElement: root });
  app.register('service:atomic-store', store, { instantiate: false });

  const instance = app.buildInstance();
  function dispose() {
    instance.destroy();
    app.destroy();
    style.remove();
  }

  try {
    await instance.boot();
    await instance.visit('/');
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}

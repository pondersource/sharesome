import '@embroider/virtual/vendor.js';
import Application from '../app/app.js';

const styles = '__SHARESOME_ATOMIC_STYLES__';

export async function view({ root, store }) {
  const style = document.createElement('style');
  style.textContent = styles;
  root.appendChild(style);

  const app = Application.create({ autoboot: false, rootElement: root });
  app.register('service:atomic-store', store, { instantiate: false });

  function dispose() {
    app.destroy();
    style.remove();
  }

  try {
    await app.visit('/');
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}

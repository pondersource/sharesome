import vex from 'vex-js';
import vexDialog from 'vex-dialog';

export function initialize() {
  try {
    vex.registerPlugin(vexDialog);
  } catch (e) {
    // Ignore double registration errors
  }
  if (import.meta.env.VITE_SHARESOME_ATOMIC) {
    const ok = vex.dialog.buttons.YES;
    ok.type = 'button';
    ok.click = function() {
      this.value = true;
      this.close();
    };
  }
  vex.defaultOptions.className = 'vex-theme-flat-attack';
  window.vex = vex;
}

export default {
  name: 'vex',
  initialize
};
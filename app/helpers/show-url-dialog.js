import { helper } from '@ember/component/helper';
import { run } from '@ember/runloop';
import { copyToClipboard } from 'sharesome/helpers/copy-to-clipboard';

const copyIcon = import.meta.env.VITE_SHARESOME_COPY_ICON || '/assets/images/copy.svg';
const checkIcon = import.meta.env.VITE_SHARESOME_CHECK_ICON || '/assets/images/checkmark.svg';

export function showUrlDialog(url) {
  const dialog = window.vex.dialog.alert({
    unsafeMessage: `Direct URL:
     <p><input type="text" readonly></p>
     <p class="actions"><button class="icon copy-url" title="copy to clipboard"><img src="${copyIcon}" alt="copy"></button></p>`
  });

  const input = document.querySelector('.vex-content input');
  if (input) {
    input.value = url;
    input.select();
  }

  const copyButton = document.querySelector('.vex-content button.copy-url');
  if (copyButton) {
    copyButton.addEventListener('click', (e) => {
      run(() => {
        e.preventDefault();
        const value = input ? input.value : '';
        if (!copyToClipboard(value)) return;
        const img = copyButton.querySelector('img');
        if (img) {
          img.setAttribute('src', checkIcon);
        }
        setTimeout(() => {
          dialog.close();
        }, 1000);
      });
    });
  }
}

export default helper(showUrlDialog);
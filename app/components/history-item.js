import Component from '@ember/component';
import { alias } from '@ember/object/computed';
import { showUrlDialog } from 'sharesome/helpers/show-url-dialog';
import { inject as service } from '@ember/service';
import { computed, action } from '@ember/object';
import isImageFilename from '../utils/is-image-filename';
import mediaURL from '../utils/media-url';

export default class HistoryItemComponent extends Component {
  tagName = 'li';
  @service remotestorage;

  overlayIsVisible = false;
  previewUnavailable = false;
  atomicPreviewURL = null;
  previewObserver = null;
  @alias('item.url') url;
  @alias('item.name') name;
  @alias('item.thumbnailUrl') thumbnailUrl;

  @computed('name')
  get isImage() {
    return this.item.type
      ? this.item.type.startsWith('image/')
      : isImageFilename(this.name);
  }

  @computed('name')
  get nameWithoutTimestamp() {
    return this.remotestorage.atomic ? this.name : this.name.slice(12);
  }

  @computed('thumbnailUrl', 'isImage', 'previewUnavailable', 'item.fileAvailable')
  get hasPreview() {
    if (!this.remotestorage.atomic) return Boolean(this.thumbnailUrl);
    return this.item.fileAvailable && this.isImage &&
      this.remotestorage.shares.hasPreview && !this.previewUnavailable;
  }

  get isSmallScreen() {
    return window.innerWidth <= 640;
  }

  didInsertElement() {
    super.didInsertElement(...arguments);
    const imgEl = this.element.querySelector('.image[data-src]');
    if (!imgEl) return;

    if (!this.remotestorage.atomic) {
      this.imagesObserver.observe(imgEl);
      return;
    }

    this.previewObserver = new IntersectionObserver(async ([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const url = await this.atomicImageURL();
      if (url && imgEl.isConnected) imgEl.style.backgroundImage = `url("${url}")`;
    });
    this.previewObserver.observe(imgEl);
  }

  willDestroyElement() {
    this.previewObserver?.disconnect();
    if (this.atomicPreviewURL) URL.revokeObjectURL(this.atomicPreviewURL);
    super.willDestroyElement(...arguments);
  }

  async atomicImageURL() {
    if (this.atomicPreviewURL) return this.atomicPreviewURL;

    try {
      const blob = await this.remotestorage.shares.preview(this.item.subject);
      if (this.isDestroying || this.isDestroyed) return null;
      if (blob) {
        this.atomicPreviewURL ||= URL.createObjectURL(blob);
        return this.atomicPreviewURL;
      }
    } catch (error) {
      console.error(error);
    }

    if (!this.isDestroying && !this.isDestroyed) this.set('previewUnavailable', true);
    return null;
  }

  click() {
    if (this.isSmallScreen) {
      this.toggleProperty('overlayIsVisible');
    }
  }

  @action
  async share(e) {
    e.stopPropagation();
    if (!this.remotestorage.atomic) {
      showUrlDialog(this.url);
      return;
    }

    try {
      const url = await this.remotestorage.shares.share(this.item.subject);
      this.set('item.url', url);
      if (url) showUrlDialog(url);
    } catch (error) {
      window.vex.dialog.alert({ message: error.message });
    }
  }

  @action
  async open(e) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await this.remotestorage.shares.open(this.item.subject, this.url);
    } catch (error) {
      window.vex.dialog.alert({ message: error.message });
    }
  }

  @action
  async zoom(e) {
    e.stopPropagation();
    if (this.remotestorage.atomic) {
      const url = this.isImage ? await this.atomicImageURL() : null;
      if (!url) {
        window.vex.dialog.alert('No preview available.');
        return;
      }
      window.vex.dialog.alert({
        unsafeMessage: `<img src="${url}" class="zoomed" alt="preview">`,
      });
      return;
    }

    let dialogContent;

    if (this.isImage) {
      dialogContent = "<img src='"+mediaURL(this.url)+"' class='zoomed'>";
    } else {
      dialogContent = "No preview available.";
    }

    window.vex.dialog.alert({ unsafeMessage: dialogContent });
  }

  @action
  remove(e) {
    e.stopPropagation();
    this.set('item.isDeleting', true);

    const atomic = this.remotestorage.atomic;
    this.remotestorage.shares.remove(atomic ? this.item : this.name).then(
      removed => {
        if (!atomic || removed) this.removeItem(this.item);
        else this.set('item.isDeleting', false);
      },
      error => {
        this.set('item.isDeleting', false);
        window.alert("Couldn't remove item. Please try again. Sorry!");
        console.log(error);
      }
    );
  }
}

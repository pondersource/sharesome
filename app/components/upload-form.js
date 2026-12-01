import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { action } from '@ember/object';
import { inject as service } from '@ember/service';
import EmberObject from '@ember/object';
import { showUrlDialog } from 'sharesome/helpers/show-url-dialog';
import { isPresent } from '@ember/utils';

export default class UploadFormComponent extends Component {
  @service remotestorage;

  @tracked file = null;
  @tracked isUploading = false;

  get useHostPicker() {
    return this.remotestorage.atomic && !this.remotestorage.shares.hasUpload;
  }

  get rs() {
    return this.remotestorage.rs;
  }

  get hasFileToUpload() {
    return this.file !== null;
  }

  get fileIsImage() {
    return this.file?.type?.match('image.*');
  }

  get showImagePreview() {
    return this.fileIsImage && (!this.remotestorage.atomic || Boolean(this.file?.base64));
  }

  get simpleFileType() {
    let type = this.file?.type;
    if (type && type !== '') {
      return type.replace('/', '-');
    }
    return "unknown";
  }

  get isSmallScreen() {
    return window.innerWidth <= 640;
  }

  @action
  readInputFile(inputFile) {
    let file = EmberObject.create({
      name: inputFile.name,
      type: inputFile.type,
      size: inputFile.size,
      binary: null,
      base64: null,
      inputFile
    });

    this.file = file;

    if (inputFile.type.match('image.*')) {
      let fileReaderBase64 = new FileReader();
      fileReaderBase64.onload = () => {
        file.set('base64', fileReaderBase64.result);
      };
      fileReaderBase64.readAsDataURL(inputFile);
    }

    if (!this.remotestorage.atomic) {
      const fileReaderBinary = new FileReader();
      fileReaderBinary.onload = () => file.set('binary', fileReaderBinary.result);
      fileReaderBinary.readAsArrayBuffer(inputFile);
    }
  }

  @action
  async pickHostFile() {
    try {
      const selected = await this.remotestorage.shares.pick();
      if (!selected) return;

      const file = EmberObject.create(selected);
      this.file = file;
      if (this.fileIsImage) {
        const preview = await this.remotestorage.shares.preview(selected.subject);
        if (!preview) return;
        const reader = new FileReader();
        reader.onload = () => file.set('base64', reader.result);
        reader.readAsDataURL(preview);
      }
    } catch (error) {
      window.vex.dialog.alert({ message: error.message });
    }
  }

  @action
  cancelFileUpload() {
    this.file = null;
  }

  @action
  submitFileUpload() {
    let file = this.file;
    if (!file || this.isUploading) return;
    this.isUploading = true;

    const filetype = isPresent(file.get('type')) ? file.get('type') : 'application/octet-stream';

    const upload = this.remotestorage.atomic
      ? this.remotestorage.shares.save(file)
      : this.rs.shares.storeFile(filetype, file.get('name'), file.get('binary'));

    upload.then(url => {
      this.file = null;
      this.isUploading = false;
      if (url) showUrlDialog(url);
    }, error => {
      this.isUploading = false;
      window.vex.dialog.alert({ unsafeMessage: 'Something bad happened during upload.<br />Please try again.' });
      console.error(error);
    });
  }
}
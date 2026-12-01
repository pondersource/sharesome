import loadConfigFromMeta from '@embroider/config-meta-loader';

export default import.meta.env.VITE_SHARESOME_ATOMIC
  ? { modulePrefix: 'sharesome', environment: 'production', rootURL: '/', locationType: 'none' }
  : loadConfigFromMeta('sharesome');
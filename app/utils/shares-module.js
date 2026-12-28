import Shares from 'remotestorage-module-shares';

// The shares module removes folders from the listing it receives. On Solid,
// rs.js returns a listing whose entries cannot be deleted, and History never
// loaded once there was a thumbnails folder. So give the module its own copy.
export default {
  name: Shares.name,
  builder(privateClient, publicClient) {
    const getListing = publicClient.getListing.bind(publicClient);
    publicClient.getListing = async (...args) => ({ ...await getListing(...args) });
    return Shares.builder(privateClient, publicClient);
  }
};

/* Cloudflare Workers storage: R2 object storage.
 * The bucket binding (default name BUCKET) is configured in wrangler.toml.
 */
export function createR2Storage(bucket) {
  if (!bucket) throw new Error('R2 binding "BUCKET" is not configured.');

  return {
    driver: 'r2',

    async put(key, bytes, contentType = 'application/octet-stream') {
      await bucket.put(key, bytes, { httpMetadata: { contentType } });
      return key;
    },

    async get(ref) {
      if (!ref) return null;
      try {
        const object = await bucket.get(ref);
        if (!object) return null;
        return new Uint8Array(await object.arrayBuffer());
      } catch {
        return null;
      }
    },

    async delete(ref) {
      if (!ref) return;
      try {
        await bucket.delete(ref);
      } catch {
        /* best effort */
      }
    },
  };
}

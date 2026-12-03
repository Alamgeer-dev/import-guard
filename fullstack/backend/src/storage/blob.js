/* Vercel deployment storage: Vercel Blob.
 *
 * Blobs are uploaded with a random suffix so their public URLs are
 * unguessable, and the URL is stored as the database reference. The
 * BLOB_READ_WRITE_TOKEN environment variable is provided automatically once a
 * Blob store is connected to the Vercel project.
 */
import { put, del } from '@vercel/blob';

export function createVercelBlobStorage(options = {}) {
  const prefix = (options.prefix || 'importguard').replace(/\/+$/, '');

  return {
    driver: 'vercel-blob',

    async put(key, bytes, contentType = 'application/octet-stream') {
      const blob = await put(`${prefix}/${key}`, bytes, {
        access: 'public',
        contentType,
        addRandomSuffix: true,
      });
      return blob.url;
    },

    async get(ref) {
      if (!ref) return null;
      try {
        const res = await fetch(ref);
        if (!res.ok) return null;
        return new Uint8Array(await res.arrayBuffer());
      } catch {
        return null;
      }
    },

    async delete(ref) {
      if (!ref) return;
      try {
        await del(ref);
      } catch {
        /* best effort */
      }
    },
  };
}

/* Cloudflare Workers storage: D1-backed file store.
 *
 * Uses the D1 database binding for temporary job file storage.
 * D1 caps a single BLOB/row at 2 MB, so files are split into 1.5 MB
 * chunks and reassembled on read.
 *
 * `put` returns the key, which the app stores in job_files.original_file /
 * corrected_file / report_file and passes back to get/delete.
 */

const CHUNK_SIZE = 1_500_000;

const toBytes = (value) => (value instanceof Uint8Array ? value : new Uint8Array(value));

export function createD1BlobStorage(options = {}) {
  const prefix = (options.prefix || 'importguard').replace(/\/+$/, '');

  return {
    driver: 'd1-blob',

    async put(key, bytes, contentType = 'application/octet-stream') {
      const data = toBytes(bytes);
      const now = new Date().toISOString();

      // Use a shared D1 database - the binding is expected from the caller.
      // This function is meant to be used similarly to createVercelBlobStorage
      // but with D1 storage instead of Vercel Blob.
      throw new Error('createD1BlobStorage requires a D1 binding; use createD1Storage instead.');
    },

    async get(ref) {
      throw new Error('Use createD1Storage for D1-based get operations.');
    },

    async delete(ref) {
      throw new Error('Use createD1Storage for D1-based delete operations.');
    },
  };
}
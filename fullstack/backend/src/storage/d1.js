/* Cloudflare Workers storage: D1-backed file store.
 *
 * R2 requires billing to be enabled even for the free tier, so this adapter
 * keeps temporary job files inside the D1 database that the Worker already
 * uses. D1 caps a single BLOB/row at 2 MB, so files are split into 1.5 MB
 * chunks and reassembled on read.
 *
 * `put` returns the key, which the app stores in job_files.original_file /
 * corrected_file / report_file and passes back to get/delete.
 */

const CHUNK_SIZE = 1_500_000;

const toBytes = (value) => (value instanceof Uint8Array ? value : new Uint8Array(value));

export function createD1Storage(d1) {
  if (!d1) throw new Error('D1 binding "DB" is not configured.');

  return {
    driver: 'd1',

    async put(key, bytes, contentType = 'application/octet-stream') {
      const data = toBytes(bytes);
      const now = new Date().toISOString();

      await d1
        .prepare('INSERT OR REPLACE INTO file_blobs (id, content_type, size, created_at) VALUES (?, ?, ?, ?)')
        .bind(key, contentType, data.length, now)
        .run();

      await d1.prepare('DELETE FROM file_chunks WHERE blob_id = ?').bind(key).run();

      const chunks = Math.max(1, Math.ceil(data.length / CHUNK_SIZE));
      for (let i = 0; i < chunks; i += 1) {
        const start = i * CHUNK_SIZE;
        const part = data.subarray(start, Math.min(data.length, start + CHUNK_SIZE));
        await d1
          .prepare('INSERT INTO file_chunks (blob_id, seq, data) VALUES (?, ?, ?)')
          .bind(key, i, part)
          .run();
      }

      return key;
    },

    async get(ref) {
      if (!ref) return null;
      try {
        const { results } = await d1
          .prepare('SELECT data FROM file_chunks WHERE blob_id = ? ORDER BY seq')
          .bind(ref)
          .all();

        if (!results || !results.length) return null;

        const parts = results.map((row) => toBytes(row.data));
        const total = parts.reduce((sum, part) => sum + part.length, 0);
        const out = new Uint8Array(total);
        let offset = 0;
        for (const part of parts) {
          out.set(part, offset);
          offset += part.length;
        }
        return out;
      } catch {
        return null;
      }
    },

    async delete(ref) {
      if (!ref) return;
      try {
        await d1.batch([
          d1.prepare('DELETE FROM file_chunks WHERE blob_id = ?').bind(ref),
          d1.prepare('DELETE FROM file_blobs WHERE id = ?').bind(ref),
        ]);
      } catch {
        /* best effort */
      }
    },
  };
}

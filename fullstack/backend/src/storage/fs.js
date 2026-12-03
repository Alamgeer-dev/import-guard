/* Local development storage: the filesystem under backend/App_Data/jobs.
 * References are absolute file paths, which are stored in the database.
 */
import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export function createFsStorage(options = {}) {
  const backendRoot = path.resolve(here, '..', '..');
  const dataRoot = options.dataRoot || path.join(backendRoot, 'App_Data');
  const jobsRoot = path.join(dataRoot, 'jobs');
  mkdirSync(jobsRoot, { recursive: true });

  const safeJoin = (key) => path.join(jobsRoot, String(key).replace(/^[/\\]+/, ''));

  return {
    driver: 'fs',

    async put(key, bytes) {
      const target = safeJoin(key);
      mkdirSync(path.dirname(target), { recursive: true });
      await writeFile(target, bytes);
      return target;
    },

    async get(ref) {
      if (!ref) return null;
      try {
        return new Uint8Array(await readFile(ref));
      } catch {
        return null;
      }
    },

    async delete(ref) {
      if (!ref) return;
      try {
        if (existsSync(ref)) unlinkSync(ref);
      } catch {
        /* best effort */
      }
    },
  };
}

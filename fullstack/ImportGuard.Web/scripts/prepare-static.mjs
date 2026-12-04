import { copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Angular's server output mode emits `index.csr.html` for client-rendered
 * routes. Cloudflare Workers Assets needs `index.html` as the SPA shell.
 */
const browserDir = new URL('../dist/ImportGuard.Web/browser/', import.meta.url);
const csr = fileURLToPath(new URL('index.csr.html', browserDir));
const index = fileURLToPath(new URL('index.html', browserDir));

if (!existsSync(csr)) {
  console.error('prepare-static: index.csr.html not found. Run `ng build` first.');
  process.exit(1);
}
copyFileSync(csr, index);
console.log('prepare-static: wrote index.html');

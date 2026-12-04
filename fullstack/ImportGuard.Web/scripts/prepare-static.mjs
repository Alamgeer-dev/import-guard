import { copyFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Angular's application builder writes prerendered route HTML next to a
 * client-rendered `index.csr.html` shell. Keep the prerendered root `index.html`
 * (and the CSR shell for client-only routes such as `/dashboard`).
 */
const browserDir = new URL('../dist/ImportGuard.Web/browser/', import.meta.url);
const browserPath = fileURLToPath(browserDir);
const csr = fileURLToPath(new URL('index.csr.html', browserDir));
const index = fileURLToPath(new URL('index.html', browserDir));

if (existsSync(index)) {
  console.log('prepare-static: prerendered index.html present');
} else if (existsSync(csr)) {
  copyFileSync(csr, index);
  console.log('prepare-static: wrote index.html from index.csr.html');
} else {
  console.error('prepare-static: no index.html or index.csr.html found. Run `ng build` first.');
  process.exit(1);
}

const prerendered = readdirSync(browserPath, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(new URL(`${entry.name}/index.html`, browserDir)))
  .map((entry) => `/${entry.name}`);
console.log(`prepare-static: ${prerendered.length} prerendered route(s) available`);

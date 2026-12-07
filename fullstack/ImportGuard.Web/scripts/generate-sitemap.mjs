import { readFileSync, writeFileSync } from 'node:fs';

/**
 * Regenerate public/sitemap.xml from the prerender route list so a new public
 * page or guide does not depend on someone remembering to edit the sitemap.
 * Run by `npm run build:deploy` before the Angular build copies public/.
 */
const SITE_URL = 'https://import-guard.alamgeer-dev.workers.dev';
const routesRoot = new URL('../', import.meta.url);
const routesFile = new URL('src/routes.txt', routesRoot);
const sitemapFile = new URL('public/sitemap.xml', routesRoot);

const routes = readFileSync(routesFile, 'utf8')
  .split(/\r?\n/)
  .map(line => line.trim())
  .filter(line => line.startsWith('/'));

const privatePrefixes = ['/login', '/register', '/dashboard'];
const publicRoutes = routes.filter(
  route => !privatePrefixes.some(prefix => route === prefix || route.startsWith(`${prefix}/`)),
);

const lastmod = new Date().toISOString().slice(0, 10);

function changefreq(route) {
  if (route === '/' || route === '/tools' || route === '/validator' || route === '/guides') return 'weekly';
  if (route === '/about') return 'yearly';
  return 'monthly';
}

function priority(route) {
  if (route === '/') return '1.0';
  if (route === '/tools' || route === '/validator') return '0.9';
  if (route === '/guides' || route.startsWith('/guides/')) return '0.7';
  if (route === '/pricing') return '0.6';
  if (route === '/about') return '0.5';
  return '0.8';
}

const urls = publicRoutes
  .map(
    route => `  <url>
    <loc>${SITE_URL}${route}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq(route)}</changefreq>
    <priority>${priority(route)}</priority>
  </url>`,
  )
  .join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

writeFileSync(sitemapFile, xml, 'utf8');
console.log(`generate-sitemap: wrote ${publicRoutes.length} URLs for ${lastmod}`);

import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import './build.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'dist');
const publicPaths = [
  '404.html', 'index.html', 'robots.txt', 'site.webmanifest', 'sitemap.xml',
  'about', 'affiliate-disclosure', 'assets', 'categories', 'contact', 'data',
  'guides', 'image-credits', 'privacy', 'products', 'retailer-preview', 'terms'
];

rmSync(output, { recursive: true, force: true });
mkdirSync(output);
for (const entry of publicPaths) {
  cpSync(join(root, entry), join(output, entry), {
    recursive: true,
    filter: (source) => !source.endsWith('/.DS_Store')
  });
}

/**
 * One-time bootstrap: split data/products.json and data/guides.json into the
 * content files Pages CMS edits. Refuses to overwrite content that already exists
 * unless you pass --force.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');

const SHORT_TITLES = {
  '5-gallon-shrimp-tank-equipment': '5-Gallon Shrimp Tank Equipment',
  'choosing-aquascaping-tools': 'Choosing Aquascaping Tools',
  'shrimp-safe-filter-intake': 'Shrimp-Safe Filter Intakes'
};

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file) && !force) {
    throw new Error(`${path.relative(root, file)} already exists. Re-run with --force to overwrite content files.`);
  }
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

function specsList(specs) {
  if (Array.isArray(specs)) return specs;
  return Object.entries(specs || {}).map(([name, value]) => ({ name, value }));
}

const catalog = JSON.parse(fs.readFileSync(path.join(root, 'data/products.json'), 'utf8'));
const guides = JSON.parse(fs.readFileSync(path.join(root, 'data/guides.json'), 'utf8'));

writeJson(path.join(root, 'content/catalog.json'), {
  schemaVersion: catalog.schemaVersion,
  updated: catalog.updated,
  notice: catalog.notice
});

catalog.categories.forEach((item, position) => {
  writeJson(path.join(root, 'content/categories', `${item.id}.json`), { position, ...item });
});
catalog.setups.forEach((item, position) => {
  writeJson(path.join(root, 'content/setups', `${item.id}.json`), { position, ...item });
});
catalog.retailers.forEach((item, position) => {
  writeJson(path.join(root, 'content/retailers', `${item.id}.json`), { position, ...item });
});
catalog.products.forEach((item, position) => {
  writeJson(path.join(root, 'content/products', `${item.slug}.json`), {
    position,
    ...item,
    specs: specsList(item.specs)
  });
});

guides.topics.forEach((item, position) => {
  writeJson(path.join(root, 'content/topics', `${item.id}.json`), { position, ...item });
});

guides.guides.forEach((item, position) => {
  writeJson(path.join(root, 'content/guides', `${item.slug}.json`), {
    position,
    slug: item.slug,
    title: item.title,
    shortTitle: item.shortTitle || SHORT_TITLES[item.slug] || item.title,
    description: item.description,
    topic: item.topic,
    type: item.type,
    photo: item.photo,
    photoAlt: item.photoAlt || '',
    cover: item.cover || '',
    readingMinutes: item.readingMinutes,
    published: item.published,
    updated: item.updated,
    featured: item.featured,
    relatedProducts: item.relatedProducts || [],
    body: item.body || ''
  });
});

console.log(`Exported ${catalog.products.length} products, ${catalog.categories.length} categories and ${guides.guides.length} guides into content/.`);

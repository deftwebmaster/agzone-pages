/**
 * Publish Pages CMS content into the files the static site already reads,
 * and create missing product, category and guide pages.
 *
 *   node scripts/build.mjs
 *
 * Existing hand-built pages are left in place. Pages this script creates are
 * marked agz:generated and refreshed on the next run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://aquagearzone.com';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const mediaPath = (src) => String(src || '').replace(/^\/+/, '');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeIfChanged(file, contents) {
  const next = contents.endsWith('\n') ? contents : `${contents}\n`;
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === next) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, next);
  return true;
}

function readCollection(dir) {
  const folder = path.join(root, 'content', dir);
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .map((name) => readJson(path.join(folder, name)));
}

function byPosition(items) {
  return [...items].sort((a, b) => (Number(a.position) || 0) - (Number(b.position) || 0) || String(a.name || a.title || a.slug).localeCompare(String(b.name || b.title || b.slug)));
}

function requireSlug(value, label) {
  if (!SLUG.test(value || '')) throw new Error(`${label} "${value}" must be lowercase words separated by hyphens.`);
  return value;
}

function specsObject(specs) {
  if (!Array.isArray(specs)) return specs || {};
  const out = {};
  for (const row of specs) {
    if (row?.name) out[row.name] = row.value ?? '';
  }
  return out;
}

function publicGallery(items) {
  return (items || []).map((item) => item.photo
    ? { photo: item.photo, alt: item.alt || '', caption: item.caption || '' }
    : {
        src: mediaPath(item.src), alt: item.alt || '', caption: item.caption || '',
        ...(item.manufacturer && { manufacturer: true })
      });
}

function loadContent() {
  const meta = readJson(path.join(root, 'content/catalog.json'));
  const categories = byPosition(readCollection('categories')).map((item) => {
    requireSlug(item.id, 'Category id');
    return {
      id: item.id,
      name: item.name,
      shortName: item.shortName,
      tagline: item.tagline,
      description: item.description,
      intro: item.intro,
      photo: item.photo,
      photoAlt: item.photoAlt
    };
  });
  const setups = byPosition(readCollection('setups')).map((item) => {
    requireSlug(item.id, 'Setup id');
    return { id: item.id, name: item.name };
  });
  const retailers = byPosition(readCollection('retailers')).map((item) => {
    requireSlug(item.id, 'Retailer id');
    return {
      id: item.id,
      name: item.name,
      website: item.website || null,
      affiliateProgram: item.affiliateProgram || null,
      status: item.status,
      note: item.note || ''
    };
  });
  const products = byPosition(readCollection('products')).map((item) => {
    requireSlug(item.slug, 'Product slug');
    return {
      id: item.id,
      slug: item.slug,
      name: item.name,
      brand: item.brand,
      category: item.category,
      setups: item.setups || [],
      featured: Boolean(item.featured),
      summary: item.summary,
      description: item.description,
      features: item.features || [],
      specs: specsObject(item.specs),
      tankSize: {
        minGallons: item.tankSize?.minGallons ?? null,
        maxGallons: item.tankSize?.maxGallons ?? null,
        note: item.tankSize?.note || ''
      },
      suitableFor: item.suitableFor || [],
      pros: item.pros || [],
      limitations: item.limitations || [],
      image: {
        src: mediaPath(item.image?.src), alt: item.image?.alt || '',
        ...(item.image?.manufacturer && { manufacturer: true })
      },
      gallery: publicGallery(item.gallery),
      offers: (item.offers || []).map((offer) => ({
        retailer: offer.retailer,
        url: offer.url || null,
        affiliate: Boolean(offer.affiliate),
        lastChecked: offer.lastChecked || null
      })),
      relatedGuides: item.relatedGuides || [],
      tags: item.tags || [],
      demo: Boolean(item.demo)
    };
  });
  const topics = byPosition(readCollection('topics')).map((item) => {
    requireSlug(item.id, 'Topic id');
    return { id: item.id, name: item.name };
  });
  const guides = byPosition(readCollection('guides')).map((item) => {
    requireSlug(item.slug, 'Guide slug');
    const guide = {
      slug: item.slug,
      title: item.title,
      shortTitle: item.shortTitle || item.title,
      description: item.description,
      topic: item.topic,
      type: item.type,
      photo: item.photo || '',
      photoAlt: item.photoAlt || '',
      readingMinutes: item.readingMinutes,
      published: item.published,
      updated: item.updated,
      featured: Boolean(item.featured),
      relatedProducts: item.relatedProducts || [],
      relatedGuides: item.relatedGuides || []
    };
    if (item.cover) guide.cover = mediaPath(item.cover);
    if (item.body && String(item.body).trim()) guide.body = item.body;
    return guide;
  });

  const seen = new Set();
  for (const product of products) {
    if (seen.has(product.slug)) throw new Error(`Duplicate product slug "${product.slug}".`);
    seen.add(product.slug);
    if (!categories.some((cat) => cat.id === product.category)) throw new Error(`Product "${product.slug}" uses unknown category "${product.category}".`);
  }

  if (!products.length) throw new Error('content/products is empty. Refusing to overwrite data/products.json.');

  return {
    catalog: {
      schemaVersion: meta.schemaVersion ?? 1,
      updated: meta.updated,
      notice: meta.notice,
      categories,
      setups,
      retailers,
      products
    },
    guides: {
      schemaVersion: 1,
      updated: meta.updated,
      topics,
      guides
    }
  };
}

function chrome(canonicalPath) {
  const html = fs.readFileSync(path.join(root, 'products/index.html'), 'utf8');
  const start = html.indexOf('<a class="skip-link"');
  const main = html.indexOf('<main');
  const afterMain = html.indexOf('</main>') + '</main>'.length;
  const end = html.lastIndexOf('</body>');
  if (start < 0 || main < 0 || end < 0) throw new Error('Could not read the shared page chrome from the catalog.');
  const forDetailPage = (fragment) => fragment.replace(/\b(href|src|action)="\.\.\//g, '$1="../../');
  let before = forDetailPage(html.slice(start, main));
  if (canonicalPath.startsWith('/guides/')) {
    before = before
      .replace('href="../../products/" aria-current="page"', 'href="../../products/"')
      .replace('<a class="nav-link" href="../../guides/">', '<a class="nav-link" href="../../guides/" aria-current="page">');
  }
  return { before, after: forDetailPage(html.slice(afterMain, end)) };
}

function page({ title, description, canonicalPath, ogType, image, imageAlt, preload, bodyAttrs, main, jsonLd }) {
  const shell = chrome(canonicalPath);
  const url = `${SITE}${canonicalPath}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#092B3C">
<link rel="icon" href="../../assets/images/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="../../assets/images/apple-touch-icon.png">
<link rel="manifest" href="../../site.webmanifest">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="AquaGearZone">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(imageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${esc(imageAlt)}">
<link rel="preload" href="../../assets/fonts/manrope-latin-wght.woff2" as="font" type="font/woff2" crossorigin>
${preload || ''}
<link rel="stylesheet" href="../../assets/css/main.css">
<script>document.documentElement.classList.add('js')</script>
<script type="module" src="../../assets/js/main.js"></script>
${jsonLd || ''}
<!-- agz:generated -->
</head>
<body ${bodyAttrs}>
${shell.before}<main id="main"${main.attrs || ''}>
${main.html}
</main>${shell.after}</body>
</html>
`;
}

function ogFor(photo, alt) {
  const file = photo ? `assets/images/photos/og-${photo}.jpg` : '';
  if (file && fs.existsSync(path.join(root, file))) return { src: `${SITE}/${file}`, alt: alt || '' };
  return { src: `${SITE}/assets/images/photos/og-default.jpg`, alt: 'A nature-style aquascape with driftwood and lush green plants' };
}

function writeGenerated(file, html) {
  if (fs.existsSync(file) && !fs.readFileSync(file, 'utf8').includes('agz:generated')) return false;
  return writeIfChanged(file, html);
}

function productPage(product, category) {
  const og = ogFor(category?.photo, category?.photoAlt);
  const description = `${product.summary} Specs, suitable setups, pros and limitations.`;
  const title = `${product.name} — ${product.brand} | AquaGearZone`;
  const features = (product.features || []).map((feature) => `<li>${esc(feature)}</li>`).join('');
  return page({
    title,
    description,
    canonicalPath: `/products/${product.slug}/`,
    ogType: 'product',
    image: og.src,
    imageAlt: og.alt,
    preload: `<link rel="preload" href="../../data/products.json" as="fetch" crossorigin>\n<link rel="preload" href="../../${mediaPath(product.image.src)}" as="image">`,
    bodyAttrs: 'data-page="product" data-dynamic="true"',
    main: {
      attrs: ` data-product-slug="${esc(product.slug)}"`,
      html: `<div class="container"><div class="product-skeleton" aria-hidden="true"><div class="skeleton"></div><div class="skeleton"></div></div></div>
<noscript><div class="container section">
  <nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="../../">Home</a></li><li><a href="../../products/">Products</a></li>${category ? `<li><a href="../../categories/${category.id}/">${esc(category.name)}</a></li>` : ''}<li><span aria-current="page">${esc(product.name)}</span></li></ol></nav>
  <p class="product-info__brand">${esc(product.brand)}</p><h1>${esc(product.name)}</h1><p class="lead">${esc(product.description)}</p>
  ${features ? `<ul>${features}</ul>` : ''}
  <p class="notice">Enable JavaScript to see the full product page with specifications and retailer links.</p>
</div></noscript>`
    }
  });
}

function guidePage(guide, data) {
  const og = ogFor(guide.photo, guide.photoAlt);
  const title = `${guide.title} | AquaGearZone`;
  const relatedProducts = guide.relatedProducts
    .map((slug) => data.catalog.products.find((product) => product.slug === slug)).filter(Boolean);
  const relatedGuides = guide.relatedGuides
    .filter((slug) => slug !== guide.slug)
    .map((slug) => data.guides.guides.find((item) => item.slug === slug)).filter(Boolean);
  return page({
    title,
    description: guide.description,
    canonicalPath: `/guides/${guide.slug}/`,
    ogType: 'article',
    image: og.src,
    imageAlt: og.alt,
    preload: `<link rel="preload" href="../../data/guides.json" as="fetch" crossorigin>`,
    bodyAttrs: 'data-page="guide" data-dynamic="true"',
    main: {
      attrs: ` data-guide-slug="${esc(guide.slug)}"`,
      html: `<div class="container"><div class="product-skeleton" aria-hidden="true"><div class="skeleton"></div></div></div>
<noscript><div class="container section">
  <nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="../../">Home</a></li><li><a href="../../guides/">Guides</a></li><li><span aria-current="page">${esc(guide.title)}</span></li></ol></nav>
  <h1>${esc(guide.title)}</h1>
  <p class="lead">${esc(guide.description)}</p>
  <p class="notice">Enable JavaScript to read the full guide.</p>
  ${relatedProducts.length ? `<h2>Gear in this guide</h2><ul>${productLinks(relatedProducts, '../../')}</ul>` : ''}
  ${relatedGuides.length ? `<h2>Related guides</h2><ul>${relatedGuides.map((item) => `<li><a href="../../guides/${item.slug}/">${esc(item.title)}</a></li>`).join('')}</ul>` : ''}
</div></noscript>`
    }
  });
}

function productLinks(products, prefix, summaries = false) {
  return products.map((product) => {
    const summary = summaries ? ` — ${esc(product.summary)}` : '';
    return `<li><a href="${prefix}products/${product.slug}/">${esc(product.name)}</a>${summary}</li>`;
  }).join('');
}

function categoryPage(category, catalog, credits) {
  const og = ogFor(category.photo, category.photoAlt);
  const credit = (credits.images || []).find((item) => item.file === category.photo);
  const products = catalog.products.filter((product) => product.category === category.id);
  const others = catalog.categories.filter((item) => item.id !== category.id);
  const title = `${category.name} | AquaGearZone`;
  const photo = category.photo
    ? `<img src="../../assets/images/photos/${category.photo}-1200.webp" srcset="../../assets/images/photos/${category.photo}-480.webp 480w, ../../assets/images/photos/${category.photo}-800.webp 800w, ../../assets/images/photos/${category.photo}-1200.webp 1200w" sizes="100vw" alt="" fetchpriority="high" decoding="async">`
    : '';
  const creditHtml = credit ? `<p class="page-header__credit">Photo: ${esc(credit.author)}, ${esc(credit.license)}</p>` : '';
  const noscript = productLinks(products, '../../', true);
  const pager = others.map((item) => `<li><a href="../../categories/${item.id}/">${item.photo ? `<img src="../../assets/images/photos/${item.photo}-thumb.webp" alt="" width="52" height="52" loading="lazy">` : ''}${esc(item.name)}</a></li>`).join('');
  return page({
    title,
    description: category.description,
    canonicalPath: `/categories/${category.id}/`,
    ogType: 'website',
    image: og.src,
    imageAlt: og.alt,
    preload: `<link rel="preload" href="../../data/products.json" as="fetch" crossorigin>`,
    bodyAttrs: `data-page="category" data-category="${esc(category.id)}" data-dynamic="true"`,
    jsonLd: `<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'CollectionPage', name: category.name, description: category.description, url: `${SITE}/categories/${category.id}/` },
        { '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
          { '@type': 'ListItem', position: 2, name: 'Categories', item: `${SITE}/categories/` },
          { '@type': 'ListItem', position: 3, name: category.name, item: `${SITE}/categories/${category.id}/` }
        ] }
      ]
    })}</script>`,
    main: {
      attrs: '',
      html: `<section class="page-header${photo ? ' page-header--photo' : ''}">
  ${photo}
  <div class="container">
    <nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="../../">Home</a></li><li><a href="../../categories/">Categories</a></li><li><span aria-current="page">${esc(category.name)}</span></li></ol></nav>
    <h1>${esc(category.name)}</h1>
    <p class="lead">${esc(category.intro || category.description)}</p>
  </div>
  ${creditHtml}
</section>
<section class="section section--tight" aria-labelledby="cat-products-title">
  <div class="container">
    <div class="flex-between" style="margin-bottom:1.5rem">
      <div><h2 id="cat-products-title" style="margin:0">${esc(category.name)} products</h2><p class="toolbar__count" id="category-count" aria-live="polite" style="margin-top:.25rem">Loading products…</p></div>
      <div class="toolbar__sort"><label for="category-sort">Sort by</label><select class="select" id="category-sort"><option value="featured">Featured</option><option value="name-asc">Name: A–Z</option><option value="name-desc">Name: Z–A</option></select></div>
    </div>
    <ul class="product-grid" id="category-grid" aria-busy="true" aria-label="${esc(category.name)} products">
      <li aria-hidden="true"><div class="skeleton skeleton-card"></div></li><li aria-hidden="true"><div class="skeleton skeleton-card"></div></li><li aria-hidden="true"><div class="skeleton skeleton-card"></div></li><li aria-hidden="true"><div class="skeleton skeleton-card"></div></li>
    </ul>
    <noscript><ul>${noscript}</ul></noscript>
    <p class="mt-2"><a class="link-arrow" href="../../products/?category=${category.id}">Search and filter within ${esc(category.name.toLowerCase())}</a></p>
  </div>
</section>
<section class="section section--tight" aria-labelledby="other-cats">
  <div class="container">
    <h2 id="other-cats" style="font-size:var(--fs-xl)">Explore other categories</h2>
    <ul class="cat-pager">${pager}</ul>
  </div>
</section>`
    }
  });
}

function publishPages(data) {
  const creditsPath = path.join(root, 'data/image-credits.json');
  const credits = fs.existsSync(creditsPath) ? readJson(creditsPath) : { images: [] };
  const categories = new Map(data.catalog.categories.map((category) => [category.id, category]));
  let written = 0;
  for (const product of data.catalog.products) {
    const file = path.join(root, 'products', product.slug, 'index.html');
    if (writeGenerated(file, productPage(product, categories.get(product.category)))) written += 1;
  }
  for (const guide of data.guides.guides) {
    const file = path.join(root, 'guides', guide.slug, 'index.html');
    if (writeGenerated(file, guidePage(guide, data))) written += 1;
  }
  for (const category of data.catalog.categories) {
    const file = path.join(root, 'categories', category.id, 'index.html');
    if (writeGenerated(file, categoryPage(category, data.catalog, credits))) written += 1;
  }
  return written;
}

function updateCatalogFallbacks(catalog) {
  const update = (file, links) => {
    const html = fs.readFileSync(file, 'utf8');
    writeIfChanged(file, html.replace(
      /(<!-- catalog-links -->)[\s\S]*?(<!-- \/catalog-links -->)/,
      () => `<!-- catalog-links --><ul>${links}</ul><!-- /catalog-links -->`
    ));
  };
  update(path.join(root, 'products/index.html'), productLinks(catalog.products, '../'));
  for (const category of catalog.categories) {
    const products = catalog.products.filter((product) => product.category === category.id);
    update(path.join(root, 'categories', category.id, 'index.html'), productLinks(products, '../../', true));
  }
}

function updateGuideArchive(guides) {
  const file = path.join(root, 'guides/index.html');
  const html = fs.readFileSync(file, 'utf8');
  const links = guides.map((guide) =>
    `<li><a href="../guides/${guide.slug}/">${esc(guide.title)}</a></li>`
  ).join('\n');
  writeIfChanged(file, html.replace(
    /(<!-- guide-links -->)[\s\S]*?(<!-- \/guide-links -->)/,
    () => `<!-- guide-links -->\n${links}\n<!-- /guide-links -->`
  ));
}

function prune(dir, valid) {
  const folder = path.join(root, dir);
  if (!fs.existsSync(folder)) return;
  for (const name of fs.readdirSync(folder)) {
    const index = path.join(folder, name, 'index.html');
    if (!fs.existsSync(index)) continue;
    const html = fs.readFileSync(index, 'utf8');
    if (!html.includes('agz:generated')) continue;
    if (!valid.has(name)) fs.rmSync(path.join(folder, name), { recursive: true, force: true });
  }
}

function updateSitemap(data) {
  const file = path.join(root, 'sitemap.xml');
  let xml = fs.readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => {
      const route = line.match(/<loc>https:\/\/aquagearzone\.com\/(products|categories|guides)\/([a-z0-9-]+)\/<\/loc>/);
      return !route || fs.existsSync(path.join(root, route[1], route[2], 'index.html'));
    })
    .join('\n');
  const lastmod = data.catalog.updated || new Date().toISOString().slice(0, 10);
  const add = (loc, changefreq, priority, modified) => {
    const location = `<loc>${loc}</loc>`;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(modified || '') ? modified : '';
    if (xml.includes(location)) {
      if (date) xml = xml.replaceAll(/<url>[^\n]*?<\/url>/g, (entry) =>
        entry.includes(location) ? entry.replace(/<lastmod>[^<]*<\/lastmod>/, `<lastmod>${date}</lastmod>`) : entry);
      return;
    }
    const line = `  <url>${location}<lastmod>${date || lastmod}</lastmod><changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>\n`;
    xml = xml.replace('</urlset>', `${line}</urlset>`);
  };
  for (const product of data.catalog.products) add(`${SITE}/products/${product.slug}/`, 'monthly', product.featured ? '0.8' : '0.7');
  for (const category of data.catalog.categories) add(`${SITE}/categories/${category.id}/`, 'weekly', '0.8');
  for (const guide of data.guides.guides) add(`${SITE}/guides/${guide.slug}/`, 'monthly', '0.7', guide.updated || guide.published);
  writeIfChanged(file, xml);
}

const data = loadContent();
const dataChanged = [
  writeIfChanged(path.join(root, 'data/products.json'), `${JSON.stringify(data.catalog, null, 2)}\n`),
  writeIfChanged(path.join(root, 'data/guides.json'), `${JSON.stringify(data.guides, null, 2)}\n`)
].filter(Boolean).length;
const pages = publishPages(data);
updateCatalogFallbacks(data.catalog);
updateGuideArchive(data.guides.guides);
prune('products', new Set(data.catalog.products.map((product) => product.slug)));
prune('guides', new Set(data.guides.guides.map((guide) => guide.slug)));
prune('categories', new Set(data.catalog.categories.map((category) => category.id)));
updateSitemap(data);
console.log(`Published ${data.catalog.products.length} products and ${data.guides.guides.length} guides. Data files rewritten: ${dataChanged}. Generated pages written: ${pages}.`);

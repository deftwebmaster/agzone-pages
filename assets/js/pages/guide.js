/**
 * Article pages. A shell with [data-guide-slug] is filled from data/guides.json.
 * Static articles are enhanced in place:
 *  - [data-product-inline="slug"]  → inline product recommendation card
 *  - [data-related-products="a,b"] → product card grid
 *  - [data-related-guides="a,b"]   → guide card grid
 *  - [[product:slug]] and [[products:a,b]] tokens inside CMS body HTML
 *  - table of contents scroll-spy
 * Each placeholder contains a plain link fallback, so articles still work
 * without JavaScript.
 */
import { getCatalog, getGuides } from '../modules/data.js';
import { productInline, productCard, guideCard, guideImage } from '../modules/cards.js';
import { esc, url, absoluteUrl } from '../modules/site.js';
import { icons } from '../modules/icons.js';
import { SITE_CONFIG } from '../config.js';

export default async function initGuide() {
  const root = document.querySelector('[data-guide-slug]');
  if (root && !root.querySelector('.prose')) {
    await renderGuide(root);
  }
  enhanceEmbeds();
  initToc();
}

async function renderGuide(root) {
  const slug = root.dataset.guideSlug || '';
  let catalog, guides;
  try {
    [catalog, guides] = await Promise.all([getCatalog(), getGuides()]);
  } catch {
    root.innerHTML = `<div class="container section"><div class="empty-state"><h1>Guide unavailable</h1><p>We couldn't load this guide right now. Please refresh, or <a href="${url('guides/')}">browse the guides</a>.</p></div></div>`;
    return;
  }
  const g = guides.guideBySlug.get(slug);
  if (!g) {
    root.innerHTML = `<div class="container section"><div class="empty-state"><h1>Guide not found</h1><p>This guide may have been renamed or removed. <a href="${url('guides/')}">Browse all guides</a>.</p></div></div>`;
    return;
  }

  document.title = `${g.title} | AquaGearZone`;
  const topic = guides.topicById.get(g.topic)?.name || '';
  const img = guideImage(g, 1200);
  const related = (g.relatedProducts || []).map((s) => catalog.productBySlug.get(s)).filter(Boolean);
  const relatedGuides = [...new Set(g.relatedGuides || [])]
    .filter((s) => s !== slug)
    .map((s) => guides.guideBySlug.get(s))
    .filter(Boolean);
  const prepared = prepareHtml(g.body || '', catalog);
  if (related.length) prepared.headings.push({ id: 'related-gear', text: 'Gear in this guide', level: 'h2' });
  if (relatedGuides.length) prepared.headings.push({ id: 'related-guides', text: 'Related guides', level: 'h2' });
  const toc = prepared.headings.length
    ? `<nav class="toc" aria-label="On this page" data-toc><h2>On this page</h2><ol>${prepared.headings.map((h) => `<li><a href="#${h.id}">${esc(h.text)}</a></li>`).join('')}</ol></nav>`
    : '';
  const updated = formatDate(g.updated || g.published);

  root.innerHTML = `
  <header class="article-header">
    <div class="container">
      <nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="${url('')}">Home</a></li><li><a href="${url('guides/')}">Guides</a></li><li><span aria-current="page">${esc(g.shortTitle || g.title)}</span></li></ol></nav>
      <div class="article-meta"><span class="pill">${esc(topic)}</span><span>${esc(g.type)}</span><span>${icons.clock} ${g.readingMinutes} min read</span>${updated ? `<span>Updated ${esc(updated)}</span>` : ''}</div>
      <h1>${esc(g.title)}</h1>
      <p class="lead">${esc(g.description)}</p>
    </div>
  </header>
  <figure class="article-hero container">
    <img src="${img.src}" ${img.srcset ? `srcset="${img.srcset}"` : ''} sizes="(min-width: 800px) 1100px, 100vw" alt="${esc(g.photoAlt || '')}" width="1200" height="640" decoding="async">
  </figure>
  <div class="container article-layout">
    ${toc}
    <article class="prose">
      ${prepared.html}
      ${related.length ? `<h2 id="related-gear">Gear in this guide</h2><ul class="product-grid">${related.map((p) => productCard(p, catalog)).join('')}</ul>` : ''}
      ${relatedGuides.length ? `<h2 id="related-guides">Related guides</h2><ul class="guide-grid">${relatedGuides.map((guide) => guideCard(guide, guides)).join('')}</ul>` : ''}
    </article>
  </div>`;

  injectGuideData(g, topic);
}

function enhanceEmbeds() {
  let catalog, guides;
  Promise.all([getCatalog(), getGuides()]).then(([c, g]) => {
    catalog = c;
    guides = g;
    document.querySelectorAll('[data-product-inline]').forEach((el) => {
      const p = catalog.productBySlug.get(el.dataset.productInline);
      if (p) el.outerHTML = productInline(p);
    });
    document.querySelectorAll('[data-related-products]').forEach((el) => {
      const items = el.dataset.relatedProducts.split(',').map((s) => catalog.productBySlug.get(s.trim())).filter(Boolean);
      if (items.length) el.innerHTML = items.map((p) => productCard(p, catalog)).join('');
    });
    document.querySelectorAll('[data-related-guides]').forEach((el) => {
      const items = el.dataset.relatedGuides.split(',').map((s) => guides.guideBySlug.get(s.trim())).filter(Boolean);
      if (items.length) el.innerHTML = items.map((guide) => guideCard(guide, guides)).join('');
    });
  }).catch(() => {
    // static fallbacks remain
  });
}

function expandTokens(html, catalog) {
  return String(html).replace(/\[\[(products?):([a-z0-9,-]+)\]\]/g, (match, kind, list) => {
    const items = list.split(',').map((s) => catalog.productBySlug.get(s.trim())).filter(Boolean);
    if (!items.length) return '';
    if (kind === 'products') return `<ul class="product-grid">${items.map((p) => productCard(p, catalog)).join('')}</ul>`;
    return items.map((p) => productInline(p)).join('');
  });
}

function prepareHtml(html, catalog) {
  const doc = new DOMParser().parseFromString(`<div id="agz-root">${expandTokens(html, catalog)}</div>`, 'text/html');
  const root = doc.getElementById('agz-root');
  root.querySelectorAll('script, style, iframe, object, embed, link, meta').forEach((node) => node.remove());
  root.querySelectorAll('*').forEach((el) => {
    [...el.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) el.removeAttribute(attr.name);
      if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value)) el.removeAttribute(attr.name);
    });
  });
  const used = new Set(['related-gear', 'related-guides']);
  const headings = [...root.querySelectorAll('h2, h3')].map((heading) => {
    const base = slugify(heading.textContent) || 'section';
    let id = base;
    let n = 2;
    while (used.has(id) || doc.getElementById(id)) {
      id = `${base}-${n++}`;
    }
    used.add(id);
    heading.id = id;
    return { id, text: heading.textContent.trim(), level: heading.tagName.toLowerCase() };
  });
  return { html: root.innerHTML, headings };
}

function slugify(value) {
  return String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

function formatDate(iso) {
  if (!iso) return '';
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function injectGuideData(g, topic) {
  const pageUrl = absoluteUrl(`guides/${g.slug}/`, SITE_CONFIG.siteUrl);
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: g.title,
        description: g.description,
        datePublished: g.published,
        dateModified: g.updated || g.published,
        articleSection: topic,
        url: pageUrl,
        mainEntityOfPage: pageUrl
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: absoluteUrl('', SITE_CONFIG.siteUrl) },
          { '@type': 'ListItem', position: 2, name: 'Guides', item: absoluteUrl('guides/', SITE_CONFIG.siteUrl) },
          { '@type': 'ListItem', position: 3, name: g.title, item: pageUrl }
        ]
      }
    ]
  };
  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(data);
  document.head.appendChild(script);
}

function initToc() {
  const toc = document.querySelector('[data-toc]');
  if (!toc || !('IntersectionObserver' in window)) return;
  const links = [...toc.querySelectorAll('a[href^="#"]')];
  const targets = links.map((a) => document.getElementById(a.hash.slice(1))).filter(Boolean);
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) links.forEach((a) => a.classList.toggle('is-active', a.hash === `#${e.target.id}`));
    });
  }, { rootMargin: '-20% 0px -70% 0px' });
  targets.forEach((t) => io.observe(t));
}

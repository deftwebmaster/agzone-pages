import { getCatalog, getGuides } from '../modules/data.js';
import { productInline, productCard, guideCard, guideImage } from '../modules/cards.js';
import { esc, url, absoluteUrl } from '../modules/site.js';
import { icons } from '../modules/icons.js';
import { SITE_CONFIG } from '../config.js';

export default function initGuide() {
  if (!document.querySelector('[data-guide-prerendered]')) enhanceEmbeds();
  initToc();
}

export function renderGuide(g, catalog, guides, parse) {
  const topic = guides.topicById.get(g.topic)?.name || '';
  const img = guideImage(g, 1200);
  const related = (g.relatedProducts || []).map((s) => catalog.productBySlug.get(s)).filter(Boolean);
  const relatedGuides = [...new Set(g.relatedGuides || [])]
    .filter((s) => s !== g.slug)
    .map((s) => guides.guideBySlug.get(s))
    .filter(Boolean);
  const prepared = prepareHtml(g.body || '', catalog, parse);
  if (related.length) prepared.headings.push({ id: 'related-gear', text: 'Gear in this guide', level: 'h2' });
  if (relatedGuides.length) prepared.headings.push({ id: 'related-guides', text: 'Related guides', level: 'h2' });
  const toc = prepared.headings.length
    ? `<nav class="toc" aria-label="On this page" data-toc><h2>On this page</h2><ol>${prepared.headings.map((h) => `<li><a href="#${h.id}">${esc(h.text)}</a></li>`).join('')}</ol></nav>`
    : '';
  const date = g.updated || g.published;
  const updated = formatDate(date);

  return `
  <header class="article-header">
    <div class="container">
      <nav class="breadcrumbs" aria-label="Breadcrumb"><ol><li><a href="${url('')}">Home</a></li><li><a href="${url('guides/')}">Guides</a></li><li><span aria-current="page">${esc(g.shortTitle || g.title)}</span></li></ol></nav>
      <div class="article-meta"><span class="pill">${esc(topic)}</span><span>${esc(g.type)}</span><span>${icons.clock} ${g.readingMinutes} min read</span>${updated ? `<time datetime="${esc(date)}">Updated ${esc(updated)}</time>` : ''}</div>
      <h1>${esc(g.title)}</h1>
      <p class="article-byline">By <a href="${url('about/')}">AquaGearZone</a></p>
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

function prepareHtml(html, catalog, parse) {
  const allowedTags = new Set([
    'a', 'blockquote', 'br', 'caption', 'code', 'dd', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure',
    'h2', 'h3', 'h4', 'hr', 'img', 'input', 'label', 'li', 'ol', 'p', 'pre', 'span', 'strong', 'table',
    'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul'
  ]);
  const allowedAttributes = new Set([
    'alt', 'aria-label', 'class', 'colspan', 'data-product-inline', 'for', 'height', 'href',
    'id', 'role', 'rowspan', 'scope', 'src', 'tabindex', 'type', 'width'
  ]);
  const raw = parse(html);
  raw.querySelectorAll('*').forEach((el) => {
    if (!allowedTags.has(el.localName) || (el.localName === 'input' && el.getAttribute('type') !== 'checkbox')) {
      el.remove();
      return;
    }
    for (const { name, value } of [...el.attributes]) {
      if (!allowedAttributes.has(name) || !isContentAttributeAllowed(name, value)) el.removeAttribute(name);
    }
  });

  const root = parse(expandTokens(raw.innerHTML, catalog));
  root.querySelectorAll('[data-product-inline]').forEach((el) => {
    const product = catalog.productBySlug.get(el.getAttribute('data-product-inline'));
    if (product) el.outerHTML = productInline(product);
  });
  const used = new Set(['related-gear', 'related-guides']);
  const headings = [...root.querySelectorAll('h2, h3')].map((heading) => {
    const base = slugify(heading.textContent) || 'section';
    let id = base;
    let n = 2;
    while (used.has(id) || root.querySelector(`[id="${id}"]`)) {
      id = `${base}-${n++}`;
    }
    used.add(id);
    heading.id = id;
    return { id, text: heading.textContent.trim(), level: heading.tagName.toLowerCase() };
  });
  return { html: root.innerHTML, headings };
}

function isContentAttributeAllowed(name, value) {
  if (name !== 'href' && name !== 'src') return true;
  try {
    return ['http:', 'https:', ...(name === 'href' ? ['mailto:'] : [])].includes(new URL(value, SITE_CONFIG.siteUrl).protocol);
  } catch {
    return false;
  }
}

function slugify(value) {
  return String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

function formatDate(iso) {
  if (!iso) return '';
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function guideStructuredData(g, topic) {
  const pageUrl = absoluteUrl(`guides/${g.slug}/`, SITE_CONFIG.siteUrl);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: g.title,
        description: g.description,
        datePublished: g.published,
        dateModified: g.updated || g.published,
        articleSection: topic,
        author: { '@type': 'Organization', name: 'AquaGearZone', url: absoluteUrl('about/', SITE_CONFIG.siteUrl) },
        image: new URL(guideImage(g, 1200).src, SITE_CONFIG.siteUrl).href,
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

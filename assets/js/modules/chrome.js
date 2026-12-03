/**
 * Keeps navigation, footers and category grids aligned with the catalog.
 * Static HTML stays as the no-JS fallback. When the CMS adds, renames or
 * removes a category or guide, these lists update after the JSON loads.
 */
import { getCatalog, getGuides } from './data.js';
import { categoryUrl, guideUrl } from './cards.js';
import { esc, photoSrc, photoSrcset, photoThumb, mediaPath, url } from './site.js';
import { icons } from './icons.js';

function segment(href, section) {
  try {
    const parts = new URL(href, location.href).pathname.split('/').filter(Boolean);
    const i = parts.lastIndexOf(section);
    return i >= 0 ? decodeURIComponent(parts[i + 1] || '') : '';
  } catch {
    return '';
  }
}

function sameIds(current, next) {
  return current.length === next.length && current.every((id, i) => id === next[i]);
}

function categoryLabel(anchor, cat) {
  const strong = anchor.querySelector('strong');
  const heading = anchor.querySelector('h2, h3');
  if (strong) strong.textContent = cat.name;
  else if (heading) heading.textContent = cat.name;
  else anchor.textContent = cat.name;
  const tagline = anchor.querySelector('span span');
  if (tagline && cat.tagline) tagline.textContent = cat.tagline;
}

function megaItem(cat) {
  const thumb = cat.cover ? url(mediaPath(cat.cover)) : photoThumb(cat.photo);
  return `<li><a class="mega__link" href="${categoryUrl(cat.id)}"><img src="${thumb}" alt="" width="56" height="56" loading="lazy" decoding="async"><span><strong>${esc(cat.name)}</strong><span>${esc(cat.tagline || '')}</span></span></a></li>`;
}

function syncMega(catalog) {
  const list = document.querySelector('.mega__list');
  if (!list) return;
  const ids = catalog.categories.map((c) => c.id);
  const current = [...list.querySelectorAll('a')].map((a) => segment(a.getAttribute('href'), 'categories'));
  if (sameIds(current, ids)) {
    list.querySelectorAll('a').forEach((a) => {
      const cat = catalog.categoryById.get(segment(a.getAttribute('href'), 'categories'));
      if (cat) categoryLabel(a, cat);
    });
    return;
  }
  list.innerHTML = catalog.categories.map(megaItem).join('');
}

function syncFooter(catalog, guides) {
  document.querySelectorAll('.footer-col').forEach((col) => {
    const heading = col.querySelector('h2')?.textContent.trim();
    const list = col.querySelector('ul');
    if (!list) return;
    if (heading === 'Shop') syncShop(list, catalog);
    if (heading === 'Guides') syncGuides(list, guides);
  });
}

function syncShop(list, catalog) {
  const ids = catalog.categories.map((c) => c.id);
  const links = [...list.querySelectorAll('a')];
  const current = links.map((a) => segment(a.getAttribute('href'), 'categories')).filter(Boolean);
  if (sameIds(current, ids)) {
    links.forEach((a) => {
      const cat = catalog.categoryById.get(segment(a.getAttribute('href'), 'categories'));
      if (cat) a.textContent = cat.name;
    });
    return;
  }
  const all = links.find((a) => /\/products\/?$/.test(new URL(a.getAttribute('href'), location.href).pathname));
  list.innerHTML = catalog.categories.map((c) => `<li><a href="${categoryUrl(c.id)}">${esc(c.name)}</a></li>`).join('')
    + `<li><a href="${all ? all.getAttribute('href') : url('products/')}">All products</a></li>`;
}

function syncGuides(list, guides) {
  const items = guides.guides.slice(0, 3);
  const ids = items.map((g) => g.slug);
  const links = [...list.querySelectorAll('a')];
  const current = links.map((a) => segment(a.getAttribute('href'), 'guides')).filter(Boolean);
  if (sameIds(current, ids)) {
    links.forEach((a) => {
      const g = guides.guideBySlug.get(segment(a.getAttribute('href'), 'guides'));
      if (g) a.textContent = g.shortTitle || g.title;
    });
    return;
  }
  const all = links.find((a) => /\/guides\/?$/.test(new URL(a.getAttribute('href'), location.href).pathname));
  list.innerHTML = items.map((g) => `<li><a href="${guideUrl(g)}">${esc(g.shortTitle || g.title)}</a></li>`).join('')
    + `<li><a href="${all ? all.getAttribute('href') : url('guides/')}">All guides</a></li>`;
}

function cardImage(cat) {
  if (cat.cover) return { src: url(mediaPath(cat.cover)), srcset: '' };
  if (!cat.photo) return { src: '', srcset: '' };
  return { src: photoSrc(cat.photo, 800), srcset: photoSrcset(cat.photo) };
}

function syncCardList(list, catalog, { heading, blurb }) {
  if (!list) return;
  const ids = catalog.categories.map((c) => c.id);
  const cards = [...list.querySelectorAll('a.cat-card')];
  const current = cards.map((a) => segment(a.getAttribute('href'), 'categories'));
  cards.forEach((a) => {
    const id = segment(a.getAttribute('href'), 'categories');
    const cat = catalog.categoryById.get(id);
    if (!cat) a.closest('li')?.remove();
    else categoryLabel(a, cat);
  });
  if (sameIds(current.filter((id) => catalog.categoryById.has(id)), ids)) return;
  const missing = catalog.categories.filter((c) => !current.includes(c.id));
  list.insertAdjacentHTML('beforeend', missing.map((c) => categoryCard(c, heading, blurb(c))).join(''));
}

function categoryCard(cat, heading, blurb) {
  const img = cardImage(cat);
  const style = heading === 'h2' ? ' style="color:#fff;font-size:1.4rem;margin:0 0 .3rem"' : '';
  return `<li><a class="cat-card" href="${categoryUrl(cat.id)}">${img.src ? `<img src="${img.src}" ${img.srcset ? `srcset="${img.srcset}"` : ''} sizes="(min-width: 720px) 50vw, 100vw" alt="" loading="lazy" decoding="async">` : ''}<div class="cat-card__text"><${heading}${style}>${esc(cat.name)}</${heading}><p>${esc(blurb)}</p></div><span class="cat-card__arrow" aria-hidden="true">${icons.arrow}</span></a></li>`;
}

function syncPagers(catalog) {
  const current = document.body.dataset.category;
  document.querySelectorAll('.cat-pager').forEach((list) => {
    const others = catalog.categories.filter((c) => c.id !== current);
    const ids = others.map((c) => c.id);
    const present = [...list.querySelectorAll('a')].map((a) => segment(a.getAttribute('href'), 'categories'));
    if (sameIds(present, ids)) {
      list.querySelectorAll('a').forEach((a) => {
        const cat = catalog.categoryById.get(segment(a.getAttribute('href'), 'categories'));
        if (cat) {
          const text = [...a.childNodes].find((n) => n.nodeType === Node.TEXT_NODE);
          if (text) text.textContent = cat.name;
        }
      });
      return;
    }
    list.innerHTML = others.map((c) => {
      const thumb = c.cover ? url(mediaPath(c.cover)) : photoThumb(c.photo);
      return `<li><a href="${categoryUrl(c.id)}"><img src="${thumb}" alt="" width="52" height="52" loading="lazy">${esc(c.name)}</a></li>`;
    }).join('');
  });
}

export function syncChrome() {
  Promise.all([getCatalog(), getGuides()]).then(([catalog, guides]) => {
    syncMega(catalog);
    syncFooter(catalog, guides);
    syncCardList(document.querySelector('.category-grid'), catalog, {
      heading: 'h3',
      blurb: (c) => c.tagline || c.description
    });
    syncCardList(document.querySelector('.cat-overview'), catalog, {
      heading: 'h2',
      blurb: (c) => c.description
    });
    syncPagers(catalog);
    const aside = document.querySelector('.mega__aside a.link-arrow');
    const featured = guides.guides.find((g) => g.featured) || guides.guides[0];
    if (aside && featured) aside.href = guideUrl(featured);
  }).catch(() => {
    // Static navigation remains usable when the catalog cannot be loaded.
  });
}

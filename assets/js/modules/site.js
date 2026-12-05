/**
 * Shared helpers: site root resolution, URL building and HTML escaping.
 * The site root is derived from this file's location, so the site works at a
 * domain root or inside a sub-folder without configuration.
 */
const ROOT = new URL('../../../', import.meta.url);

/** Drop a leading slash so CMS media paths stay relative to the site root. */
export function mediaPath(src) {
  return String(src || '').replace(/^\/+/, '');
}

/** Root-relative path for an internal resource, e.g. url('products/') -> '/products/'. */
export function url(path = '') {
  const u = new URL(mediaPath(path), ROOT);
  const pathname = ROOT.protocol === 'file:' ? '/' + u.pathname.slice(ROOT.pathname.length) : u.pathname;
  return pathname + u.search + u.hash;
}

/** Absolute URL (used for structured data). */
export function absoluteUrl(path = '', origin) {
  const clean = mediaPath(path);
  if (origin) {
    const rootPath = ROOT.pathname;
    return origin.replace(/\/$/, '') + new URL(clean, ROOT).pathname.replace(rootPath, '/');
  }
  return new URL(clean, ROOT).href;
}

/** Last path segment under a section, e.g. pathSlug('products') on /products/my-slug/. */
export function pathSlug(section) {
  const parts = location.pathname.split('/').filter(Boolean);
  const i = parts.lastIndexOf(section);
  const slug = i >= 0 ? decodeURIComponent(parts[i + 1] || '') : '';
  return slug && slug !== '_' ? slug : '';
}

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/** Responsive srcset for a locally stored photo (all photos ship 480/800/1200 widths). */
export function photoSrcset(name, widths = [480, 800, 1200]) {
  return widths.map((w) => `${url(`assets/images/photos/${name}-${w}.webp`)} ${w}w`).join(', ');
}
export const photoSrc = (name, w = 800) => url(`assets/images/photos/${name}-${w}.webp`);
export const photoThumb = (name) => url(`assets/images/photos/${name}-thumb.webp`);

export function debounce(fn, wait = 150) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), wait); };
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

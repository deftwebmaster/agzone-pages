# AquaGearZone.com — prototype (work in progress)

Static HTML/CSS/vanilla JS site. Upload the folder to any web host (domain root or a sub-folder).
Local preview: `python3 -m http.server 8765` in this folder, then open http://127.0.0.1:8765/.
After changing content in Pages CMS, run `node scripts/build.mjs` first so the preview includes the new pages.

## Structure
- `index.html`, `products/`, `products/<slug>/`, `categories/<id>/`, `guides/`, `about/`, policy pages, `404.html`
- `content/` — source files edited in Pages CMS (products, categories, guides, and the rest)
- `data/products.json` — published catalog (products, categories, setups, retailers). Includes manufacturer-sourced Hygger listings and clearly marked demonstrations
- `data/guides.json` — published guide metadata and article HTML; `data/image-credits.json` — photo licences (Wikimedia Commons)
- `assets/css/main.css` — design system; `assets/js/main.js` + `modules/` + `pages/` — ES modules
- `assets/js/config.js` — GA4 ID placeholder (empty = analytics disabled) and consent settings

## Editing content in Pages CMS
Products, categories, setups, retailers, guides and topics are edited in [Pages CMS](https://app.pagescms.org). The CMS writes one file per entry under `content/`. `.pages.yml` describes those forms.

The website still reads `data/products.json` and `data/guides.json`. Publish CMS edits into those files, and create any missing pages, with:

```bash
node scripts/build.mjs
```

Then preview with `python3 -m http.server 8765`. Cloudflare Pages builds the `main` branch with `node scripts/build-pages.mjs` and serves `dist`. That command runs the content build, then copies the public site files into `dist`. GitHub commits from Pages CMS trigger a new Cloudflare deployment.

Hand-built product and category pages are left alone. Pages the build creates are marked `agz:generated` and refreshed when you run it again. New products and categories get a real URL (`/products/<slug>/`, `/categories/<id>/`) only after the build. Edit guide articles as HTML in the `body` field. On its own line, `[[product:slug]]` inserts one product card and `[[products:slug-one,slug-two]]` inserts a row of them.

`scripts/export-content.mjs` copies the current `data/` JSON back into `content/`. It stops if content files already exist. Pass `--force` only when you mean to replace them.

## Status
See the end-of-session summary: guide article pages, apple-touch-icon/logo PNGs, .htaccess and final QA are still to do.

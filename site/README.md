# DropChat marketing site

Static site served at `https://dropchat.ishasystems.com/`. No build step, no
framework — plain HTML, Tailwind Play CDN, one custom stylesheet, one script.

## Structure

```
site/
├── index.html                     page markup (sections numbered in comments)
└── assets/
    ├── css/styles.css             custom CSS (keyframes, chat window, motion prefs)
    └── js/
        ├── tailwind.config.js     theme colours/fonts for the Play CDN
        └── app.js                 all interactions (IIFE, no dependencies)
```

`index.html` sections, in order: nav, hero, how it works, capabilities, live demo,
lead capture, training, conversation flow, pricing, FAQ, footer, booking modal,
info modal, floating launcher.

## Local development

Django serves the site so you test the real routing:

```bash
docker compose up -d --build web
open http://localhost:8005/          # landing page
open http://localhost:8005/preview   # widget demo page
```

`/assets/*` is served by `core.views.site_asset`. Because the image bakes the
files in, rebuild after editing HTML/CSS/JS. For CSS-only iteration you can also
open `site/index.html` directly in a browser (it is fully static).

## Cache busting

The stylesheet and scripts are requested with a `?v=` query. nginx serves
`/assets/` with `expires 1h`, so **bump the version in `index.html` whenever
you change a CSS or JS file** and redeploy — otherwise returning visitors keep
the old file for up to an hour.

## Deploying

Prod serves the HTML with nginx and the assets from disk:

```bash
rsync -a --delete site/ root@104.128.67.137:/var/www/dropchat/
```

nginx (`/etc/nginx/conf.d/dropchat.conf`):

- `location = /` → `root /var/www/dropchat; try_files /index.html`
- `location /assets/` → `root /var/www/dropchat;` with a 1h cache
- everything else (`/admin/`, `/api/`, `/static/`, `/preview`) proxies to Django

## Conventions

- **Prices are DropChat's own** ($9.99/mo flat). Isha Systems website design and
  hosting plans are a separate product and must not appear here as DropChat pricing.
- The demo chat in `app.js` is **simulated** — it never calls the API. Keep its
  answers in sync with the `DropChat` tenant's knowledge base in Django admin.
- Avoid apostrophes inside single-quoted JS strings in `app.js`; use the
  typographic `’` instead, or the whole script fails to parse.
- Keep `#hero-section`, `#live-demo`, `#lead-capture`, `#training`, `#pricing`
  ids — the nav scroll-spy and the launcher's hero-hiding observer depend on them.

import { site } from '../content/site';
import { categories } from '../content/categories';
import { games } from '../content/games';
import { glyphSvg } from '../content/glyphs';
import { esc } from './markdown';
import { brandMark } from './components';

export interface PageOpts {
  /** route path used for canonical, e.g. '/games/car-wash/' */
  path: string;
  title: string;
  description: string;
  body: string;
  /** extra module entry for this page (common.ts is always included) */
  entry?: string;
  bodyAttrs?: Record<string, string>;
  jsonLd?: unknown[];
  ogImage?: string;
  ogType?: string;
  noindex?: boolean;
  lastmod?: string;
}

const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('boredory:theme');if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;}}catch(e){}})();`;

export function renderPage(o: PageOpts): string {
  const canonical = o.noindex ? '' : `<link rel="canonical" href="${site.url}${o.path}">`;
  const robots = o.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1';
  const ogImage = site.url + (o.ogImage || '/og-default.png');
  const title = esc(o.title);
  const desc = esc(o.description);
  const jsonLd = (o.jsonLd || [])
    .filter(Boolean)
    .map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`)
    .join('\n');
  const attrs = Object.entries(o.bodyAttrs || {})
    .map(([k, v]) => ` ${k}="${esc(v)}"`)
    .join('');

  const adsense = site.adsenseClient
    ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(site.adsenseClient)}" crossorigin="anonymous"></script>`
    : '';
  const gsc = site.gscVerification ? `<meta name="google-site-verification" content="${esc(site.gscVerification)}">` : '';
  const beacon = site.cfBeaconToken
    ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${esc(site.cfBeaconToken)}"}'></script>`
    : '';

  const navLinks = [
    ['/games/', 'Games'],
    ['/blog/', 'Blog'],
    ['/shop/', 'Shop'],
    ['/partners/', 'Partners'],
    ['/about/', 'About'],
  ];
  const catLinks = categories.map((c) => `<a href="/category/${c.id}/">${esc(c.name)}</a>`).join('');
  const featured = games.filter((g) => g.featured).slice(0, 5);
  const popLinks = (featured.length ? featured : games.slice(0, 5))
    .map((g) => `<a href="/games/${g.slug}/">${esc(g.title)}</a>`)
    .join('');

  const header = `<a class="skip" href="#main">Skip to content</a>
<header class="site-head" id="top">
  <div class="container site-head__inner">
    <a class="brand" href="/" aria-label="${site.name} home">${brandMark(30)}<span class="brand__name">${site.name}</span></a>
    <nav class="nav" aria-label="Main">
      ${navLinks.map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}
    </nav>
    <div class="site-head__actions">
      <button class="icon-btn theme-toggle" id="theme-toggle" type="button" aria-label="Toggle dark mode">
        <span class="theme-toggle__sun">${glyphSvg('sun', { size: 20 })}</span>
        <span class="theme-toggle__moon">${glyphSvg('moon', { size: 20 })}</span>
      </button>
      <button class="icon-btn menu-toggle" id="menu-toggle" type="button" aria-label="Open menu" aria-expanded="false">${glyphSvg('menu', { size: 22 })}</button>
    </div>
  </div>
  <div class="mobile-nav" id="mobile-nav" hidden>
    <nav class="container" aria-label="Mobile">
      ${navLinks.map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}
    </nav>
  </div>
</header>`;

  const year = new Date().getFullYear();
  const footer = `<footer class="site-foot">
  <div class="container site-foot__grid">
    <div class="site-foot__brand">
      <a class="brand" href="/" aria-label="${site.name} home">${brandMark(28)}<span class="brand__name">${site.name}</span></a>
      <p>${esc(site.tagline)} 50 original browser games, zero downloads.</p>
    </div>
    <div class="site-foot__col"><h3>Categories</h3>${catLinks}</div>
    <div class="site-foot__col"><h3>Popular games</h3>${popLinks}</div>
    <div class="site-foot__col"><h3>Company</h3><a href="/about/">About</a><a href="/contact/">Contact</a><a href="/partners/">Partner with us</a><a href="/shop/">Shop picks</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></div>
  </div>
  <div class="container site-foot__base">
    <p>© ${year} ${site.name}. All games are original works. Some links are affiliate links — we may earn a commission at no extra cost to you.</p>
  </div>
</footer>`;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${desc}">
<meta name="robots" content="${robots}">
${canonical}
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta property="og:site_name" content="${site.name}">
<meta property="og:type" content="${o.ogType || 'website'}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${site.url}${o.path}">
<meta property="og:image" content="${ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${desc}">
<meta name="twitter:image" content="${ogImage}">
${gsc}
${jsonLd}
<script>${THEME_SCRIPT}</script>
<link rel="stylesheet" href="/src/styles/main.css">
${adsense}
${beacon}
</head>
<body${attrs}>
${header}
<main id="main">
${o.body}
</main>
${footer}
<script type="module" src="/src/entries/common.ts"></script>
${o.entry ? `<script type="module" src="${o.entry}"></script>` : ''}
</body>
</html>`;
}

/** default Open Graph image path for any route */
export function ogPathFor(kind: 'home' | 'game' | 'category' | 'post' | 'page', slug: string): string {
  return kind === 'home' ? '/og-default.png' : `/og/${slug}.png`;
}

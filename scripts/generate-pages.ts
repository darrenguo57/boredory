/**
 * Generates every static route (full HTML with copy, JSON-LD and internal links)
 * from content/** so crawlers and AdSense reviewers can read everything without JS.
 */
import './load-env';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { site } from '../content/site';
import { categories, categoryById } from '../content/categories';
import { games } from '../content/games';
import { posts } from '../content/posts';
import { pages as staticPages } from '../content/pages';
import { products, productSections, productById } from '../content/products';
import { glyphSvg } from '../content/glyphs';
import type { GameMeta, Post, Product } from '../content/types';
import { renderPage } from '../templates/layout';
import { renderMarkdown, esc } from '../templates/markdown';
import * as C from '../templates/components';
import { ogPathForRoute, indexedRoutes, type RouteInfo } from './routes';

const root = process.cwd();
const routes = indexedRoutes();
const routeByPath = new Map<string, RouteInfo>(routes.map((r) => [r.path, r]));

function write(rel: string, html: string) {
  const file = resolve(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html, 'utf8');
}

const route = (path: string): RouteInfo => {
  const r = routeByPath.get(path);
  if (!r) throw new Error(`route not found: ${path}`);
  return r;
};

// clean previously generated route folders so removed routes don't linger
for (const dir of ['games', 'category', 'blog', 'shop', 'partners', 'about', 'privacy', 'terms', 'contact']) {
  rmSync(resolve(root, dir), { recursive: true, force: true });
}

const featured = games.filter((g) => g.featured);
const randomSlug = (games[Math.floor(games.length / 2)] || { slug: '' }).slug;
const featuredProducts = products.filter((p) => p.url && p.featured);

/* ---------------------------------- home ---------------------------------- */
function catCard(id: string): string {
  const c = categoryById(id as never);
  const count = games.filter((g) => g.category === c.id).length;
  return `<a class="cat-card" href="/category/${c.id}/" style="--accent:${c.accent}">
  <span class="cat-card__icon">${glyphSvg(c.glyph, { size: 22 })}</span>
  <span class="cat-card__body"><span class="cat-card__name">${esc(c.name)}</span><span class="cat-card__count">${count} game${count === 1 ? '' : 's'}</span></span>
  <span class="cat-card__arrow" aria-hidden="true">${glyphSvg('arrow', { size: 16 })}</span>
</a>`;
}

const hp = route('/');

function homeBody(): string {
  const latest = [...posts].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3);
  const spotlight = featuredProducts[0];
  const list = featured.length ? featured : games.slice(0, 12);
  return `<section class="hero">
  <div class="container hero__inner">
    <p class="eyebrow">${games.length} free games · No download · No sign-up</p>
    <h1>Bored? <span class="grad">Tap something.</span></h1>
    <p class="lede">${esc(site.tagline)} Play ${games.length} hand-crafted browser games — satisfying sims, fidget toys, classic remakes and roguelites — in one tap.</p>
    <div class="hero__cta">
      <a class="btn" id="random-game" href="/games/${randomSlug}/">${glyphSvg('play', { size: 16 })} Play a random game</a>
      <a class="btn btn--ghost" href="/games/">Browse all ${games.length} games</a>
    </div>
    <ul class="hero__points"><li>${glyphSvg('bolt', { size: 16 })} Instant play</li><li>${glyphSvg('shield', { size: 16 })} 100% free</li><li>${glyphSvg('hand', { size: 16 })} Phone &amp; desktop</li></ul>
  </div>
</section>
<section class="container section">
  <div class="section__head"><h2>Pick your mood</h2><p>Seven collections, ${games.length} ways to switch off.</p></div>
  <div class="cat-grid">${categories.map((c) => catCard(c.id)).join('')}</div>
</section>
<section class="container section">
  <div class="section__head"><h2>${featured.length ? 'Featured games' : 'Start here'}</h2><a class="link-more" href="/games/">All ${games.length} games ${glyphSvg('arrow', { size: 14 })}</a></div>
  ${C.gameGrid(list)}
</section>
${C.adSlot('infeed')}
${spotlight ? `<section class="container section">${C.spotlightCard(spotlight, { slug: 'home' })}</section>` : ''}
${latest.length ? `<section class="container section"><div class="section__head"><h2>Fresh from the blog</h2><a class="link-more" href="/blog/">All articles ${glyphSvg('arrow', { size: 14 })}</a></div><div class="post-grid">${latest.map(C.postCard).join('')}</div></section>` : ''}
<section class="container section section--why">
  <div class="section__head"><h2>Why Boredory?</h2></div>
  <div class="why-grid">
    <div class="why-card"><span class="why-card__icon">${glyphSvg('bolt', { size: 22 })}</span><h3>Zero friction</h3><p>Every game loads in under a second, runs in your browser and never asks you to sign up or download anything.</p></div>
    <div class="why-card"><span class="why-card__icon">${glyphSvg('sparkle', { size: 22 })}</span><h3>Made to feel good</h3><p>Original sound design, tactile feedback and satisfying animations — games built to scratch the itch, not to frustrate you.</p></div>
    <div class="why-card"><span class="why-card__icon">${glyphSvg('hand', { size: 22 })}</span><h3>One thumb, five minutes</h3><p>Managed on a phone with one hand while waiting for coffee, a call or a build to finish.</p></div>
    <div class="why-card"><span class="why-card__icon">${glyphSvg('shield', { size: 22 })}</span><h3>Safe &amp; private</h3><p>No accounts, no chat, no data harvesting. Your scores live in your browser only.</p></div>
  </div>
</section>`;
}

write(
  'index.html',
  renderPage({
    path: '/',
    title: hp.title,
    description: hp.description,
    body: homeBody(),
    entry: '/src/entries/home.ts',
    bodyAttrs: { 'data-page': 'home' },
    ogImage: ogPathForRoute(hp),
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: site.name,
        url: site.url,
        description: site.description,
        potentialAction: { '@type': 'SearchAction', target: `${site.url}/games/?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
      },
      { '@context': 'https://schema.org', '@type': 'Organization', name: site.name, url: site.url, logo: `${site.url}/icon-512.png` },
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'Featured games',
        itemListElement: (featured.length ? featured : games).slice(0, 12).map((g, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          url: `${site.url}/games/${g.slug}/`,
          name: g.title,
        })),
      },
    ],
  }),
);

/* ------------------------------- games index ------------------------------ */
{
  const r = route('/games/');
  const body = `<div class="page-head container">
  ${C.breadcrumb([{ name: 'Home', href: '/' }, { name: 'All games' }])}
  <h1>All ${games.length} free stress-relief games</h1>
  <p class="lede">Filter by mood, search by name, and tap anything to play instantly — no download, no sign-up.</p>
  <div class="games-tools">
    <label class="search"><span class="sr-only">Search games</span>${glyphSvg('search', { size: 18 })}<input id="game-search" type="search" placeholder="Search games…" autocomplete="off"></label>
  </div>
  <div class="chip-row" id="game-filters">
    <button class="chip chip--filter is-active" type="button" data-filter="all">All (${games.length})</button>
    ${categories.map((c) => `<button class="chip chip--filter" type="button" data-filter="${c.id}">${esc(c.name)} (${games.filter((g) => g.category === c.id).length})</button>`).join('')}
  </div>
</div>
<section class="container section section--tight">
  ${C.gameGrid(games)}
  <p class="empty-note" id="game-empty" hidden>No games match that search. Try another word.</p>
</section>
${C.adSlot('infeed')}
<section class="container section">${C.productStrip(products.slice(0, 6), { slug: 'games' }, 'Real-life stress relief picks')}</section>`;
  write(
    'games/index.html',
    renderPage({
      path: r.path,
      title: r.title,
      description: r.description,
      body,
      entry: '/src/entries/games-index.ts',
      bodyAttrs: { 'data-page': 'games' },
      ogImage: ogPathForRoute(r),
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: r.title,
          description: r.description,
          url: site.url + r.path,
          mainEntity: {
            '@type': 'ItemList',
            itemListElement: games.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: `${site.url}/games/${g.slug}/`, name: g.title })),
          },
        },
        C.crumbLd([{ name: 'Home', href: '/' }, { name: 'All games', href: '/games/' }]),
      ],
    }),
  );
}

/* ------------------------------- game pages ------------------------------- */
const gameEmbed = (slug: string): string => {
  const g = C.gameBySlug(slug);
  if (!g) return '';
  return `<a class="inline-game" href="/games/${g.slug}/" style="--accent:${g.accent}"><span class="inline-game__icon">${glyphSvg(g.glyph, { size: 22 })}</span><span><b>${esc(g.title)}</b><span>${esc(g.tagline)} · Play free ${glyphSvg('arrow', { size: 13 })}</span></span></a>`;
};

for (const g of games) {
  const cat = categoryById(g.category);
  const r = route(`/games/${g.slug}/`);
  const crumbs = [
    { name: 'Home', href: '/' },
    { name: 'Games', href: '/games/' },
    { name: cat.name, href: `/category/${cat.id}/` },
    { name: g.title },
  ];
  const related = C.relatedGames(g, 4);
  const relatedProducts = products.filter((p) => p.url && p.games.includes(g.slug));
  const body = `<div class="container">
  ${C.breadcrumb(crumbs)}
  <header class="game-head">
    <h1>${esc(g.title)}</h1>
    <p class="game-head__tag">${esc(g.tagline)}</p>
    <div class="game-head__meta">
      <a class="chip chip--link" href="/category/${cat.id}/" style="--accent:${cat.accent}">${glyphSvg(cat.glyph, { size: 14 })} ${esc(cat.name)}</a>
      <span class="chip chip--ghost">${C.MODE_LABEL[g.mode]}</span>
      <span class="chip chip--ghost">${glyphSvg('hand', { size: 14 })} ${esc(g.controls)}</span>
    </div>
  </header>
  <section class="stage-card" style="--accent:${g.accent}" aria-label="Play ${esc(g.title)}">
    <div class="stage-wrap" id="stage">
      <canvas id="game-canvas" role="application" aria-label="Play ${esc(g.title)} online"></canvas>
      <div class="stage-ui" id="game-ui"></div>
      <div class="hint" id="game-hint" hidden></div>
      <div class="stage-loading" id="stage-loading"><span class="spinner" aria-hidden="true"></span> Loading game…</div>
      <div class="score-badge" id="score-badge" hidden><span class="score-badge__label" id="score-label"></span><b id="score-value"></b><span class="score-badge__best" id="score-best" hidden></span></div>
      <div class="progress" id="game-progress" hidden><i id="progress-fill"></i></div>
    </div>
    <div class="stage-bar">
      <button class="btn btn--ghost btn--sm" id="btn-restart" type="button">${glyphSvg('restart', { size: 15 })} Restart</button>
      <button class="btn btn--ghost btn--sm" id="btn-sound" type="button" aria-pressed="true"><span class="ico-sound-on">${glyphSvg('sound', { size: 15 })}</span><span class="ico-sound-off">${glyphSvg('mute', { size: 15 })}</span><span id="btn-sound-label">Sound on</span></button>
      <label class="vol"><input type="range" id="volume" min="0" max="100" step="1" value="80" aria-label="Volume" /><span id="volume-val">80</span></label>
      <button class="btn btn--ghost btn--sm" id="btn-fullscreen" type="button">${glyphSvg('fullscreen', { size: 15 })} Fullscreen</button>
      <button class="btn btn--ghost btn--sm" id="btn-share" type="button">${glyphSvg('share', { size: 15 })} Share</button>
    </div>
  </section>
  ${C.adSlot('game')}
  <div class="game-cols">
    <article class="prose">
      <h2>How to play ${esc(g.title)}</h2>
      <ol>${g.howTo.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      <h2>Tips &amp; tricks</h2>
      <ul>${g.tips.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      ${g.inspiredBy ? `<p class="game-note"><b>Inspired by:</b> ${esc(g.inspiredBy)}. This is an original remake — new code, art and sound. <a href="/blog/free-stress-relief-games-online/">Browse more free stress-relief games</a>.</p>` : ''}
    </article>
    ${related.length ? `<aside class="game-side"><h2>More like this</h2><div class="mini-list">${related
      .map((x) => `<a class="mini-game" href="/games/${x.slug}/" style="--accent:${x.accent}"><span class="mini-game__icon">${glyphSvg(x.glyph, { size: 20 })}</span><span class="mini-game__name">${esc(x.title)}</span></a>`)
      .join('')}</div><a class="link-more" href="/category/${cat.id}/">All ${esc(cat.name)} games ${glyphSvg('arrow', { size: 14 })}</a></aside>` : ''}
  </div>
  ${C.faqBlock(g.faq, `${esc(g.title)} — FAQ`)}
  ${relatedProducts.length ? C.productStrip(relatedProducts, { slug: g.slug }) : ''}
  <section class="section related">
    <div class="section__head"><h2>You might also like</h2><a class="link-more" href="/games/">All games ${glyphSvg('arrow', { size: 14 })}</a></div>
    ${C.gameGrid(related)}
  </section>
</div>`;

  write(
    `games/${g.slug}/index.html`,
    renderPage({
      path: r.path,
      title: r.title,
      description: r.description,
      body,
      entry: '/src/entries/game.ts',
      bodyAttrs: { 'data-page': 'game', 'data-game': g.slug, 'data-accent': g.accent },
      ogImage: ogPathForRoute(r),
      lastmod: g.added,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'VideoGame',
          name: g.title,
          description: g.description,
          url: site.url + r.path,
          image: `${site.url}${ogPathForRoute(r)}`,
          genre: cat.name,
          gamePlatform: ['Web browser', 'Mobile browser'],
          operatingSystem: 'Any (browser)',
          applicationCategory: 'Game',
          isAccessibleForFree: true,
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          publisher: { '@type': 'Organization', name: site.name, url: site.url },
          datePublished: g.added,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: g.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
        },
        C.crumbLd(crumbs),
      ],
    }),
  );
}

/* ----------------------------- category pages ----------------------------- */
for (const c of categories) {
  const r = route(`/category/${c.id}/`);
  const list = games.filter((g) => g.category === c.id);
  const crumbs = [
    { name: 'Home', href: '/' },
    { name: 'Games', href: '/games/' },
    { name: c.name },
  ];
  const catProducts = products.filter((p) => p.url && p.games.some((s) => list.some((g) => g.slug === s)));
  const body = `<div class="container">
  ${C.breadcrumb(crumbs)}
  <header class="page-head page-head--cat" style="--accent:${c.accent}">
    <span class="page-head__icon">${glyphSvg(c.glyph, { size: 28 })}</span>
    <h1>${esc(c.name)} games</h1>
    <p class="lede">${esc(c.intro)}</p>
  </header>
  <section class="section section--tight">${C.gameGrid(list)}</section>
  ${C.adSlot('infeed')}
  ${catProducts.length ? C.productStrip(catProducts.slice(0, 6), { slug: c.id }, 'Shop the real thing') : ''}
  ${C.faqBlock(c.faq, `${esc(c.name)} games — FAQ`)}
  <section class="section"><div class="section__head"><h2>Other collections</h2></div>${C.categoryChips(c.id)}</section>
</div>`;
  write(
    `category/${c.id}/index.html`,
    renderPage({
      path: r.path,
      title: r.title,
      description: r.description,
      body,
      entry: '/src/entries/common.ts',
      bodyAttrs: { 'data-page': 'category', 'data-cat': c.id },
      ogImage: ogPathForRoute(r),
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: r.title,
          description: r.description,
          url: site.url + r.path,
          mainEntity: { '@type': 'ItemList', itemListElement: list.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: `${site.url}/games/${g.slug}/`, name: g.title })) },
        },
        { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: c.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
        C.crumbLd(crumbs),
      ],
    }),
  );
}

/* --------------------------------- blog ---------------------------------- */
{
  const r = route('/blog/');
  const sorted = [...posts].sort((a, b) => (a.date < b.date ? 1 : -1));
  const body = `<div class="container">
  ${C.breadcrumb([{ name: 'Home', href: '/' }, { name: 'Blog' }])}
  <header class="page-head"><h1>Boredory Blog</h1><p class="lede">Short, practical guides on stress relief, focus and beating boredom — each one pairs with a game you can play right now.</p></header>
  <section class="section section--tight"><div class="post-grid">${sorted.map(C.postCard).join('')}</div></section>
  ${C.adSlot('infeed')}
</div>`;
  write(
    'blog/index.html',
    renderPage({
      path: r.path,
      title: r.title,
      description: r.description,
      body,
      entry: '/src/entries/common.ts',
      bodyAttrs: { 'data-page': 'blog' },
      ogImage: ogPathForRoute(r),
      jsonLd: [
        { '@context': 'https://schema.org', '@type': 'Blog', name: `Boredory Blog`, url: site.url + r.path, description: r.description },
        C.crumbLd([{ name: 'Home', href: '/' }, { name: 'Blog', href: '/blog/' }]),
      ],
    }),
  );
}

function renderPostBody(p: Post): string {
  return renderMarkdown(p.body, {
    product: (id) => C.productEmbed(id, { slug: p.slug }),
    game: gameEmbed,
  });
}

for (const p of posts) {
  const r = route(`/blog/${p.slug}/`);
  const crumbs = [
    { name: 'Home', href: '/' },
    { name: 'Blog', href: '/blog/' },
    { name: p.title },
  ];
  const body = `<div class="container container--narrow">
  ${C.breadcrumb(crumbs)}
  <article class="post">
    <header class="post__head">
      <p class="eyebrow">${esc(p.tags.join(' · '))}</p>
      <h1>${esc(p.title)}</h1>
      <p class="lede">${esc(p.description)}</p>
      <p class="post__meta">By ${esc(site.author)} · Published ${C.formatDate(p.date)}${p.updated ? ` · Updated ${C.formatDate(p.updated)}` : ''}</p>
    </header>
    <div class="prose post__body">${renderPostBody(p)}</div>
    <aside class="author-box"><span class="author-box__avatar">${glyphSvg('sparkle', { size: 20 })}</span><div><b>${esc(site.author)}</b><p>We build and test every game on Boredory, then write guides about the science of small breaks, focus and stress relief.</p></div></aside>
    ${C.faqBlock(p.faq || [])}
    <div class="post__cta"><h2>Feeling bored right now?</h2><p>Skip the reading and go straight to something satisfying.</p><a class="btn" href="/games/">${glyphSvg('play', { size: 16 })} Play ${games.length} free games</a></div>
  </article>
</div>`;
  write(
    `blog/${p.slug}/index.html`,
    renderPage({
      path: r.path,
      title: r.title,
      description: r.description,
      body,
      entry: '/src/entries/blog.ts',
      bodyAttrs: { 'data-page': 'post', 'data-post': p.slug },
      ogImage: ogPathForRoute(r),
      ogType: 'article',
      lastmod: p.updated || p.date,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: p.title,
          description: p.description,
          datePublished: p.date,
          dateModified: p.updated || p.date,
          author: { '@type': 'Organization', name: site.author, url: site.url },
          publisher: { '@type': 'Organization', name: site.name, url: site.url, logo: { '@type': 'ImageObject', url: `${site.url}/icon-512.png` } },
          mainEntityOfPage: site.url + r.path,
          image: `${site.url}${ogPathForRoute(r)}`,
          keywords: p.tags.join(', '),
        },
        ...(p.faq?.length
          ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }]
          : []),
        C.crumbLd(crumbs),
      ],
    }),
  );
}

/* --------------------------------- shop ---------------------------------- */
{
  const r = route('/shop/');
  const spotlight = featuredProducts[0];
  const sections = productSections
    .map((s) => {
      const list = products.filter((p) => p.url && p.tags.includes(s.id));
      if (!list.length) return '';
      return `<section class="section shop-section" id="${s.id}"><div class="section__head"><h2>${esc(s.title)}</h2><p>${esc(s.intro)}</p></div><div class="product-grid">${list.map((p) => C.productCard(p, { slug: 'shop' })).join('')}</div></section>`;
    })
    .join('\n');
  const body = `<div class="container">
  ${C.breadcrumb([{ name: 'Home', href: '/' }, { name: 'Shop picks' }])}
  <header class="page-head"><h1>Stress-relief toys, picked by Boredory</h1><p class="lede">The real-life versions of the games you just played. Grouped by mood, with a link to buy each one — every purchase supports the site at no extra cost to you.</p><p class="disclosure">Ad · Boredory may earn a commission from purchases made through links on this page.</p></header>
  ${spotlight ? C.spotlightCard(spotlight, { slug: 'shop' }) : ''}
  ${sections}
  ${C.adSlot('infeed')}
  ${C.faqBlock([
    { q: 'How does Boredory choose these products?', a: 'We pick things we would actually buy ourselves to go with each game — fidget toys, sensory kits and desk gadgets that fit the vibe of the game. We update the list as new products appear.' },
    { q: 'Do these links cost me more?', a: 'No. When you buy through a link on this page the price is the same for you, and Boredory may earn a small commission from the seller.' },
    { q: 'Where do these products ship from?', a: 'Each card links to a marketplace such as Amazon, AliExpress or Shopee. Shipping options, prices and delivery times are shown on the seller page for your country.' },
  ], 'Shop picks — FAQ')}
</div>`;
  write(
    'shop/index.html',
    renderPage({
      path: r.path,
      title: r.title,
      description: r.description,
      body,
      entry: '/src/entries/common.ts',
      bodyAttrs: { 'data-page': 'shop' },
      ogImage: ogPathForRoute(r),
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Boredory stress-relief picks',
          url: site.url + r.path,
          itemListElement: products.filter((p) => p.url).map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.name })),
        },
        C.crumbLd([{ name: 'Home', href: '/' }, { name: 'Shop picks', href: '/shop/' }]),
      ],
    }),
  );
}

/* ------------------------------- partners -------------------------------- */
{
  const r = route('/partners/');
  const mail = `mailto:${site.email}?subject=Boredory%20partnership`;
  const packages = [
    {
      name: 'Affiliate (free)',
      price: 'CPS · free to start',
      desc: 'Send us your affiliate link. We add your product to the games it fits, with a tracked sub id so you see exactly which game sends the sale.',
      points: ['Product card on relevant game pages', 'Included in /shop/ picks', 'Tracked sub id (boredory-<page>)', 'No upfront cost'],
      cta: 'Start with CPS',
      href: mail,
    },
    {
      name: 'Product Spotlight',
      price: '$99–$299 / month',
      desc: 'A large spotlight card with your product video on the home page, /shop/ and category pages. Built for fidget, pop-it and sensory brands.',
      points: ['9:16 or 1:1 product video autoplay card', 'Home + /shop/ placement', 'Disclosure included', 'Monthly impression report'],
      cta: 'Book a spotlight',
      href: mail,
      featured: true,
    },
    {
      name: 'Sponsored Game',
      price: 'from $300 one-off',
      desc: 'We rebuild one of our games as a branded version of your product — your colours, your toy, your link. Yours to share on Shopee, TikTok Shop, Amazon or TikTok.',
      points: ['Playable branded mini-game', 'Hosted on a dedicated page', 'Your product link + QR share card', 'Optional 2 short videos for TikTok/Shorts'],
      cta: 'Sponsor a game',
      href: mail,
    },
  ];
  const body = `<div class="container">
  ${C.breadcrumb([{ name: 'Home', href: '/' }, { name: 'Partners' }])}
  <header class="page-head"><p class="eyebrow">For fidget, sensory &amp; desk toy brands</p><h1>Put your product in front of bored players</h1><p class="lede">Boredory players are already in the mood to touch, squeeze and pop something. If you sell fidget toys, pop its, sensory kits or desk gadgets, our audience is your customer.</p><div class="hero__cta"><a class="btn" href="${mail}">${glyphSvg('external', { size: 15 })} Email ${esc(site.email)}</a><a class="btn btn--ghost" href="/shop/">See how products look</a></div></header>
  <section class="section">
    <div class="section__head"><h2>Three ways to work with us</h2></div>
    <div class="package-grid">
      ${packages
        .map(
          (p) => `<article class="package${p.featured ? ' package--featured' : ''}">
        <h3>${esc(p.name)}</h3>
        <p class="package__price">${esc(p.price)}</p>
        <p>${esc(p.desc)}</p>
        <ul>${p.points.map((x) => `<li>${glyphSvg('sparkle', { size: 14 })} ${esc(x)}</li>`).join('')}</ul>
        <a class="btn${p.featured ? '' : ' btn--ghost'} btn--sm" href="${p.href}">${esc(p.cta)}</a>
      </article>`,
        )
        .join('')}
    </div>
  </section>
  <section class="section prose">
    <h2>Why Boredory converts for stress-relief products</h2>
    <p>Someone who just finished popping 40 digital bubbles is one click away from buying the real thing. Our game pages are written around the exact moment of intent — after the play, we show “The real-life version” with a single product card.</p>
    <ul>
      <li><b>Contextual placement.</b> Your product appears on the games it matches, not on a random banner.</li>
      <li><b>Global audience, local links.</b> Visitors from the US, UK and EU see Amazon links; South-East Asia, Brazil, Mexico and Taiwan see Shopee; everyone else sees AliExpress. You can supply links per marketplace.</li>
      <li><b>Content that keeps working.</b> Sponsored games and spotlight cards also feed our blog and social channels, including short-form videos for TikTok, YouTube Shorts and Instagram Reels.</li>
    </ul>
    <h2>How it works</h2>
    <ol>
      <li>Email us with your product links (Shopee, AliExpress, Amazon, TikTok Shop or your own store).</li>
      <li>We confirm placement and, for paid packages, send a simple one-page agreement.</li>
      <li>We add your product card, video or branded game and share the live URL within a few days.</li>
      <li>You get a short monthly report: impressions, clicks and placements.</li>
    </ol>
    <p class="game-note">Questions or a custom idea? Write to <a href="${mail}">${esc(site.email)}</a> — we reply within two business days.</p>
  </section>
  ${C.adSlot('infeed')}
</div>`;
  write(
    'partners/index.html',
    renderPage({
      path: r.path,
      title: r.title,
      description: r.description,
      body,
      entry: '/src/entries/common.ts',
      bodyAttrs: { 'data-page': 'partners' },
      ogImage: ogPathForRoute(r),
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Service',
          name: 'Boredory brand partnerships',
          provider: { '@type': 'Organization', name: site.name, url: site.url },
          description: r.description,
          areaServed: 'Worldwide',
          offers: { '@type': 'Offer', priceCurrency: 'USD', price: '0', description: 'Affiliate placements start free; spotlights from $99/month; sponsored games from $300.' },
        },
        C.crumbLd([{ name: 'Home', href: '/' }, { name: 'Partners', href: '/partners/' }]),
      ],
    }),
  );
}

/* ----------------------------- static pages ------------------------------ */
for (const slug of ['about', 'privacy', 'terms', 'contact'] as const) {
  const p = staticPages[slug];
  const r = route(`/${slug}/`);
  const body = `<div class="container container--narrow">
  ${C.breadcrumb([{ name: 'Home', href: '/' }, { name: p.heading }])}
  <header class="page-head"><h1>${esc(p.heading)}</h1><p class="lede">${esc(p.intro)}</p><p class="post__meta">Last updated: ${C.formatDate(p.updated)}</p></header>
  <div class="prose">${renderMarkdown(p.body)}</div>
</div>`;
  write(
    `${slug}/index.html`,
    renderPage({
      path: r.path,
      title: r.title,
      description: r.description,
      body,
      entry: '/src/entries/common.ts',
      bodyAttrs: { 'data-page': 'static', 'data-static': slug },
      ogImage: ogPathForRoute(r),
      lastmod: p.updated,
      jsonLd: [C.crumbLd([{ name: 'Home', href: '/' }, { name: p.heading, href: `/${slug}/` }])],
    }),
  );
}

/* --------------------------------- 404 ----------------------------------- */
write(
  '404.html',
  renderPage({
    path: '/404.html',
    title: `Page not found | ${site.name}`,
    description: 'This page does not exist. Jump back into a free game instead.',
    noindex: true,
    body: `<div class="container container--narrow page-head" style="text-align:center;padding-block:96px">
  <p class="eyebrow">404</p>
  <h1>This page popped.</h1>
  <p class="lede">The page you were looking for is gone — but there are ${games.length} games waiting for you.</p>
  <div class="hero__cta"><a class="btn" href="/games/">Browse all games</a><a class="btn btn--ghost" href="/">Go home</a></div>
</div>`,
    entry: '/src/entries/common.ts',
    bodyAttrs: { 'data-page': '404' },
  }),
);

console.log(`[pages] generated ${routes.length + 1} html files (${games.length} games, ${posts.length} posts, ${categories.length} categories)`);

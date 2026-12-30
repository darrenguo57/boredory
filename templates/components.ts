import { site } from '../content/site';
import { categories, categoryById } from '../content/categories';
import { games } from '../content/games';
import { productById } from '../content/products';
import { networks, buildOutboundUrl } from '../content/affiliates';
import { glyphSvg } from '../content/glyphs';
import type { CategoryId, GameMeta, NetworkId, Post, Product } from '../content/types';
import { esc } from './markdown';

export const gameBySlug = (slug: string): GameMeta | undefined => games.find((g) => g.slug === slug);

export const MODE_LABEL: Record<GameMeta['mode'], string> = {
  relax: 'Relax',
  score: 'Score attack',
  levels: 'Levels',
  challenge: 'Challenge',
};

export function formatDate(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function gameCard(g: GameMeta): string {
  const cat = categoryById(g.category);
  // If a real screenshot thumbnail exists, use it; otherwise fall back to the glyph.
  const thumb = `<span class="game-card__thumb" aria-hidden="true" style="--accent:${g.accent}">
  <img class="game-card__img" src="/thumbs/${g.slug}.jpg" alt="${esc(g.title)} gameplay" loading="lazy" decoding="async" onerror="this.remove()" />
  <span class="game-card__glyph">${glyphSvg(g.glyph, { size: 46 })}</span>
</span>`;
  return `<a class="game-card" href="/games/${g.slug}/" data-cat="${g.category}" data-name="${esc(g.title.toLowerCase())} ${esc(g.tagline.toLowerCase())}" style="--accent:${g.accent}">
  ${thumb}
  <span class="game-card__body">
    <span class="game-card__title">${esc(g.title)}</span>
    <span class="game-card__tag">${esc(g.tagline)}</span>
    <span class="game-card__meta"><span class="chip">${esc(cat.short)}</span><span class="chip chip--ghost">${MODE_LABEL[g.mode]}</span></span>
  </span>
</a>`;
}

export function gameGrid(list: GameMeta[]): string {
  return `<div class="game-grid">\n${list.map(gameCard).join('\n')}\n</div>`;
}

export interface ProductCtx {
  /** game slug the card is displayed on (used for affiliate sub id) */
  slug?: string;
}

function subId(ctx: ProductCtx): string {
  return `boredory-${ctx.slug || 'shop'}`;
}

function affiliateLinks(p: Product, ctx: ProductCtx): string {
  const links: Record<string, string> = {};
  const sub = subId(ctx);
  if (p.links) {
    for (const [k, v] of Object.entries(p.links)) {
      if (v) links[k] = buildOutboundUrl(v, k as NetworkId, sub);
    }
  }
  if (!Object.keys(links).length) return '';
  return ` data-links="${esc(JSON.stringify(links))}"`;
}

function productHref(p: Product, ctx: ProductCtx): string {
  return buildOutboundUrl(p.url, p.network, subId(ctx));
}

export function productCard(p: Product, ctx: ProductCtx = {}): string {
  if (!p.url) return '';
  const net = networks[p.network];
  const href = productHref(p, ctx);
  const linksAttr = affiliateLinks(p, ctx);
  const media = p.video
    ? `<video class="product-card__media" src="${p.video}" poster="${p.image}" muted loop playsinline preload="none" aria-hidden="true"></video>`
    : `<img class="product-card__media" src="${p.image}" alt="${esc(p.name)}" width="480" height="360" loading="lazy" decoding="async">`;
  return `<article class="product-card"${linksAttr} data-affiliate="${p.id}">
  <a class="product-card__media-link" href="${href}" target="_blank" rel="sponsored nofollow noopener" data-affiliate="${p.id}" aria-label="${esc(p.name)}">${media}${p.badge ? `<span class="product-card__badge">${esc(p.badge)}</span>` : ''}</a>
  <div class="product-card__body">
    <h3 class="product-card__name">${esc(p.name)}</h3>
    <p class="product-card__blurb">${esc(p.blurb)}</p>
    <div class="product-card__foot">
      <span class="product-card__price">${esc(p.price)}</span>
      <a class="btn btn--sm btn--buy" href="${href}" target="_blank" rel="sponsored nofollow noopener" data-affiliate="${p.id}">${esc(net.cta)} ${glyphSvg('external', { size: 14 })}</a>
    </div>
    <p class="disclosure">Ad · We may earn a commission from purchases through this link.</p>
  </div>
</article>`;
}

export function productStrip(items: Product[], ctx: ProductCtx = {}, heading = 'The real-life version'): string {
  const list = items.filter((p) => p.url);
  if (!list.length) return '';
  return `<section class="product-strip">
  <div class="product-strip__head"><h2>${esc(heading)}</h2><a class="link-more" href="/shop/">All picks ${glyphSvg('arrow', { size: 14 })}</a></div>
  <div class="product-strip__row">
${list.map((p) => productCard(p, ctx)).join('\n')}
  </div>
</section>`;
}

export function spotlightCard(p: Product, ctx: ProductCtx = {}): string {
  if (!p.url) return '';
  const net = networks[p.network];
  const href = productHref(p, ctx);
  const linksAttr = affiliateLinks(p, ctx);
  const media = p.video
    ? `<video class="spotlight__media" src="${p.video}" poster="${p.image}" muted loop playsinline preload="metadata" aria-hidden="true"></video>`
    : `<img class="spotlight__media" src="${p.image}" alt="${esc(p.name)}" width="720" height="540" loading="lazy" decoding="async">`;
  return `<section class="spotlight"${linksAttr} data-affiliate="${p.id}">
  <div class="spotlight__media-wrap">${media}<span class="spotlight__tag">Spotlight · Ad</span></div>
  <div class="spotlight__body">
    <p class="eyebrow">Reader favourite</p>
    <h2>${esc(p.name)}</h2>
    <p>${esc(p.blurb)}</p>
    <div class="spotlight__foot">
      <span class="product-card__price">${esc(p.price)}</span>
      <a class="btn btn--buy" href="${href}" target="_blank" rel="sponsored nofollow noopener" data-affiliate="${p.id}">${esc(net.cta)} ${glyphSvg('external', { size: 14 })}</a>
    </div>
    <p class="disclosure">Ad · We may earn a commission if you buy through this link.</p>
  </div>
</section>`;
}

export function productEmbed(id: string, ctx: ProductCtx = {}): string {
  const p = productById(id);
  if (!p) return '';
  return `<div class="product-embed">${productCard(p, ctx)}</div>`;
}

export function faqBlock(items: { q: string; a: string }[], heading = 'Frequently asked questions'): string {
  if (!items.length) return '';
  return `<section class="faq" aria-labelledby="faq-h">
  <h2 id="faq-h">${esc(heading)}</h2>
  <div class="faq__list">
${items.map((f) => `<div class="faq__item"><h3>${esc(f.q)}</h3><p>${esc(f.a)}</p></div>`).join('\n')}
  </div>
</section>`;
}

export interface Crumb {
  name: string;
  href?: string;
}

export function breadcrumb(items: Crumb[]): string {
  return `<nav class="crumbs" aria-label="Breadcrumb"><ol>${items
    .map((c, i) => `<li>${c.href ? `<a href="${c.href}">${esc(c.name)}</a>` : `<span aria-current="page">${esc(c.name)}</span>`}${i < items.length - 1 ? '<span class="crumbs__sep" aria-hidden="true">/</span>' : ''}</li>`)
    .join('')}</ol></nav>`;
}

export function crumbLd(items: Crumb[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      ...(c.href ? { item: site.url + c.href } : {}),
    })),
  };
}

export function adSlot(kind: 'infeed' | 'game' | 'article'): string {
  if (!site.adsenseClient) return '';
  const slot = site.adSlots[kind];
  if (!slot) return '';
  return `<aside class="ad-slot" aria-label="Advertisement"><span class="ad-slot__label">Advertisement</span><ins class="adsbygoogle" style="display:block" data-ad-client="${site.adsenseClient}" data-ad-slot="${slot}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></aside>`;
}

export function relatedGames(g: GameMeta, n = 4): GameMeta[] {
  const same = games.filter((x) => x.slug !== g.slug && x.category === g.category);
  const others = games.filter((x) => x.slug !== g.slug && x.category !== g.category && x.featured);
  const rest = games.filter((x) => x.slug !== g.slug && x.category !== g.category && !x.featured);
  return [...same, ...others, ...rest].slice(0, n);
}

export function postCard(post: Post): string {
  return `<a class="post-card" href="/blog/${post.slug}/">
  <span class="post-card__meta">${formatDate(post.date)} · ${esc(post.tags[0] || 'Guide')}</span>
  <span class="post-card__title">${esc(post.title)}</span>
  <span class="post-card__desc">${esc(post.description)}</span>
  <span class="post-card__more">Read article ${glyphSvg('arrow', { size: 14 })}</span>
</a>`;
}

export function categoryChips(active?: CategoryId): string {
  return `<div class="chip-row">${categories
    .map((c) => `<a class="chip chip--link${c.id === active ? ' is-active' : ''}" href="/category/${c.id}/">${esc(c.name)}</a>`)
    .join('')}</div>`;
}

export function brandMark(size = 28): string {
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true"><rect width="32" height="32" rx="9" fill="currentColor"/><circle cx="11" cy="12" r="3.2" fill="#fff" fill-opacity=".92"/><circle cx="21" cy="11" r="2.4" fill="#fff" fill-opacity=".7"/><circle cx="16" cy="21" r="3.8" fill="#fff" fill-opacity=".82"/><circle cx="24" cy="20" r="2" fill="#fff" fill-opacity=".6"/></svg>`;
}

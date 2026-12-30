import { games } from '../content/games';
import { posts } from '../content/posts';
import { categories } from '../content/categories';
import { pages as staticPages } from '../content/pages';
import { site } from '../content/site';

export type RouteKind = 'home' | 'game' | 'category' | 'post' | 'page';

export interface RouteInfo {
  path: string;
  kind: RouteKind;
  /** identifier used for og images: home -> og-default, others -> /og/<slug>.png */
  slug: string;
  title: string;
  description: string;
  lastmod: string;
}

export const pageSlugs = ['about', 'privacy', 'terms', 'contact'] as const;

export function indexedRoutes(): RouteInfo[] {
  const r: RouteInfo[] = [];
  r.push({
    path: '/',
    kind: 'home',
    slug: 'home',
    title: `${site.name} — ${games.length}+ Free Stress Relief Games for Bored Moments (No Download)`,
    description: site.description,
    lastmod: site.buildDate,
  });
  r.push({
    path: '/games/',
    kind: 'page',
    slug: 'games',
    title: `All ${games.length} Free Stress-Relief Games — Play Online, No Download | ${site.name}`,
    description: `Browse all ${games.length} free browser games on ${site.name}: satisfying sims, fidget toys, physics toys, classic remakes, roguelites and puzzles. Instant play on phone or desktop.`,
    lastmod: site.buildDate,
  });
  for (const c of categories) {
    r.push({
      path: `/category/${c.id}/`,
      kind: 'category',
      slug: c.id,
      title: `${c.name} Games — Free Online, No Download | ${site.name}`,
      description: c.intro.slice(0, 158),
      lastmod: site.buildDate,
    });
  }
  for (const g of games) {
    r.push({
      path: `/games/${g.slug}/`,
      kind: 'game',
      slug: g.slug,
      title: `${g.title} — Play Free Online | ${site.name}`,
      description: g.description,
      lastmod: g.added,
    });
  }
  r.push({
    path: '/blog/',
    kind: 'page',
    slug: 'blog',
    title: `Blog — Stress Relief, Focus & Boredom Guides | ${site.name}`,
    description: `Practical guides on stress relief, fidgeting, focus and beating boredom — with free browser games you can play in under two minutes.`,
    lastmod: site.buildDate,
  });
  for (const p of posts) {
    r.push({
      path: `/blog/${p.slug}/`,
      kind: 'post',
      slug: p.slug,
      title: `${p.title} | ${site.name}`,
      description: p.description,
      lastmod: p.updated || p.date,
    });
  }
  r.push({
    path: '/shop/',
    kind: 'page',
    slug: 'shop',
    title: `Best Fidget & Stress Relief Toys — ${site.name} Picks`,
    description: `Real-life versions of your favourite stress-relief games: fidget spinners, pop its, kinetic sand, squishy toys and more — picked and grouped by mood.`,
    lastmod: site.buildDate,
  });
  r.push({
    path: '/partners/',
    kind: 'page',
    slug: 'partners',
    title: `Partner With ${site.name} — Reach Bored Players & Fidget Shoppers`,
    description: `Promote your fidget toy, desk toy or stress-relief product to engaged ${site.name} players with affiliate placements, product spotlights and sponsored games.`,
    lastmod: site.buildDate,
  });
  for (const slug of pageSlugs) {
    const p = staticPages[slug];
    r.push({
      path: `/${slug}/`,
      kind: 'page',
      slug,
      title: `${p.title} | ${site.name}`,
      description: p.description,
      lastmod: p.updated,
    });
  }
  return r;
}

export function ogPathForRoute(r: RouteInfo): string {
  return r.kind === 'home' ? '/og-default.png' : `/og/${r.slug}.png`;
}

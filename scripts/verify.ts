/**
 * Post-build verification: every route exists in dist, titles/descriptions are unique and
 * present, JSON-LD parses, internal links resolve, sitemap matches pages, no dead affiliate hrefs.
 */
import './load-env';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { indexedRoutes } from './routes';

const root = process.cwd();
const dist = resolve(root, 'dist');
const errors: string[] = [];
const warnings: string[] = [];

const fail = (msg: string) => errors.push(msg);
const warn = (msg: string) => warnings.push(msg);

if (!existsSync(dist)) {
  console.error('[verify] dist/ not found — run vite build first');
  process.exit(1);
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(dist);
const htmlFiles = files.filter((f) => f.endsWith('.html'));
const routes = indexedRoutes();

const htmlPathFor = (routePath: string) => resolve(dist, routePath === '/' ? 'index.html' : routePath.replace(/^\//, '') + 'index.html');

// 1. every indexed route has an html file
for (const r of routes) {
  if (!existsSync(htmlPathFor(r.path))) fail(`missing html for route ${r.path}`);
}
if (!existsSync(resolve(dist, '404.html'))) fail('missing 404.html');

// 2. per-page metadata
const titles = new Map<string, string>();
const descs = new Map<string, string>();
let jsonLdCount = 0;

for (const f of htmlFiles) {
  const html = readFileSync(f, 'utf8');
  const rel = relative(dist, f);
  const is404 = rel === '404.html';
  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '';
  const desc = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? '';
  const canonical = /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1] ?? '';
  const ogImage = /<meta property="og:image" content="([^"]*)"/.exec(html)?.[1] ?? '';
  if (!is404) {
    if (!title) fail(`${rel}: empty <title>`);
    if (!desc) fail(`${rel}: empty meta description`);
    if (desc.length > 165) warn(`${rel}: description ${desc.length} chars (>165)`);
    if (!canonical) fail(`${rel}: missing canonical`);
    if (title.includes('undefined') || desc.includes('undefined')) fail(`${rel}: contains "undefined"`);
    if (!ogImage) fail(`${rel}: missing og:image`);
    const prevT = titles.get(title);
    if (prevT) fail(`duplicate title "${title}" in ${rel} and ${prevT}`);
    titles.set(title, rel);
    const prevD = descs.get(desc);
    if (prevD) fail(`duplicate description in ${rel} and ${prevD}`);
    descs.set(desc, rel);
  }
  // JSON-LD
  const ldRe = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
  let m: RegExpExecArray | null;
  while ((m = ldRe.exec(html))) {
    jsonLdCount++;
    try {
      JSON.parse(m[1]);
    } catch (e) {
      fail(`${rel}: invalid JSON-LD (${(e as Error).message})`);
    }
  }
  // internal links
  const hrefRe = /href="(\/[^"#?]*)(?:[?#][^"]*)?"/g;
  let h: RegExpExecArray | null;
  while ((h = hrefRe.exec(html))) {
    const href = h[1];
    if (href.startsWith('//')) continue;
    if (/\.[a-z0-9]+$/i.test(href)) {
      if (!existsSync(resolve(dist, href.replace(/^\//, '')))) fail(`${rel}: broken asset link ${href}`);
    } else {
      const target = href.endsWith('/') ? resolve(dist, href.replace(/^\//, ''), 'index.html') : resolve(dist, href.replace(/^\//, ''), 'index.html');
      if (!existsSync(target)) fail(`${rel}: broken internal link ${href}`);
    }
  }
  // links that must not be empty
  if (/<a [^>]*href=""[^>]*>/.test(html)) fail(`${rel}: empty href found`);
}

// 3. sitemap contains every indexed route and nothing else
const sitemap = readFileSync(resolve(dist, 'sitemap.xml'), 'utf8');
const sitemapLocs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (sitemapLocs.length !== routes.length) fail(`sitemap has ${sitemapLocs.length} urls but ${routes.length} routes exist`);
for (const r of routes) {
  if (!sitemap.includes(`<loc>${(process.env.SITE_URL || 'https://boredory.com').replace(/\/$/, '')}${r.path}</loc>`)) {
    // tolerate SITE_URL differences by checking the path suffix only
    if (!sitemapLocs.some((l) => l.endsWith('</loc>') === false && new URL(l).pathname === r.path)) fail(`sitemap missing ${r.path}`);
  }
}

// 4. robots + 404
const robots = readFileSync(resolve(dist, 'robots.txt'), 'utf8');
if (!robots.includes('Sitemap:')) fail('robots.txt has no Sitemap line');

// 5. required root assets
for (const asset of ['favicon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'manifest.webmanifest', 'robots.txt', 'sitemap.xml']) {
  if (!existsSync(resolve(dist, asset))) fail(`missing dist/${asset}`);
}

// 6. no leftover placeholders
for (const f of htmlFiles) {
  const html = readFileSync(f, 'utf8');
  if (html.includes('TODO_PLACEHOLDER') || html.includes('undefined</')) fail(`${relative(dist, f)}: leftover placeholder`);
}

console.log(`[verify] ${htmlFiles.length} html files, ${titles.size} unique titles, ${jsonLdCount} JSON-LD blocks, ${sitemapLocs.length} sitemap urls`);
if (warnings.length) console.log(`[verify] warnings (${warnings.length}):\n  ` + warnings.slice(0, 20).join('\n  '));
if (errors.length) {
  console.error(`[verify] FAILED with ${errors.length} errors:\n  ` + errors.slice(0, 60).join('\n  '));
  process.exit(1);
}
console.log('[verify] OK');

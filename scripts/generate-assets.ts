/**
 * Generates static assets into public/: favicon, icons, manifest, robots.txt,
 * sitemap.xml, ads.txt (only when AdSense is configured), OG images and product artwork.
 */
import './load-env';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { site } from '../content/site';
import { categories, categoryById } from '../content/categories';
import { games } from '../content/games';
import { posts } from '../content/posts';
import { products } from '../content/products';
import { pages as staticPages } from '../content/pages';
import { glyphs } from '../content/glyphs';
import { esc } from '../templates/markdown';
import { indexedRoutes, ogPathForRoute, pageSlugs, type RouteInfo } from './routes';

const root = process.cwd();
const pub = resolve(root, 'public');
const write = (rel: string, data: string) => {
  const file = resolve(pub, rel);
  mkdirSync(resolve(file, '..'), { recursive: true });
  writeFileSync(file, data, 'utf8');
};

/* --------------------------------- icons --------------------------------- */
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0a84ff"/><stop offset="1" stop-color="#5e5ce6"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#g)"/><circle cx="11" cy="12" r="3.2" fill="#fff" fill-opacity=".92"/><circle cx="21" cy="11" r="2.4" fill="#fff" fill-opacity=".7"/><circle cx="16" cy="21" r="3.8" fill="#fff" fill-opacity=".82"/><circle cx="24" cy="20" r="2" fill="#fff" fill-opacity=".6"/></svg>`;
write('favicon.svg', FAVICON);
const iconSvg = (size: number) => FAVICON.replace('<svg ', `<svg width="${size}" height="${size}" `);
await sharp(Buffer.from(iconSvg(192))).png().toFile(resolve(pub, 'icon-192.png'));
await sharp(Buffer.from(iconSvg(512))).png().toFile(resolve(pub, 'icon-512.png'));
await sharp(Buffer.from(iconSvg(180))).png().toFile(resolve(pub, 'apple-touch-icon.png'));

/* -------------------------------- manifest ------------------------------- */
write(
  'manifest.webmanifest',
  JSON.stringify(
    {
      name: site.name,
      short_name: site.name,
      description: site.tagline,
      start_url: '/',
      display: 'standalone',
      background_color: '#ffffff',
      theme_color: '#0a84ff',
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    },
    null,
    2,
  ),
);

/* ---------------------------------- og ----------------------------------- */
const routes = indexedRoutes();

function wrap(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines) break;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  if (lines.length === maxLines) {
    const last = lines[maxLines - 1];
    if (last.length > maxChars - 1 && !last.endsWith('…')) lines[maxLines - 1] = last.slice(0, maxChars - 1).trimEnd() + '…';
  }
  return lines;
}

function ogSvg(r: RouteInfo): string {
  let accent = '#0a84ff';
  let eyebrow = site.name;
  let glyph = 'sparkle';
  let headline = r.title;
  let sub = r.description;
  if (r.kind === 'game') {
    const g = games.find((x) => x.slug === r.slug);
    if (g) {
      accent = g.accent;
      glyph = g.glyph;
      eyebrow = `${categoryById(g.category).name} · Free browser game`;
      headline = g.title;
      sub = g.tagline;
    }
  } else if (r.kind === 'category') {
    const c = categoryById(r.slug as never);
    accent = c.accent;
    glyph = c.glyph;
    eyebrow = 'Collection';
    headline = `${c.name} games`;
    sub = c.intro;
  } else if (r.kind === 'post') {
    const p = posts.find((x) => x.slug === r.slug);
    if (p) {
      accent = '#5e5ce6';
      glyph = 'sparkle';
      eyebrow = `Boredory Blog · ${p.tags[0] || 'Guide'}`;
      headline = p.title;
      sub = p.description;
    }
  } else if (r.kind === 'home') {
    accent = '#0a84ff';
    glyph = 'play';
    eyebrow = `${games.length} free games · No download`;
    headline = 'Bored? Tap something.';
    sub = site.tagline;
  }
  const titleLines = wrap(headline, 24, 2);
  const subLines = wrap(sub, 58, 2);
  const titleY = 330 - (titleLines.length - 1) * 30;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b0b12"/><stop offset="1" stop-color="#16161f"/></linearGradient>
  <radialGradient id="glow" cx="0.85" cy="0.15" r="0.9"><stop offset="0" stop-color="${accent}" stop-opacity=".85"/><stop offset=".55" stop-color="${accent}" stop-opacity=".18"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1200" height="630" fill="url(#bg)"/>
<rect width="1200" height="630" fill="url(#glow)"/>
<g opacity=".18" stroke="#fff" stroke-width="2" fill="none">
  <circle cx="1080" cy="120" r="240"/><circle cx="1080" cy="120" r="170"/><circle cx="1080" cy="120" r="100"/>
</g>
<g transform="translate(84,74) scale(2.2)" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".92">${glyphs[glyph] ?? glyphs.sparkle}</g>
<text x="200" y="108" font-family="Arial, Helvetica, sans-serif" font-size="34" font-weight="700" fill="#ffffff">${esc(site.name)}</text>
<text x="84" y="238" font-family="Arial, Helvetica, sans-serif" font-size="28" font-weight="600" fill="${accent}">${esc(eyebrow.toUpperCase())}</text>
${titleLines.map((l, i) => `<text x="84" y="${titleY + i * 76}" font-family="Arial, Helvetica, sans-serif" font-size="68" font-weight="800" fill="#ffffff">${esc(l)}</text>`).join('\n')}
${subLines.map((l, i) => `<text x="84" y="${titleY + titleLines.length * 76 + 22 + i * 40}" font-family="Arial, Helvetica, sans-serif" font-size="30" fill="#c7c7d1">${esc(l)}</text>`).join('\n')}
<rect x="84" y="548" width="300" height="52" rx="26" fill="#ffffff" fill-opacity=".1"/>
<text x="112" y="582" font-family="Arial, Helvetica, sans-serif" font-size="25" font-weight="700" fill="#ffffff">${esc(site.url.replace(/^https?:\/\//, ''))}</text>
</svg>`;
}

for (const r of routes) {
  const svg = ogSvg(r);
  const out = resolve(pub, ogPathForRoute(r).replace(/^\//, ''));
  mkdirSync(resolve(out, '..'), { recursive: true });
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out);
}

/* ------------------------------ product art ------------------------------ */
for (const p of products) {
  const body = glyphs[p.glyph] ?? glyphs.sparkle;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
<defs>
  <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.accent}"/><stop offset="1" stop-color="#15151d"/></linearGradient>
  <radialGradient id="h" cx="0.25" cy="0.2" r="0.7"><stop offset="0" stop-color="#ffffff" stop-opacity=".35"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
</defs>
<rect width="480" height="360" fill="url(#g)"/>
<rect width="480" height="360" fill="url(#h)"/>
<circle cx="400" cy="70" r="90" fill="#ffffff" fill-opacity=".08"/>
<circle cx="70" cy="310" r="70" fill="#000000" fill-opacity=".12"/>
<g transform="translate(132,74) scale(9)" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".95">${body}</g>
</svg>`;
  write(`products/${p.id}.svg`, svg);
}

/* ------------------------------- sitemap etc ----------------------------- */
const urls = routes
  .map((r) => `  <url><loc>${site.url}${r.path}</loc><lastmod>${r.lastmod}</lastmod><changefreq>${r.kind === 'home' || r.kind === 'page' ? 'weekly' : 'monthly'}</changefreq><priority>${r.kind === 'home' ? '1.0' : r.kind === 'game' || r.kind === 'post' ? '0.8' : '0.6'}</priority></url>`)
  .join('\n');
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
);
write('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site.url}/sitemap.xml\n`);

if (site.adsenseClient) {
  const pubId = site.adsenseClient.replace(/^ca-/, '');
  write('ads.txt', `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`);
}

console.log(`[assets] ${routes.length} og images, ${products.length} product illustrations, icons, sitemap (${routes.length} urls), robots.txt${site.adsenseClient ? ', ads.txt' : ''}`);

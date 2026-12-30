/**
 * Automated playtest / regression harness.
 * For every game in content/games/generated-manifest.json it opens the built page in a real browser,
 * checks that the canvas renders, simulates the game's `qa` action, measures pixel change + fps +
 * console errors, and stores screenshots + a report in qa-report/.
 *
 * Usage: node scripts/qa.mjs [slug ...] [--fps=25]
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';

const root = process.cwd();
const PORT = 4173;
const BASE = `http://localhost:${PORT}`;
const reportDir = resolve(root, 'qa-report');
const shotsDir = resolve(reportDir, 'shots');
mkdirSync(shotsDir, { recursive: true });

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--'));
const fpsArg = args.find((a) => a.startsWith('--fps='));
const FPS_MIN = fpsArg ? Number(fpsArg.split('=')[1]) : 25;

const manifest = JSON.parse(readFileSync(resolve(root, 'content/games/generated-manifest.json'), 'utf8'));
const items = only.length ? manifest.filter((m) => only.includes(m.slug)) : manifest;
if (!items.length) {
  console.error('[qa] no games matched');
  process.exit(1);
}

/* ----------------------------- preview server ---------------------------- */
function startServer() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let done = false;
    const timer = setTimeout(() => {
      if (!done) reject(new Error('preview server timeout'));
    }, 20000);
    const check = setInterval(async () => {
      try {
        const res = await fetch(BASE + '/');
        if (res.ok && !done) {
          done = true;
          clearInterval(check);
          clearTimeout(timer);
          resolvePromise(child);
        }
      } catch {
        /* keep polling */
      }
    }, 250);
    child.on('exit', (code) => {
      if (!done) {
        clearInterval(check);
        clearTimeout(timer);
        reject(new Error(`preview server exited early with code ${code}`));
      }
    });
  });
}

/* ------------------------------ pixel diff ------------------------------- */
async function diffRatio(pngA, pngB) {
  const [a, b] = await Promise.all([sharp(pngA).raw().toBuffer({ resolveWithObject: true }), sharp(pngB).raw().toBuffer({ resolveWithObject: true })]);
  const w = Math.min(a.info.width, b.info.width);
  const h = Math.min(a.info.height, b.info.height);
  const ca = a.info.channels;
  const cb = b.info.channels;
  let changed = 0;
  const total = w * h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ia = (y * a.info.width + x) * ca;
      const ib = (y * b.info.width + x) * cb;
      const d = Math.abs(a.data[ia] - b.data[ib]) + Math.abs(a.data[ia + 1] - b.data[ib + 1]) + Math.abs(a.data[ia + 2] - b.data[ib + 2]);
      if (d > 24) changed++;
    }
  }
  return changed / Math.max(1, total);
}

async function variancePng(png) {
  const st = await sharp(png).stats();
  // mean stdev across channels — a blank canvas has stdev ~0
  return (st.channels[0].stdev + st.channels[1].stdev + st.channels[2].stdev) / 3;
}

/* ------------------------------- actions -------------------------------- */
async function playAction(page, box, qa) {
  if (!qa) return;
  const px = (x) => box.x + box.width * (x ?? 0.5);
  const py = (y) => box.y + box.height * (y ?? 0.5);
  const times = qa.times ?? 2;
  switch (qa.action) {
    case 'click':
      for (let i = 0; i < times; i++) {
        await page.mouse.click(px(qa.x), py(qa.y));
        await page.waitForTimeout(160);
      }
      break;
    case 'drag': {
      const x0 = px(qa.x ?? 0.3);
      const y0 = py(qa.y ?? 0.3);
      const x1 = px(qa.toX ?? 0.7);
      const y1 = py(qa.toY ?? 0.7);
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      for (let i = 1; i <= 14; i++) {
        await page.mouse.move(x0 + ((x1 - x0) * i) / 14, y0 + ((y1 - y0) * i) / 14);
        await page.waitForTimeout(16);
      }
      await page.mouse.up();
      break;
    }
    case 'flick': {
      const x0 = px(qa.x ?? 0.25);
      const y0 = py(qa.y ?? 0.25);
      const x1 = px(qa.toX ?? 0.8);
      const y1 = py(qa.toY ?? 0.8);
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      for (let i = 1; i <= 5; i++) {
        await page.mouse.move(x0 + ((x1 - x0) * i) / 5, y0 + ((y1 - y0) * i) / 5);
        await page.waitForTimeout(8);
      }
      await page.mouse.up();
      break;
    }
    case 'press': {
      await page.mouse.move(px(qa.x), py(qa.y));
      await page.mouse.down();
      await page.waitForTimeout(650);
      await page.mouse.up();
      break;
    }
    case 'wheel': {
      await page.mouse.move(px(qa.x), py(qa.y));
      await page.mouse.wheel(0, -400);
      await page.waitForTimeout(200);
      break;
    }
    case 'keys': {
      const keys = qa.keys?.length ? qa.keys : ['ArrowRight'];
      for (const k of keys) {
        await page.keyboard.down(k);
        await page.waitForTimeout(650);
        await page.keyboard.up(k);
        await page.waitForTimeout(120);
      }
      break;
    }
    default:
      await page.mouse.click(px(qa.x), py(qa.y));
  }
}

/* --------------------------------- main --------------------------------- */
const server = await startServer().catch((err) => {
  console.error('[qa] failed to start preview server:', err.message);
  process.exit(1);
});

let browser;
try {
  // prefer the system Edge/Chrome (no browser download needed), fall back to bundled chromium
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch());
} catch (err) {
  console.error('[qa] could not launch a browser:', err.message);
  server.kill();
  process.exit(1);
}

const report = { generatedAt: new Date().toISOString(), base: BASE, games: [], pages: [] };

for (const item of items) {
  const rec = { slug: item.slug, title: item.title, ok: false, errors: [], warnings: [] };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const consoleErrors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + String(e).slice(0, 300)));

  try {
    await page.goto(`${BASE}/games/${item.slug}/`, { waitUntil: 'load', timeout: 20000 });
    await page.waitForTimeout(900);
    const stateA = await page.evaluate(() => window.__gameState || null);
    const canvas = page.locator('#game-canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('canvas has no bounding box');
    rec.canvas = { w: Math.round(box.width), h: Math.round(box.height) };

    const beforePath = resolve(shotsDir, `${item.slug}-desktop.png`);
    await canvas.screenshot({ path: beforePath });
    rec.variance = Number((await variancePng(beforePath)).toFixed(1));

    await playAction(page, box, item.qa);
    await page.waitForTimeout(500);

    const afterPath = resolve(shotsDir, `${item.slug}-after.png`);
    await canvas.screenshot({ path: afterPath });
    const stateB = await page.evaluate(() => window.__gameState || null);
    rec.frames = stateB?.frames ?? 0;
    rec.inputs = stateB?.inputs ?? 0;
    rec.fps = stateB?.fps ?? 0;
    rec.score = stateB?.score ?? '';
    rec.diff = Number((await diffRatio(beforePath, afterPath)).toFixed(4));
    rec.ready = !!stateB?.ready;
    rec.errors = consoleErrors.slice(0, 6);
    rec.ok = rec.ready && rec.frames > 30 && rec.inputs > 0 && rec.variance > 3 && rec.errors.length === 0 && rec.fps >= FPS_MIN;
    if (rec.variance <= 3) rec.warnings.push('canvas looks blank (low variance)');
    if (rec.fps < FPS_MIN) rec.warnings.push(`fps ${rec.fps} < ${FPS_MIN}`);
    if (rec.diff < 0.002) rec.warnings.push(`tiny visual change after input (diff ${rec.diff})`);
  } catch (err) {
    rec.errors.push(String(err).slice(0, 300));
  }
  await ctx.close();

  // mobile pass
  try {
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const mp = await mctx.newPage();
    await mp.goto(`${BASE}/games/${item.slug}/`, { waitUntil: 'load', timeout: 20000 });
    await mp.waitForTimeout(900);
    const mstate = await mp.evaluate(() => ({ s: window.__gameState || null, overflow: document.documentElement.scrollWidth - window.innerWidth }));
    const mcanvas = mp.locator('#game-canvas');
    const mbox = await mcanvas.boundingBox();
    if (mbox) {
      // tap the canvas so touch handling is exercised too
      await mp.touchscreen.tap(mbox.x + mbox.width / 2, mbox.y + mbox.height / 2).catch(() => undefined);
      await mp.waitForTimeout(500);
      await mcanvas.screenshot({ path: resolve(shotsDir, `${item.slug}-mobile.png`) });
    }
    rec.mobile = { frames: mstate.s?.frames ?? 0, inputs: mstate.s?.inputs ?? 0, overflow: mstate.overflow ?? 0, canvas: mbox ? { w: Math.round(mbox.width), h: Math.round(mbox.height) } : null };
    if (!mbox) rec.warnings.push('mobile: no canvas');
    if (rec.mobile.overflow > 1) {
      rec.warnings.push(`mobile: horizontal overflow ${rec.mobile.overflow}px`);
    }
    await mctx.close();
  } catch (err) {
    rec.warnings.push('mobile pass failed: ' + String(err).slice(0, 200));
  }

  report.games.push(rec);
  console.log(`[qa] ${rec.ok ? 'PASS' : 'FAIL'} ${item.slug}  fps=${rec.fps} frames=${rec.frames} inputs=${rec.inputs} var=${rec.variance} diff=${rec.diff} score=${rec.score || '-'}${rec.errors.length ? ' errors=' + rec.errors.join(' | ') : ''}${rec.warnings.length ? ' warn=' + rec.warnings.join(' | ') : ''}`);
}

/* --------------------------- page level checks --------------------------- */
for (const path of ['/', '/games/', '/shop/', '/partners/', '/blog/', '/category/classic/', '/about/', '/privacy/']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
  try {
    const res = await page.goto(BASE + path, { waitUntil: 'load', timeout: 15000 });
    await page.waitForTimeout(300);
    const title = await page.title();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    report.pages.push({ path, status: res?.status() ?? 0, title, overflow, errors: errs });
    console.log(`[qa] page ${res?.status()} ${path} — ${title.slice(0, 60)}${overflow > 1 ? ` OVERFLOW ${overflow}px` : ''}${errs.length ? ' ERR ' + errs.join('|') : ''}`);
  } catch (err) {
    report.pages.push({ path, status: 0, errors: [String(err)] });
    console.log(`[qa] page FAIL ${path}: ${err}`);
  }
  await ctx.close();
}

await browser.close();
server.kill();

const passed = report.games.filter((g) => g.ok).length;
writeFileSync(resolve(reportDir, 'report.json'), JSON.stringify(report, null, 2));
const lines = [
  '# Boredory QA report',
  '',
  `Generated: ${report.generatedAt}`,
  `Games: ${passed}/${report.games.length} passed (fps min ${FPS_MIN})`,
  '',
  '| game | result | fps | frames | inputs | variance | diff | score | warnings |',
  '|---|---|---|---|---|---|---|---|---|',
  ...report.games.map((g) => `| ${g.slug} | ${g.ok ? 'PASS' : 'FAIL'} | ${g.fps ?? '-'} | ${g.frames ?? '-'} | ${g.inputs ?? '-'} | ${g.variance ?? '-'} | ${g.diff ?? '-'} | ${g.score || '-'} | ${[...(g.errors || []), ...(g.warnings || [])].join('; ') || '-'} |`),
  '',
  '## Pages',
  '',
  ...report.pages.map((p) => `- ${p.status} ${p.path} — ${p.title || ''}${p.overflow > 1 ? ' (overflow ' + p.overflow + 'px)' : ''}${p.errors?.length ? ' ERR: ' + p.errors.join(' | ') : ''}`),
];
writeFileSync(resolve(reportDir, 'summary.md'), lines.join('\n'));
console.log(`\n[qa] ${passed}/${report.games.length} games passed. Report: qa-report/summary.md`);
process.exit(passed === report.games.length ? 0 : 1);

/**
 * Game thumbnail snapshot pipeline.
 *
 * For every game slug it opens the built page in "clean recording mode"
 * (/games/<slug>/?clip=1), plays the scripted clip sequence (or just lets the
 * game run for a bit), then grabs one rich frame from the canvas and saves it
 * as a 1280x720 jpg into public/thumbs/<slug>.jpg.
 *
 * Usage:
 *   node scripts/snapshots.mjs                  # all 50 games
 *   node scripts/snapshots.mjs snake breakout   # specific slugs
 *   flags: --force (overwrite existing)
 *
 * Requires: dist/ built (npm run build).
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';

const root = process.cwd();
const PORT = 4175;
const BASE = `http://localhost:${PORT}`;
const outDir = resolve(root, 'public/thumbs');
const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.filter((a) => !a.startsWith('--'));

if (!existsSync(resolve(root, 'dist/index.html'))) {
  console.error('[snapshots] dist/ not found — run `npm run build` first');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(resolve(root, 'content/games/generated-manifest.json'), 'utf8'));
const slugs = only.length ? only : manifest.map((m) => m.slug);

function startServer() {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(
      process.execPath,
      ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'],
      { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] },
    );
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

/* Simulated clip action: click / drag / press — same vocabulary as qa.mjs. */
async function playAction(page, box, action) {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  if (!action) return;
  if (action.type === 'click') {
    const times = action.times ?? 2;
    for (let i = 0; i < times; i++) {
      await page.mouse.click(cx + (Math.random() - 0.5) * box.width * 0.3, cy + (Math.random() - 0.5) * box.height * 0.3);
      await page.waitForTimeout(180);
    }
  } else if (action.type === 'drag') {
    await page.mouse.move(cx - box.width * 0.25, cy);
    await page.mouse.down();
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      await page.mouse.move(cx - box.width * 0.25 + (i / steps) * box.width * 0.5, cy + Math.sin(i / steps * Math.PI) * box.height * 0.15);
      await page.waitFor(16);
    }
    await page.mouse.up();
  } else if (action.type === 'press') {
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.waitForTimeout(action.holdMs ?? 650);
    await page.mouse.up();
  } else if (action.type === 'keys') {
    for (const k of action.keys ?? ['Space']) {
      await page.keyboard.down(k);
      await page.waitForTimeout(action.holdMs ?? 650);
      await page.keyboard.up(k);
    }
  }
}

async function snapshotOne(browser, slug) {
  const outFile = resolve(outDir, `${slug}.jpg`);
  if (existsSync(outFile) && !force) {
    console.log(`  skip ${slug} (exists)`);
    return { slug, ok: true, skipped: true };
  }
  const meta = manifest.find((m) => m.slug === slug);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  try {
    await page.goto(`${BASE}/games/${slug}/?clip=1`, { waitUntil: 'load', timeout: 20000 });
    await page.waitForTimeout(1200); // let the scene settle

    const canvas = page.locator('#game-canvas');
    const box = await canvas.boundingBox();
    if (!box) throw new Error('no canvas box');

    // Play a few scripted actions (if any) to make the frame interesting.
    const steps = meta?.clip?.steps ?? [];
    if (steps.length) {
      for (const step of steps.slice(0, 3)) {
        if (step.action) await playAction(page, box, step.action);
        await page.waitForTimeout(step.holdMs ?? 400);
      }
    } else {
      // No clip script: simulate a click in the middle so the game animates.
      await playAction(page, box, { type: 'click', times: 2 });
      await page.waitForTimeout(500);
      // And a gentle drag for physics games.
      await playAction(page, box, { type: 'drag' });
      await page.waitForTimeout(600);
    }

    // Grab the canvas as PNG buffer, then downscale to 1280x720 jpg.
    const png = await canvas.screenshot({ type: 'png' });
    await sharp(png)
      .resize(1280, 720, { fit: 'cover', position: 'center' })
      .jpeg({ quality: 82, mozjpeg: true })
      .toFile(outFile);

    console.log(`  ok   ${slug}`);
    return { slug, ok: true };
  } catch (err) {
    console.log(`  FAIL ${slug}: ${String(err).slice(0, 140)}`);
    return { slug, ok: false, error: String(err).slice(0, 200) };
  } finally {
    await ctx.close();
  }
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  console.log(`[snapshots] capturing ${slugs.length} games -> ${outDir}`);
  const server = await startServer();
  const browser = await chromium.launch({ channel: 'chrome' });
  const results = [];
  try {
    for (const slug of slugs) {
      results.push(await snapshotOne(browser, slug));
    }
  } finally {
    await browser.close();
    server.kill();
  }
  const failed = results.filter((r) => !r.ok && !r.skipped);
  console.log(`[snapshots] done. ${results.length - failed.length} ok, ${failed.length} failed`);
  if (failed.length) {
    console.log(failed.map((f) => `  - ${f.slug}: ${f.error}`).join('\n'));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

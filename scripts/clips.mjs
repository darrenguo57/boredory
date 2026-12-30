/**
 * Short-video clip pipeline.
 *
 * For each game slug it opens the built page in "clean recording mode" (/games/<slug>/?clip=1),
 * plays the scripted sequence from meta.clip (steps + captions), captures frames in a 9:16 viewport,
 * then assembles 9:16 / 16:9 / 1:1 mp4s + a cover image + per-platform caption copy into outbox/.
 *
 * Usage:
 *   node scripts/clips.mjs                 # default: 3 showcase games
 *   node scripts/clips.mjs snake breakout  # specific slugs
 *   node scripts/clips.mjs --all           # every game that has a clip script
 *   flags: --keep-frames (keep raw frames), --fps=10
 *
 * Requires: dist/ built (npm run build) and the ffmpeg binary from ffmpeg-static.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import ffmpegPath from 'ffmpeg-static';

const root = process.cwd();
const PORT = 4174;
const BASE = `http://localhost:${PORT}`;
const reportDir = resolve(root, 'outbox');
const args = process.argv.slice(2);
const flags = args.filter((a) => a.startsWith('--'));
const only = args.filter((a) => !a.startsWith('--'));
const keepFrames = flags.includes('--keep-frames');
const fpsArg = flags.find((a) => a.startsWith('--fps='));
const FPS = fpsArg ? Number(fpsArg.split('=')[1]) : 12;
const DEFAULT_SLUGS = ['bubble-wrap', 'fruit-slice', 'put-out-the-sun'];

if (!existsSync(resolve(root, 'dist/index.html'))) {
  console.error('[clips] dist/ not found — run `npm run build` first');
  process.exit(1);
}
if (!ffmpegPath || !existsSync(ffmpegPath)) {
  console.error('[clips] ffmpeg binary missing. Run `node node_modules/ffmpeg-static/install.js` or set FFMPEG_BIN.');
  process.exit(1);
}

/* ------------------------------- meta lookup ------------------------------ */
const manifest = JSON.parse(readFileSync(resolve(root, 'content/games/generated-manifest.json'), 'utf8'));
const slugList = flags.includes('--all')
  ? manifest.filter((m) => m.clip?.steps?.length).map((m) => m.slug)
  : only.length
    ? only
    : DEFAULT_SLUGS;

function metaFor(slug) {
  const m = manifest.find((x) => x.slug === slug);
  if (!m) return null;
  let keywords = [];
  let tagline = '';
  try {
    const src = readFileSync(resolve(root, 'content/games', `${slug}.ts`), 'utf8');
    const km = /keywords:\s*\[([\s\S]*?)\]/.exec(src);
    if (km) keywords = [...km[1].matchAll(/'([^']+)'|"([^"]+)"/g)].map((x) => x[1] || x[2]);
    const tm = /tagline:\s*(['"])([\s\S]*?)\1/.exec(src);
    if (tm) tagline = tm[2].replace(/\s+/g, ' ').trim();
  } catch {
    /* ignore */
  }
  return { ...m, keywords, tagline };
}

/* ----------------------------- preview server ----------------------------- */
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

/* --------------------------------- ffmpeg --------------------------------- */
function runFfmpeg(inputArgs) {
  return new Promise((resolvePromise, reject) => {
    const p = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...inputArgs], { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += String(d)));
    p.on('close', (code) => (code === 0 ? resolvePromise() : reject(new Error(`ffmpeg exited ${code}: ${err.slice(0, 400)}`))));
  });
}

async function encodeVariants(framesDir, outDir) {
  const input = ['-framerate', String(FPS), '-i', resolve(framesDir, 'f-%04d.jpg')];
  const audio = ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100'];
  const venc = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart'];

  // 9:16 — native
  await runFfmpeg([...input, ...audio, '-vf', 'scale=1080:1920:flags=lanczos', ...venc, resolve(outDir, '9x16.mp4')]);

  // 16:9 — blurred backdrop + centred vertical video
  const blurbg =
    '[0:v]split=2[bg][fg];' +
    '[bg]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,boxblur=28:4,eq=brightness=-0.14[bgb];' +
    '[fg]scale=-2:1080[fgs];[bgb][fgs]overlay=(W-w)/2:(H-h)/2,format=yuv420p[v]';
  await runFfmpeg([...input, ...audio, '-filter_complex', blurbg, '-map', '[v]', '-map', '1:a', ...venc, resolve(outDir, '16x9.mp4')]);

  // 1:1 — blurred backdrop + centred video
  const sq =
    '[0:v]split=2[bg][fg];' +
    '[bg]scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080,boxblur=28:4,eq=brightness=-0.14[bgb];' +
    '[fg]scale=-2:1080[fgs];[bgb][fgs]overlay=(W-w)/2:(H-h)/2,format=yuv420p[v]';
  await runFfmpeg([...input, ...audio, '-filter_complex', sq, '-map', '[v]', '-map', '1:a', ...venc, resolve(outDir, '1x1.mp4')]);
}

/* ------------------------------ caption copy ------------------------------ */
function captionFiles(meta, dateTag) {
  const hashtags = [
    '#satisfying',
    '#stressrelief',
    '#relaxing',
    '#oddlysatisfying',
    '#fidgettoys',
    '#asmr',
    '#games',
    '#bored',
    '#browsergames',
    '#shorts',
  ].join(' ');
  const kw = meta.keywords.slice(0, 3).join(', ') || meta.title;
  const hook = meta.clip?.hook || meta.tagline || `Try ${meta.title} — free in your browser`;

  return {
    'caption-youtube.txt': [
      `TITLE: ${meta.title} — so satisfying #shorts`,
      '',
      `DESCRIPTION:`,
      `${hook}`,
      ``,
      `${meta.tagline}`,
      ``,
      `Play ${meta.title} free (no download, works on phone + desktop): https://boredory.com/games/${meta.slug}/`,
      `More free stress-relief games: https://boredory.com/`,
      '',
      hashtags,
      '',
      'PINNED COMMENT: Which one is more satisfying — this or volume on? Full game is free at boredory.com',
      'BEST TIME TO POST: 12:00–14:00 or 19:00–22:00 (viewer local time), Shorts 7–15s hooks work best 3–5x/week.',
    ].join('\n'),
    'caption-tiktok.txt': [
      `HOOK (on-screen): ${hook}`,
      `CAPTION: ${meta.title} is oddly addictive 😮‍💨 free in your browser — link in bio`,
      '',
      hashtags,
      '',
      'PINNED COMMENT: Free at boredory.com — works on phone, no download',
      'SUGGESTED SOUND: original / trending calm-ASMR audio at low volume (clip has no dialogue)',
      'BEST TIME TO POST: 11:00–13:00, 18:00–22:00 local; 1–2x/day.',
      '',
      `KEYWORDS: ${kw}`,
    ].join('\n'),
    'caption-instagram.txt': [
      `CAPTION: ${hook} ✨ ${meta.title} — free stress-relief games at boredory.com (link in bio)`,
      '',
      hashtags,
      '',
      'SHARE TO: Reels + Stories, tag a friend who needs a 2-minute break.',
      'BEST TIME TO POST: 12:00–13:00 or 19:00–21:00.',
    ].join('\n'),
    'caption-x.txt': [
      `POST: ${hook} — play ${meta.title} free: https://boredory.com/games/${meta.slug}/`,
      '',
      `ALT POST (poll format): Which is more satisfying: ${meta.title} or Bubble Wrap Pop? → poll + this video`,
      '',
      'PINNED REPLY: Free browser game, no download: https://boredory.com/games/' + meta.slug + '/',
      'BEST TIME TO POST: 09:00–11:00 or 20:00–23:00, 1–2 posts/day.',
    ].join('\n'),
    'caption-pinterest.txt': [
      `PIN TITLE: ${meta.title} — Free Stress Relief Game (No Download)`,
      `PIN DESCRIPTION: ${meta.tagline} Play free at boredory.com — works on phone and desktop.`,
      'BOARD: Stress Relief Games / Satisfying Games',
    ].join('\n'),
    'README.txt': [
      `Clip pack for ${meta.title} (${dateTag})`,
      '',
      'FILES:',
      '  9x16.mp4   – YouTube Shorts, TikTok, Instagram Reels, Snapchat Spotlight',
      '  16x9.mp4   – YouTube long-form / site preview',
      '  1x1.mp4    – X (Twitter), Instagram feed',
      '  cover.jpg  – 1080x1920 cover / thumbnail',
      '  caption-*.txt – ready-to-paste title, description, hashtags, pinned comment & posting time',
      '',
      `Game URL: https://boredory.com/games/${meta.slug}/`,
      'Regenerate anytime: npm run clips -- ' + meta.slug,
    ].join('\n'),
  };
}

/* -------------------------------- one clip -------------------------------- */
async function recordClip(browser, meta) {
  const dateTag = new Date().toISOString().slice(0, 10);
  const outDir = resolve(reportDir, `${dateTag}-${meta.slug}`);
  const framesDir = resolve(reportDir, `.frames-${meta.slug}`);
  mkdirSync(outDir, { recursive: true });
  rmSync(framesDir, { recursive: true, force: true });
  mkdirSync(framesDir, { recursive: true });

  const W = 540;
  const H = 960;
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${BASE}/games/${meta.slug}/?clip=1`, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__gameState && window.__gameState.ready, null, { timeout: 15000 });
  await page.waitForTimeout(900);

  // caption + end-card overlay (drawn in the page so they are baked into the frames)
  await page.evaluate((title) => {
    const st = document.createElement('style');
    st.textContent = `
      #clip-cap{position:fixed;left:50%;top:7%;transform:translateX(-50%);z-index:9999;pointer-events:none;
        font:800 30px/1.15 system-ui,-apple-system,"Segoe UI",sans-serif;color:#fff;text-align:center;
        padding:10px 20px;border-radius:999px;background:rgba(15,15,25,.62);backdrop-filter:blur(8px);
        max-width:88vw;opacity:0;transition:opacity .18s ease;text-shadow:0 2px 8px rgba(0,0,0,.45)}
      #clip-cap.on{opacity:1}
      #clip-end{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;align-items:center;justify-content:center;
        gap:14px;background:radial-gradient(circle at 50% 35%,#1b1b2f 0%,#0a0a12 70%);color:#fff;opacity:0;pointer-events:none;
        transition:opacity .3s ease;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;padding:24px}
      #clip-end.on{opacity:1}
      #clip-end .logo{font-size:56px;font-weight:800;letter-spacing:-1px}
      #clip-end .sub{font-size:26px;font-weight:600;opacity:.9}
      #clip-end .url{font-size:30px;font-weight:700;color:#64d2ff;margin-top:10px}
    `;
    document.head.appendChild(st);
    const cap = document.createElement('div');
    cap.id = 'clip-cap';
    document.body.appendChild(cap);
    const end = document.createElement('div');
    end.id = 'clip-end';
    end.innerHTML = `<div class="logo">Boredory</div><div class="sub">${title}</div><div class="url">boredory.com</div>`;
    document.body.appendChild(end);
  }, meta.title);

  const clip = meta.clip;
  const duration = clip.duration ?? 16;
  const steps = [...(clip.steps || [])].sort((a, b) => a.at - b.at);
  const captions = [...(clip.captions || [])].sort((a, b) => a.at - b.at);

  let stepIdx = 0;
  let capIdx = -1;
  let activeDrag = null;
  let endShown = false;
  let frame = 0;
  const t0 = Date.now();
  const px = (v) => (v ?? 0.5) * W;
  const py = (v) => (v ?? 0.5) * H;

  while (true) {
    const t = (Date.now() - t0) / 1000;
    if (t >= duration) break;

    // captions (latest one whose `at` has passed)
    let want = -1;
    for (let i = 0; i < captions.length; i++) if (t >= captions[i].at) want = i;
    if (want !== capIdx) {
      capIdx = want;
      const text = want >= 0 ? captions[want].text : '';
      await page.evaluate((tx) => {
        const el = document.getElementById('clip-cap');
        if (!el) return;
        el.textContent = tx;
        el.classList.toggle('on', !!tx);
      }, text);
    }
    // end card
    if (!endShown && t >= duration - 2) {
      endShown = true;
      await page.evaluate(() => document.getElementById('clip-end')?.classList.add('on'));
    }

    // advance drag
    if (activeDrag) {
      const k = Math.min(1, (Date.now() - activeDrag.at) / Math.max(1, activeDrag.dur * 1000));
      const x = activeDrag.x0 + (activeDrag.x1 - activeDrag.x0) * k;
      const y = activeDrag.y0 + (activeDrag.y1 - activeDrag.y0) * k;
      await page.mouse.move(x, y);
      if (k >= 1) {
        await page.mouse.up();
        activeDrag = null;
      }
    }

    // start due steps
    while (stepIdx < steps.length && steps[stepIdx].at <= t) {
      const s = steps[stepIdx++];
      const x = px(s.x);
      const y = py(s.y);
      if (s.type === 'click') {
        await page.mouse.click(x, y);
      } else if (s.type === 'move') {
        await page.mouse.move(x, y);
      } else if (s.type === 'key') {
        await page.keyboard.press(s.key || 'Space');
      } else if (s.type === 'drag') {
        if (activeDrag) await page.mouse.up().catch(() => undefined);
        await page.mouse.move(x, y);
        await page.mouse.down();
        activeDrag = { x0: x, y0: y, x1: px(s.toX ?? s.x), y1: py(s.toY ?? s.y), at: Date.now(), dur: s.dur ?? 0.6 };
      }
      // 'wait' does nothing
    }

    await page.screenshot({ path: resolve(framesDir, `f-${String(frame).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 88 });
    frame++;
    const nextAt = t0 + (frame / FPS) * 1000;
    const wait = nextAt - Date.now();
    if (wait > 0) await page.waitForTimeout(wait);
  }
  if (activeDrag) await page.mouse.up().catch(() => undefined);
  await ctx.close();

  if (frame < 8) throw new Error(`only captured ${frame} frames`);

  // encode variants
  await encodeVariants(framesDir, outDir);

  // cover at ~55% through the clip
  const coverFrame = Math.min(frame - 1, Math.floor(frame * 0.55));
  await sharp(resolve(framesDir, `f-${String(coverFrame).padStart(4, '0')}.jpg`)).resize(1080, 1920).jpeg({ quality: 88 }).toFile(resolve(outDir, 'cover.jpg'));

  // captions
  for (const [name, body] of Object.entries(captionFiles(meta, dateTag))) {
    writeFileSync(resolve(outDir, name), body, 'utf8');
  }
  if (!keepFrames) rmSync(framesDir, { recursive: true, force: true });
  return { dir: outDir, frames: frame, errors };
}

/* ---------------------------------- main ---------------------------------- */
const server = await startServer().catch((err) => {
  console.error('[clips] failed to start preview server:', err.message);
  process.exit(1);
});
let browser;
try {
  browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch());
} catch (err) {
  console.error('[clips] could not launch a browser:', err.message);
  server.kill();
  process.exit(1);
}
mkdirSync(reportDir, { recursive: true });

let ok = 0;
for (const slug of slugList) {
  const meta = metaFor(slug);
  if (!meta) {
    console.warn(`[clips] unknown slug ${slug} — skipped`);
    continue;
  }
  if (!meta.clip?.steps?.length) {
    console.warn(`[clips] ${slug} has no clip script — skipped`);
    continue;
  }
  const startedAt = Date.now();
  try {
    const res = await recordClip(browser, meta);
    ok++;
    const files = readdirSync(res.dir);
    console.log(`[clips] OK ${slug} — ${res.frames} frames in ${((Date.now() - startedAt) / 1000).toFixed(0)}s → ${res.dir.replace(root + '\\', '').replace(root + '/', '')} (${files.length} files)${res.errors.length ? ' errors=' + res.errors.join(' | ') : ''}`);
  } catch (err) {
    console.error(`[clips] FAIL ${slug}: ${err.message}`);
  }
}
await browser.close();
server.kill();
console.log(`\n[clips] ${ok}/${slugList.length} clips built → outbox/`);
process.exit(ok === slugList.length ? 0 : 1);

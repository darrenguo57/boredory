import type { GameApi, GameModule } from './types';
import { TAU, clamp, rand, pick, chance, seeded, angleDiff, easeOutCubic, easeOutBack } from '../lib/math';
import { Particles } from '../lib/particles';

type PathSink = {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void;
  closePath(): void;
};

/** Scenery palettes — a new view appears every time a window is wiped clean. */
const SCENERIES = [
  {
    name: 'Kyoto Autumn',
    sky: ['#35276b', '#8a3c84', '#dd5f6a', '#ff9a52', '#ffd37a'],
    sun: ['#fffbe9', '#ffe08a', '#ffb24d'],
    glow: ['rgba(255,244,190,0.95)', 'rgba(255,200,110,0.5)', 'rgba(255,140,90,0.2)', 'rgba(255,120,80,0)'],
    cloud: ['rgba(255,183,158,0.55)', 'rgba(255,208,165,0.5)', 'rgba(255,160,140,0.42)', 'rgba(214,116,160,0.45)'],
    hills: ['#8d4478', '#6b3266', '#4a2356', '#2c1436', '#1d0c26'],
    lake: ['#ffc469', '#f0805f', '#a24a7a', '#4b2a68'],
    reflect: 'rgba(255, 236, 176, ',
    fx: 'leaves' as const,
    stars: 0,
  },
  {
    name: 'Alpine Winter',
    sky: ['#2b4d7e', '#5b88ba', '#a6c9e2', '#dcecf8', '#f6fcff'],
    sun: ['#ffffff', '#eef7ff', '#c9e0f4'],
    glow: ['rgba(255,255,255,0.9)', 'rgba(220,238,255,0.45)', 'rgba(190,220,250,0.18)', 'rgba(180,210,245,0)'],
    cloud: ['rgba(255,255,255,0.62)', 'rgba(240,248,255,0.5)', 'rgba(226,240,255,0.42)', 'rgba(210,228,248,0.4)'],
    hills: ['#9fb8d2', '#7b96b6', '#5a7392', '#3c5370', '#24374e'],
    lake: ['#e2f0fa', '#bcd6ea', '#93b4cd', '#5e7f9c'],
    reflect: 'rgba(255, 255, 255, ',
    fx: 'snow' as const,
    stars: 0,
  },
  {
    name: 'Santorini Summer',
    sky: ['#1f6fb2', '#49a0d8', '#86c8ec', '#c6e6f7', '#f6fbff'],
    sun: ['#ffffff', '#fff5c8', '#ffd266'],
    glow: ['rgba(255,252,224,0.95)', 'rgba(255,236,170,0.45)', 'rgba(255,224,140,0.18)', 'rgba(255,220,130,0)'],
    cloud: ['rgba(255,255,255,0.7)', 'rgba(238,248,255,0.55)', 'rgba(226,242,255,0.45)', 'rgba(240,250,255,0.5)'],
    hills: ['#6fa8b8', '#4f8ea3', '#3a7085', '#26505f', '#173845'],
    lake: ['#a8e0f0', '#6cc3de', '#3f9bc0', '#1f6f95'],
    reflect: 'rgba(255, 250, 214, ',
    fx: 'gulls' as const,
    stars: 0,
  },
  {
    name: 'Iceland Aurora',
    sky: ['#050a1e', '#0d1f3c', '#173e52', '#2b6a63', '#7fd1a0'],
    sun: ['#f6fffa', '#dcf8ea', '#a8e6c6'],
    glow: ['rgba(180,255,220,0.85)', 'rgba(120,230,190,0.35)', 'rgba(80,190,170,0.15)', 'rgba(60,160,150,0)'],
    cloud: ['rgba(120,200,190,0.32)', 'rgba(90,170,170,0.26)', 'rgba(70,140,150,0.22)', 'rgba(120,200,190,0.2)'],
    hills: ['#1d4a56', '#143540', '#0d212c', '#07141e', '#040c14'],
    lake: ['#7fd1a0', '#3fa07e', '#1f6a5c', '#0e3a3a'],
    reflect: 'rgba(190, 255, 224, ',
    fx: 'aurora' as const,
    stars: 1,
  },
];

function rr(p: PathSink, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2);
  p.moveTo(x + k, y);
  p.arcTo(x + w, y, x + w, y + h, k);
  p.arcTo(x + w, y + h, x, y + h, k);
  p.arcTo(x, y + h, x, y, k);
  p.arcTo(x, y, x + w, y, k);
  p.closePath();
}

function star4(c: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number, alpha: number, color: string) {
  if (alpha <= 0.01 || size <= 0.2) return;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.globalAlpha = Math.min(1, alpha);
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? size : size * 0.3;
    const a = (i / 8) * TAU;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
  c.fill();
  c.restore();
}

function distToSeg(px: number, py: number, x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - x0) * dx + (py - y0) * dy) / l2 : 0;
  t = clamp(t, 0, 1);
  const qx = x0 + dx * t;
  const qy = y0 + dy * t;
  return Math.hypot(px - qx, py - qy);
}

interface Twinkle {
  x: number;
  y: number;
  t: number;
  life: number;
  size: number;
  rot: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;

    const fog = document.createElement('canvas');
    const fctx = fog.getContext('2d') as CanvasRenderingContext2D;
    let fogDpr = 1;

    const parts = new Particles(360);
    let sparkles: Twinkle[] = [];
    let shineStars: { x: number; y: number; ph: number; size: number }[] = [];

    // layout
    let W = 0;
    let H = 0;
    let ready = false;
    let frame = 18;
    let gx = 0;
    let gy = 0;
    let glassW = 0;
    let glassH = 0;
    let bw = 140;
    let minD = 300;
    // progress grid over the glass
    let gnx = 0;
    let gny = 0;
    let gc = 12;
    let grid = new Uint8Array(0);
    let total = 0;
    let cleaned = 0;
    let lastPct = -1;

    let best = storage.get<number>('window-squeegee:best', 0);
    let time = 0;
    let startedAt = 0;
    let elapsed = 0;
    let finished = false;
    /** which outside view is currently showing — advances after each clean window */
    let sceneryIdx = 0;
    let shineT = 0;
    let dragging = false;
    let toolX = 0;
    let toolY = 0;
    let toolAng = 0;
    let targetAng = 0;
    let emitT = -1;
    let soundT = -1;

    /* ------------------------------ layout ------------------------------- */
    function layout(w: number, h: number) {
      W = w;
      H = h;
      minD = Math.min(w, h);
      frame = clamp(minD * 0.045, 10, 24);
      glassW = w * 0.84;
      glassH = h * 0.8;
      gx = (w - glassW) / 2;
      gy = h * 0.49 - glassH / 2;
      bw = clamp(minD * 0.34, 76, 176);

      buildFog();
      buildGrid();

      const rnd = seeded(909);
      shineStars = [];
      for (let i = 0; i < 14; i++) {
        shineStars.push({
          x: gx + (0.06 + rnd() * 0.88) * glassW,
          y: gy + (0.08 + rnd() * 0.84) * glassH,
          ph: rnd() * TAU,
          size: clamp(minD * 0.036, 5, 13) * (0.7 + rnd() * 0.6),
        });
      }

      parts.clear();
      sparkles = [];
      startedAt = 0;
      elapsed = 0;
      finished = false;
      shineT = 0;
      dragging = false;
      toolX = gx + glassW * 0.76;
      toolY = gy + glassH * 0.74;
      toolAng = 0;
      targetAng = 0;
      emitT = -1;
      soundT = -1;
      lastPct = -1;
      ready = true;
      api.setScore('Cleared', '0%', best ? `${best.toFixed(1)}s` : undefined);
      api.setProgress(0);
    }

    function buildFog() {
      fogDpr = Math.min(window.devicePixelRatio || 1, 2);
      fog.width = Math.max(1, Math.round(W * fogDpr));
      fog.height = Math.max(1, Math.round(H * fogDpr));
      fctx.setTransform(1, 0, 0, 1, 0, 0);
      fctx.clearRect(0, 0, fog.width, fog.height);
      fctx.setTransform(fogDpr, 0, 0, fogDpr, 0, 0);

      fctx.save();
      fctx.beginPath();
      fctx.rect(gx, gy, glassW, glassH);
      fctx.clip();

      // milky condensation base
      const base = fctx.createLinearGradient(0, gy, 0, gy + glassH);
      base.addColorStop(0, 'rgba(228, 240, 250, 0.94)');
      base.addColorStop(0.5, 'rgba(214, 230, 243, 0.91)');
      base.addColorStop(1, 'rgba(198, 219, 237, 0.92)');
      fctx.fillStyle = base;
      fctx.fillRect(gx, gy, glassW, glassH);

      const rnd = seeded(31337);
      const small = Math.min(glassW, glassH);

      // cloudy patches
      for (let i = 0; i < 46; i++) {
        const bx = gx + rnd() * glassW;
        const by = gy + rnd() * glassH;
        const br = (0.08 + rnd() * 0.2) * small;
        const rg = fctx.createRadialGradient(bx, by, 0, bx, by, br);
        rg.addColorStop(0, 'rgba(255,255,255,0.55)');
        rg.addColorStop(0.6, 'rgba(242, 249, 255, 0.28)');
        rg.addColorStop(1, 'rgba(242, 249, 255, 0)');
        fctx.fillStyle = rg;
        fctx.beginPath();
        fctx.arc(bx, by, br, 0, TAU);
        fctx.fill();
      }
      // micro droplets
      for (let i = 0; i < 170; i++) {
        const bx = gx + rnd() * glassW;
        const by = gy + rnd() * glassH;
        const br = 1 + rnd() * 2.6;
        fctx.fillStyle = 'rgba(150, 182, 208, 0.22)';
        fctx.beginPath();
        fctx.arc(bx + br * 0.25, by + br * 0.3, br * 0.8, 0, TAU);
        fctx.fill();
        fctx.fillStyle = 'rgba(255,255,255,0.42)';
        fctx.beginPath();
        fctx.arc(bx, by, br * 0.75, 0, TAU);
        fctx.fill();
      }
      // run-off drips
      fctx.lineCap = 'round';
      for (let i = 0; i < 14; i++) {
        const bx = gx + rnd() * glassW;
        const len = (0.1 + rnd() * 0.4) * glassH;
        fctx.strokeStyle = 'rgba(255,255,255,0.28)';
        fctx.lineWidth = 2 + rnd() * 5;
        fctx.beginPath();
        fctx.moveTo(bx, gy);
        fctx.lineTo(bx + (rnd() - 0.5) * 8, gy + len);
        fctx.stroke();
      }
      // soap suds clusters in the corners and along the edges
      const suds: [number, number][] = [
        [0.08, 0.9],
        [0.9, 0.88],
        [0.1, 0.1],
        [0.92, 0.12],
        [0.5, 0.95],
        [0.06, 0.55],
        [0.95, 0.55],
      ];
      for (const [ux, uy] of suds) {
        const cxs = gx + ux * glassW;
        const cys = gy + uy * glassH;
        for (let k = 0; k < 16; k++) {
          const a = rnd() * TAU;
          const d = rnd() * small * 0.12;
          const bx = cxs + Math.cos(a) * d * 1.25;
          const by = cys + Math.sin(a) * d * 0.8;
          const br = 4 + rnd() * 12;
          fctx.fillStyle = 'rgba(255,255,255,0.74)';
          fctx.beginPath();
          fctx.arc(bx, by, br, 0, TAU);
          fctx.fill();
          fctx.strokeStyle = 'rgba(186, 212, 234, 0.6)';
          fctx.lineWidth = 1;
          fctx.stroke();
          fctx.fillStyle = 'rgba(255,255,255,0.92)';
          fctx.beginPath();
          fctx.arc(bx - br * 0.3, by - br * 0.32, br * 0.22, 0, TAU);
          fctx.fill();
        }
      }
      fctx.restore();
    }

    function buildGrid() {
      gc = Math.max(7, Math.sqrt((glassW * glassH) / 950));
      gnx = Math.ceil(glassW / gc);
      gny = Math.ceil(glassH / gc);
      grid = new Uint8Array(gnx * gny);
      total = 0;
      for (let j = 0; j < gny; j++) {
        for (let i = 0; i < gnx; i++) {
          const cx = gx + (i + 0.5) * gc;
          const cy = gy + (j + 0.5) * gc;
          if (cx <= gx + glassW && cy <= gy + glassH) {
            grid[j * gnx + i] = 1;
            total++;
          }
        }
      }
      cleaned = 0;
    }

    /* ------------------------------ logic -------------------------------- */
    function eraseSwath(x0: number, y0: number, x1: number, y1: number) {
      fctx.save();
      fctx.beginPath();
      fctx.rect(gx, gy, glassW, glassH);
      fctx.clip();
      fctx.globalCompositeOperation = 'destination-out';
      fctx.strokeStyle = '#000';
      fctx.fillStyle = '#000';
      fctx.lineWidth = bw;
      fctx.lineCap = 'round';
      fctx.lineJoin = 'round';
      fctx.beginPath();
      fctx.moveTo(x0, y0);
      fctx.lineTo(x1, y1);
      fctx.stroke();

      // faint squeaky streaks left inside the wiped swath
      const dx = x1 - x0;
      const dy = y1 - y0;
      const dl = Math.hypot(dx, dy);
      if (dl > 6) {
        const nx = -dy / dl;
        const ny = dx / dl;
        fctx.globalCompositeOperation = 'source-over';
        fctx.strokeStyle = 'rgba(230, 242, 253, 0.15)';
        fctx.lineWidth = Math.max(1.5, bw * 0.035);
        for (const off of [-0.24, 0.18]) {
          fctx.beginPath();
          fctx.moveTo(x0 + nx * bw * off, y0 + ny * bw * off);
          fctx.lineTo(x1 + nx * bw * off, y1 + ny * bw * off);
          fctx.stroke();
        }
      }
      fctx.restore();
    }

    function markCleaned(x0: number, y0: number, x1: number, y1: number) {
      const rad = bw * 0.46;
      const lo = Math.min(x0, x1) - rad;
      const hi = Math.max(x0, x1) + rad;
      const to = Math.min(y0, y1) - rad;
      const bo = Math.max(y0, y1) + rad;
      const i0 = Math.max(0, Math.floor((lo - gx) / gc));
      const i1 = Math.min(gnx - 1, Math.floor((hi - gx) / gc));
      const j0 = Math.max(0, Math.floor((to - gy) / gc));
      const j1 = Math.min(gny - 1, Math.floor((bo - gy) / gc));
      let hit = 0;
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const idx = j * gnx + i;
          if (!grid[idx]) continue;
          const cx = gx + (i + 0.5) * gc;
          const cy = gy + (j + 0.5) * gc;
          if (distToSeg(cx, cy, x0, y0, x1, y1) <= rad) {
            grid[idx] = 0;
            cleaned++;
            hit++;
          }
        }
      }
      return hit;
    }

    function finishUp() {
      finished = true;
      elapsed = Math.max(0, time - startedAt);
      shineT = 0;
      // vanish any last wisps of fog so the view is pristine
      fctx.save();
      fctx.setTransform(1, 0, 0, 1, 0, 0);
      fctx.clearRect(0, 0, fog.width, fog.height);
      fctx.restore();
      audio.play('chime');
      audio.play('bell', { gain: 0.14 });
      const cxs = gx + glassW * 0.5;
      const cys = gy + glassH * 0.45;
      parts.burst(cxs, cys, {
        count: api.reducedMotion ? 14 : 34,
        colors: ['#ffffff', '#ffe28a', '#ffd0a1', '#bde6ff'],
        speed: 340,
        gravity: 90,
        life: 1.0,
        size: 4,
        shape: 'spark',
      });
      let isBest = false;
      if (!best || elapsed < best) {
        best = Math.round(elapsed * 10) / 10;
        storage.set('window-squeegee:best', best);
        isBest = true;
      }
      api.setScore('Cleared', '100%', `${best.toFixed(1)}s`);
      api.setProgress(1);
      // next panorama slides in behind the glass as soon as the wipe lands
      sceneryIdx = (sceneryIdx + 1) % SCENERIES.length;
      const nextName = SCENERIES[sceneryIdx % SCENERIES.length].name;
      api.hint(
        isBest
          ? `Crystal clear in ${elapsed.toFixed(1)}s — new best! Next view: ${nextName}`
          : `Crystal clear in ${elapsed.toFixed(1)}s — next view: ${nextName}`,
      );
    }

    function updateProgress() {
      const ratio = total ? cleaned / total : 0;
      const pct = Math.floor(ratio * 100);
      if (pct !== lastPct) {
        lastPct = pct;
        api.setProgress(ratio);
        if (!finished) api.setScore('Cleared', `${Math.min(100, pct)}%`, best ? `${best.toFixed(1)}s` : undefined);
      }
      if (ratio >= 0.97 && !finished && startedAt) finishUp();
    }

    function wipe(x0: number, y0: number, x1: number, y1: number) {
      if (!ready) return 0;
      if (!startedAt) startedAt = time;
      eraseSwath(x0, y0, x1, y1);
      const hit = markCleaned(x0, y0, x1, y1);
      updateProgress();
      return hit;
    }

    function dripDrops(silent: boolean) {
      if (api.reducedMotion) return;
      const dirX = Math.cos(toolAng);
      const dirY = Math.sin(toolAng);
      const trX = -Math.sin(toolAng);
      const trY = Math.cos(toolAng);
      for (const s of [-1, 1]) {
        const ex = toolX + dirX * bw * 0.46 * s + trX * 5;
        const ey = toolY + dirY * bw * 0.46 * s + trY * 5;
        parts.spawn({
          x: ex,
          y: ey,
          vx: trX * rand(15, 65) + rand(-22, 22),
          vy: rand(20, 70),
          max: rand(0.4, 0.75),
          size: rand(2.2, silent ? 3.6 : 4.4),
          color: pick(['#dff4ff', '#ffffff', '#9fdcff', '#cdefff']),
          gravity: 720,
          drag: 0.98,
        });
      }
      if (chance(0.35)) {
        parts.spawn({
          x: toolX + rand(-bw * 0.4, bw * 0.4),
          y: toolY + rand(-bw * 0.3, bw * 0.3),
          vx: rand(-30, 30),
          vy: rand(-30, 10),
          max: rand(0.4, 0.7),
          size: rand(4, 8),
          color: 'rgba(255,255,255,0.8)',
          gravity: -30,
          drag: 0.94,
        });
      }
    }

    function wipeFx(x: number, y: number, hit: number, moving: boolean) {
      if (time - emitT > 0.04) {
        emitT = time;
        dripDrops(!moving);
      }
      if (hit > 0 && chance(0.45) && sparkles.length < 24) {
        sparkles.push({
          x: clamp(x + rand(-bw * 0.4, bw * 0.4), gx + 4, gx + glassW - 4),
          y: clamp(y + rand(-bw * 0.4, bw * 0.4), gy + 4, gy + glassH - 4),
          t: 0,
          life: rand(0.35, 0.7),
          size: rand(5, 11),
          rot: rand(0, TAU),
        });
      }
      if (time - soundT > 0.09) {
        soundT = time;
        audio.noise({ freq: 2200 + rand(0, 900), q: 7, gain: 0.06, dur: 0.085, type: 'bandpass' });
        if (chance(0.3)) audio.tone(1500 + rand(0, 600), 0.07, { type: 'sine', slideTo: 2200 + rand(0, 500), gain: 0.028 });
      }
    }

    pointer.onDown = (p) => {
      if (!ready) return;
      dragging = true;
      toolX = p.x;
      toolY = p.y;
      const hit = wipe(p.x, p.y, p.x, p.y);
      wipeFx(p.x, p.y, hit, false);
    };
    pointer.onMove = (p) => {
      if (!ready || !p.down) return;
      dragging = true;
      const dx = p.x - p.px;
      const dy = p.y - p.py;
      if (Math.hypot(dx, dy) > 2.5) targetAng = Math.atan2(dy, dx) + Math.PI / 2;
      const hit = wipe(p.px, p.py, p.x, p.y);
      toolX = p.x;
      toolY = p.y;
      wipeFx(p.x, p.y, hit, true);
    };
    pointer.onUp = () => {
      dragging = false;
      targetAng = 0;
    };
    pointer.onHover = (x, y) => {
      if (!ready || dragging || finished) return;
      toolX = clamp(x, 10, W - 10);
      toolY = clamp(y, 10, H - 10);
    };

    /* ------------------------------- drawing ------------------------------ */
    function drawHills(baseY: number, amp: number, k: number, ph: number, color: string) {
      ctx.beginPath();
      ctx.moveTo(gx - 2, gy + glassH + 2);
      const n = 30;
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        const x = gx - 2 + (glassW + 4) * u;
        const y =
          baseY -
          amp *
            (0.55 * Math.sin(k * u * TAU + ph) +
              0.3 * Math.sin(k * 2.3 * u * TAU + ph * 1.6) +
              0.15 * Math.sin(k * 4.1 * u * TAU + ph * 0.7));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(gx + glassW + 2, gy + glassH + 2);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }

    function drawLandscape(t: number) {
      const sc = SCENERIES[sceneryIdx % SCENERIES.length];
      const horizon = gy + glassH * 0.62;
      const lakeY = gy + glassH * 0.74;
      const sunX = gx + glassW * 0.62;
      const sunY = gy + glassH * 0.585;
      const sunR = Math.min(glassW, glassH) * 0.15;

      // sky
      const sky = ctx.createLinearGradient(0, gy, 0, horizon);
      sky.addColorStop(0, sc.sky[0]);
      sky.addColorStop(0.26, sc.sky[1]);
      sky.addColorStop(0.5, sc.sky[2]);
      sky.addColorStop(0.74, sc.sky[3]);
      sky.addColorStop(1, sc.sky[4]);
      ctx.fillStyle = sky;
      ctx.fillRect(gx, gy, glassW, horizon - gy);

      // stars for night scenes
      if (sc.stars) {
        const srd = seeded(7001);
        ctx.save();
        for (let i = 0; i < 46; i++) {
          const sx0 = gx + srd() * glassW;
          const sy0 = gy + srd() * glassH * 0.4;
          const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.6 + srd() * 1.6) + i));
          ctx.globalAlpha = 0.25 + tw * 0.6;
          ctx.fillStyle = '#eafff6';
          ctx.beginPath();
          ctx.arc(sx0, sy0, 0.8 + srd() * 1.4, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      // sun glow
      const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 4.4);
      glow.addColorStop(0, sc.glow[0]);
      glow.addColorStop(0.3, sc.glow[1]);
      glow.addColorStop(0.65, sc.glow[2]);
      glow.addColorStop(1, sc.glow[3]);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 4.4, 0, TAU);
      ctx.fill();

      // sun disc
      const sun = ctx.createRadialGradient(sunX - sunR * 0.3, sunY - sunR * 0.3, sunR * 0.1, sunX, sunY, sunR);
      sun.addColorStop(0, sc.sun[0]);
      sun.addColorStop(0.55, sc.sun[1]);
      sun.addColorStop(1, sc.sun[2]);
      ctx.fillStyle = sun;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, TAU);
      ctx.fill();

      // soft cloud bands
      ctx.save();
      const clouds: [number, number, number, number, string][] = [
        [0.24, 0.2, 0.3, 0.026, sc.cloud[0]],
        [0.72, 0.16, 0.24, 0.02, sc.cloud[1]],
        [0.5, 0.33, 0.34, 0.022, sc.cloud[2]],
        [0.16, 0.42, 0.26, 0.018, sc.cloud[3]],
        [0.84, 0.37, 0.22, 0.016, sc.cloud[1]],
      ];
      for (const [ux, uy, uw, uh, col] of clouds) {
        const drift = Math.sin(t * 0.12 + ux * 9) * glassW * 0.02;
        const cx0 = gx + ux * glassW + drift;
        const cy0 = gy + uy * glassH;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(cx0, cy0, uw * glassW * 0.5, uh * glassH, 0, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(cx0 + uw * glassW * 0.16, cy0 - uh * glassH * 0.5, uw * glassW * 0.28, uh * glassH * 0.6, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // birds
      ctx.strokeStyle = 'rgba(50, 22, 60, 0.75)';
      ctx.lineWidth = Math.max(1.2, minD * 0.004);
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const bx = gx + (0.2 + i * 0.065) * glassW + Math.sin(t * 0.25 + i) * glassW * 0.02 + ((t * 6 + i * 30) % (glassW * 0.5)) * 0.15;
        const by = gy + (0.2 + (i % 2) * 0.055 + i * 0.012) * glassH + Math.sin(t * 0.6 + i * 2) * 4;
        const s = clamp(minD * 0.012, 4, 9) * (0.8 + (i % 3) * 0.18);
        const flap = Math.sin(t * 5 + i * 1.4) * s * 0.45;
        ctx.beginPath();
        ctx.moveTo(bx - s, by - flap);
        ctx.quadraticCurveTo(bx - s * 0.4, by - s * 0.35, bx, by);
        ctx.quadraticCurveTo(bx + s * 0.4, by - s * 0.35, bx + s, by - flap);
        ctx.stroke();
      }

      // distant hills
      drawHills(horizon + glassH * 0.01, glassH * 0.075, 1.1, 0.6, sc.hills[0]);
      drawHills(horizon + glassH * 0.05, glassH * 0.06, 1.5, 2.4, sc.hills[1]);

      // lake
      const lake = ctx.createLinearGradient(0, lakeY, 0, gy + glassH);
      lake.addColorStop(0, sc.lake[0]);
      lake.addColorStop(0.3, sc.lake[1]);
      lake.addColorStop(0.7, sc.lake[2]);
      lake.addColorStop(1, sc.lake[3]);
      ctx.fillStyle = lake;
      ctx.fillRect(gx, lakeY, glassW, gy + glassH - lakeY);

      // shimmering sun reflection on the water
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx, lakeY, glassW, gy + glassH - lakeY);
      ctx.clip();
      const bands = 12;
      for (let i = 0; i < bands; i++) {
        const yy = lakeY + ((i + 0.5) / bands) * (gy + glassH - lakeY);
        const wgt = 0.35 + (i / bands) * 0.65;
        const ww = sunR * (0.55 + wgt * 1.3) * (0.75 + 0.25 * Math.sin(t * 1.8 + i * 1.3));
        ctx.fillStyle = `${sc.reflect}${(0.5 - i * 0.032).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(sunX + Math.sin(t * 1.1 + i * 0.9) * sunR * 0.16, yy, ww, Math.max(1.5, glassH * 0.008), 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // ---- scenery-specific weather ----
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx, gy, glassW, glassH);
      ctx.clip();
      if (sc.fx === 'snow') {
        const rnd = seeded(881);
        for (let i = 0; i < 70; i++) {
          const bx = gx + rnd() * glassW + Math.sin(t * 0.6 + i) * 8;
          const by = gy + ((rnd() * glassH + t * (14 + rnd() * 26)) % glassH);
          ctx.fillStyle = `rgba(255,255,255,${0.45 + rnd() * 0.4})`;
          ctx.beginPath();
          ctx.arc(bx, by, 0.9 + rnd() * 1.8, 0, TAU);
          ctx.fill();
        }
      } else if (sc.fx === 'leaves') {
        const rnd = seeded(882);
        for (let i = 0; i < 16; i++) {
          const bx = gx + ((rnd() * glassW + t * (18 + rnd() * 26)) % glassW);
          const by = gy + ((rnd() * glassH + t * (22 + rnd() * 30)) % glassH);
          ctx.save();
          ctx.translate(bx, by);
          ctx.rotate(t * (0.6 + rnd()) + i);
          ctx.fillStyle = i % 3 === 0 ? 'rgba(255,140,70,0.85)' : i % 3 === 1 ? 'rgba(228,72,60,0.8)' : 'rgba(255,196,90,0.8)';
          ctx.beginPath();
          ctx.ellipse(0, 0, 5 + rnd() * 3, 2.2 + rnd(), 0, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      } else if (sc.fx === 'aurora') {
        ctx.globalCompositeOperation = 'lighter';
        for (let band = 0; band < 4; band++) {
          const yBase = gy + glassH * (0.12 + band * 0.07);
          const grad = ctx.createLinearGradient(gx, yBase, gx, yBase + glassH * 0.34);
          grad.addColorStop(0, 'rgba(120,255,200,0)');
          grad.addColorStop(0.4, `rgba(${band % 2 ? '140,220,255' : '130,255,190'},0.22)`);
          grad.addColorStop(1, 'rgba(80,200,180,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(gx, yBase);
          for (let x = 0; x <= glassW; x += glassW / 24) {
            ctx.lineTo(gx + x, yBase + Math.sin(x / glassW * 6 + t * 0.5 + band) * glassH * 0.045);
          }
          ctx.lineTo(gx + glassW, yBase + glassH * 0.34);
          ctx.lineTo(gx, yBase + glassH * 0.34);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      } else if (sc.fx === 'gulls') {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = Math.max(1, minD * 0.0035);
        ctx.lineCap = 'round';
        for (let i = 0; i < 5; i++) {
          const bx = gx + ((i * 0.22 + (t * 0.05 + i * 0.13)) % 1) * glassW;
          const by = gy + glassH * (0.22 + (i % 3) * 0.06) + Math.sin(t * 1.2 + i) * 6;
          const s = minD * 0.016;
          const fl = Math.sin(t * 4 + i) * s * 0.5;
          ctx.beginPath();
          ctx.moveTo(bx - s, by - fl);
          ctx.quadraticCurveTo(bx - s * 0.4, by - s * 0.3, bx, by);
          ctx.quadraticCurveTo(bx + s * 0.4, by - s * 0.3, bx + s, by - fl);
          ctx.stroke();
        }
      }
      ctx.restore();

      // near hills framing the lake
      drawHills(lakeY + glassH * 0.015, glassH * 0.05, 0.9, 4.1, sc.hills[2]);
      drawHills(gy + glassH * 0.93, glassH * 0.075, 1.3, 1.2, sc.hills[3]);
      drawHills(gy + glassH * 1.0, glassH * 0.06, 1.7, 3.3, sc.hills[4]);
    }

    function drawWindow(t: number, dark: boolean) {
      const fx = gx - frame;
      const fy = gy - frame;
      const fw = glassW + frame * 2;
      const fh = glassH + frame * 2;

      // window drop shadow on the wall
      ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.beginPath();
      rr(ctx, fx - frame * 0.35 + 4, fy - frame * 0.2 + 9, fw + frame * 0.7, fh + frame * 0.5, frame * 1.1);
      ctx.fill();

      // wooden frame
      const wood = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
      if (dark) {
        wood.addColorStop(0, '#81604d');
        wood.addColorStop(0.5, '#5d4033');
        wood.addColorStop(1, '#3d2a22');
      } else {
        wood.addColorStop(0, '#fffaf0');
        wood.addColorStop(0.5, '#f2e5d1');
        wood.addColorStop(1, '#d7bfa0');
      }
      ctx.fillStyle = wood;
      ctx.beginPath();
      rr(ctx, fx, fy, fw, fh, frame * 0.55);
      ctx.fill();

      // frame miter seams
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.3)' : 'rgba(120, 90, 60, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(fx + frame, fy);
      ctx.lineTo(fx, fy + frame);
      ctx.moveTo(fx + fw - frame, fy);
      ctx.lineTo(fx + fw, fy + frame);
      ctx.moveTo(fx + frame, fy + fh);
      ctx.lineTo(fx, fy + fh - frame);
      ctx.moveTo(fx + fw - frame, fy + fh);
      ctx.lineTo(fx + fw, fy + fh - frame);
      ctx.stroke();
      // frame top highlight
      ctx.strokeStyle = dark ? 'rgba(255, 220, 180, 0.22)' : 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx + frame * 0.8, fy + 2.5);
      ctx.lineTo(fx + fw - frame * 0.8, fy + 2.5);
      ctx.stroke();

      // glass: sunset view behind, fog on top
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx, gy, glassW, glassH);
      ctx.clip();
      drawLandscape(t);
      if (!finished) ctx.drawImage(fog, 0, 0, W, H);
      // subtle glass reflection bands
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.beginPath();
      ctx.moveTo(gx + glassW * 0.06, gy);
      ctx.lineTo(gx + glassW * 0.22, gy);
      ctx.lineTo(gx + glassW * 0.04, gy + glassH);
      ctx.lineTo(gx - glassW * 0.12, gy + glassH);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(gx + glassW * 0.27, gy);
      ctx.lineTo(gx + glassW * 0.32, gy);
      ctx.lineTo(gx + glassW * 0.14, gy + glassH);
      ctx.lineTo(gx + glassW * 0.09, gy + glassH);
      ctx.closePath();
      ctx.fill();
      // inner shadow of the frame on the glass
      const topSh = ctx.createLinearGradient(0, gy, 0, gy + frame * 1.3);
      topSh.addColorStop(0, 'rgba(20, 10, 30, 0.42)');
      topSh.addColorStop(1, 'rgba(20, 10, 30, 0)');
      ctx.fillStyle = topSh;
      ctx.fillRect(gx, gy, glassW, frame * 1.3);
      const leftSh = ctx.createLinearGradient(gx, 0, gx + frame * 1.1, 0);
      leftSh.addColorStop(0, 'rgba(20, 10, 30, 0.34)');
      leftSh.addColorStop(1, 'rgba(20, 10, 30, 0)');
      ctx.fillStyle = leftSh;
      ctx.fillRect(gx, gy, frame * 1.1, glassH);
      const rightSh = ctx.createLinearGradient(gx + glassW, 0, gx + glassW - frame * 0.7, 0);
      rightSh.addColorStop(0, 'rgba(255, 230, 200, 0.18)');
      rightSh.addColorStop(1, 'rgba(255, 230, 200, 0)');
      ctx.fillStyle = rightSh;
      ctx.fillRect(gx + glassW - frame * 0.7, gy, frame * 0.7, glassH);
      ctx.restore();

      // clean glass edge line
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.5)' : 'rgba(80, 50, 30, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(gx - 0.8, gy - 0.8, glassW + 1.6, glassH + 1.6);

      // windowsill
      const sillY = fy + fh - 1;
      const sillH = frame * 0.85;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      rr(ctx, fx - frame * 0.7 + 3, sillY + sillH - 2 + 6, fw + frame * 1.4, sillH * 0.6, sillH * 0.4);
      ctx.fill();
      const sill = ctx.createLinearGradient(0, sillY, 0, sillY + sillH);
      if (dark) {
        sill.addColorStop(0, '#9a745c');
        sill.addColorStop(0.4, '#6f4e3c');
        sill.addColorStop(1, '#46302a');
      } else {
        sill.addColorStop(0, '#fffdf7');
        sill.addColorStop(0.45, '#f4e9d8');
        sill.addColorStop(1, '#cfb795');
      }
      ctx.fillStyle = sill;
      ctx.beginPath();
      rr(ctx, fx - frame * 0.7, sillY, fw + frame * 1.4, sillH, sillH * 0.42);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      rr(ctx, fx - frame * 0.5, sillY + 2, fw + frame, Math.max(2, sillH * 0.18), sillH * 0.1);
      ctx.fill();
    }

    function drawSqueegee(t: number) {
      const tb = clamp(bw * 0.075, 7, 13);
      const hl = clamp(bw * 0.44, 34, 84);
      const bob = !dragging && !startedAt ? Math.sin(t * 2.2) * 3 : 0;
      const bx0 = toolX;
      const by0 = toolY + bob;

      // drop shadow on the glass
      ctx.save();
      ctx.translate(bx0 + 4, by0 + 6);
      ctx.rotate(toolAng);
      ctx.fillStyle = 'rgba(20, 14, 30, 0.2)';
      ctx.beginPath();
      rr(ctx, -bw / 2 - 4, -tb * 1.2 - hl * 0.6, bw + 8, tb * 2.2 + hl * 0.6, tb * 0.6);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(bx0, by0);
      ctx.rotate(toolAng);

      // rubber blade on the trailing side
      ctx.fillStyle = '#1f242c';
      ctx.beginPath();
      rr(ctx, -bw / 2 + 1, -tb * 0.1, bw - 2, tb, tb * 0.4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      rr(ctx, -bw / 2 + 6, tb * 0.5, bw - 12, Math.max(1.2, tb * 0.2), tb * 0.1);
      ctx.fill();

      // metal channel
      const mg = ctx.createLinearGradient(0, -tb * 1.45, 0, tb * 0.35);
      mg.addColorStop(0, '#f7fafd');
      mg.addColorStop(0.45, '#c2ccd9');
      mg.addColorStop(1, '#75808f');
      ctx.fillStyle = mg;
      ctx.beginPath();
      rr(ctx, -bw / 2 - 4, -tb * 1.45, bw + 8, tb * 1.5, tb * 0.34);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      rr(ctx, -bw / 2, -tb * 1.36, bw, Math.max(1.4, tb * 0.2), tb * 0.1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30, 40, 54, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      rr(ctx, -bw / 2 - 4, -tb * 1.45, bw + 8, tb * 1.5, tb * 0.34);
      ctx.stroke();

      // handle
      const hw = clamp(bw * 0.16, 15, 26);
      const hg = ctx.createLinearGradient(-hw / 2, 0, hw / 2, 0);
      hg.addColorStop(0, '#ffd08a');
      hg.addColorStop(0.35, '#ffab4a');
      hg.addColorStop(0.75, '#e97d1c');
      hg.addColorStop(1, '#a9550c');
      ctx.fillStyle = hg;
      ctx.beginPath();
      rr(ctx, -hw / 2, -tb * 1.3 - hl, hw, hl + tb * 0.6, hw * 0.44);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90, 40, 0, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      rr(ctx, -hw / 2, -tb * 1.3 - hl, hw, hl + tb * 0.6, hw * 0.44);
      ctx.stroke();
      // grip ridges
      ctx.strokeStyle = 'rgba(120, 55, 0, 0.35)';
      ctx.lineWidth = Math.max(1.2, tb * 0.14);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const yy = -tb * 1.3 - hl * (0.28 + i * 0.17);
        ctx.beginPath();
        ctx.moveTo(-hw * 0.26, yy);
        ctx.lineTo(hw * 0.26, yy);
        ctx.stroke();
      }
      // hanging hole
      ctx.fillStyle = 'rgba(60, 26, 0, 0.6)';
      ctx.beginPath();
      ctx.arc(0, -tb * 1.3 - hl * 0.84, Math.max(1.8, hw * 0.13), 0, TAU);
      ctx.fill();
      // handle shine
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      rr(ctx, -hw * 0.34, -tb * 1.3 - hl + 6, hw * 0.2, hl * 0.6, hw * 0.1);
      ctx.fill();

      ctx.restore();
    }

    function drawDone() {
      const k = easeOutBack(clamp(shineT / 0.4, 0, 1));
      const fs = clamp(minD * 0.07, 20, 38);
      const title = 'CRYSTAL CLEAR!';
      const sub = `${elapsed.toFixed(1)}s  ·  Best ${best.toFixed(1)}s`;
      const bh = fs * 1.75;
      const cy = bh * 0.72;
      ctx.save();
      ctx.translate(W / 2, cy);
      ctx.scale(k, k);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      const tw = ctx.measureText(title).width;
      ctx.font = `600 ${fs * 0.44}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      const sw = ctx.measureText(sub).width;
      const bwid = Math.max(tw, sw) + fs * 1.4;
      ctx.fillStyle = 'rgba(26, 14, 34, 0.76)';
      ctx.beginPath();
      rr(ctx, -bwid / 2, -bh / 2, bwid, bh, bh * 0.3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 196, 120, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      rr(ctx, -bwid / 2, -bh / 2, bwid, bh, bh * 0.3);
      ctx.stroke();
      ctx.font = `800 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(title, 0, -bh * 0.16);
      ctx.font = `600 ${fs * 0.44}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#ffd28f';
      ctx.fillText(sub, 0, bh * 0.25);
      ctx.restore();
    }

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== W || h !== H) layout(w, h);
      if (!ready) return;

      if (!dragging) targetAng = 0;
      toolAng += angleDiff(toolAng, targetAng) * Math.min(1, dt * 16);

      if (dragging && pointer.isDown) {
        if (time - emitT > 0.06) {
          emitT = time;
          dripDrops(true);
        }
      } else if (dragging) {
        dragging = false;
      }

      parts.update(dt);
      for (let i = sparkles.length - 1; i >= 0; i--) {
        sparkles[i].t += dt;
        if (sparkles[i].t >= sparkles[i].life) sparkles.splice(i, 1);
      }
      if (finished) shineT += dt;

      const pal = api.palette();
      // interior wall
      const wall = ctx.createLinearGradient(0, 0, 0, H);
      if (pal.dark) {
        wall.addColorStop(0, '#1d1626');
        wall.addColorStop(0.6, '#2a1f30');
        wall.addColorStop(1, '#17111e');
      } else {
        wall.addColorStop(0, '#f8f1e7');
        wall.addColorStop(0.6, '#efe1cf');
        wall.addColorStop(1, '#e2cfb8');
      }
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, W, H);
      // wallpaper stripes
      const stripe = clamp(W * 0.055, 22, 54);
      ctx.fillStyle = pal.dark ? 'rgba(255, 210, 170, 0.028)' : 'rgba(160, 120, 80, 0.055)';
      for (let x = stripe * 0.5; x < W; x += stripe) ctx.fillRect(x, 0, stripe * 0.42, H);
      // warm light spilling around the window
      const cx0 = gx + glassW * 0.5;
      const cy0 = gy + glassH * 0.5;
      const warm = ctx.createRadialGradient(cx0, cy0, Math.min(glassW, glassH) * 0.35, cx0, cy0, Math.max(W, H) * 0.72);
      warm.addColorStop(0, 'rgba(255, 178, 96, 0.42)');
      warm.addColorStop(0.55, 'rgba(255, 150, 90, 0.16)');
      warm.addColorStop(1, 'rgba(255, 150, 90, 0)');
      ctx.fillStyle = warm;
      ctx.fillRect(0, 0, W, H);

      drawWindow(t, pal.dark);

      if (finished) {
        // sparkle twinkles over the clean glass
        for (const s of shineStars) {
          const tw = 0.5 + 0.5 * Math.sin(t * 3.1 + s.ph);
          star4(ctx, s.x, s.y, s.size * (0.55 + 0.45 * tw), s.ph, 0.2 + 0.7 * tw, '#ffffff');
        }
        // sweeping glint across the pane
        const cyc = (shineT % 2.6) / 1.3;
        if (cyc <= 1) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(gx, gy, glassW, glassH);
          ctx.clip();
          const p = easeOutCubic(cyc);
          const bx = gx - glassW * 0.3 + p * glassW * 1.6;
          const wd = glassW * 0.12;
          const gg = ctx.createLinearGradient(bx - wd, 0, bx + wd, 0);
          gg.addColorStop(0, 'rgba(255,255,255,0)');
          gg.addColorStop(0.5, 'rgba(255,255,255,0.45)');
          gg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.moveTo(bx - wd - glassH * 0.3, gy);
          ctx.lineTo(bx + wd - glassH * 0.3, gy);
          ctx.lineTo(bx + wd + glassH * 0.3, gy + glassH);
          ctx.lineTo(bx - wd + glassH * 0.3, gy + glassH);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // idle target ring before the first wipe
      if (!startedAt && !finished && !api.reducedMotion) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.22 + pulse * 0.3})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 9]);
        ctx.lineDashOffset = -t * 26;
        ctx.beginPath();
        ctx.arc(gx + glassW * 0.42, gy + glassH * 0.5, bw * 0.42 + pulse * 6, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      for (const s of sparkles) {
        const k = clamp(s.t / s.life, 0, 1);
        const a = Math.sin(Math.PI * k);
        star4(ctx, s.x, s.y, s.size * (0.5 + 0.7 * a), s.rot + s.t * 2, a, k < 0.4 ? '#ffffff' : '#ffeab3');
      }

      parts.draw(ctx);
      drawSqueegee(t);
      if (finished) drawDone();
    });

    api.hint('Drag the squeegee across the glass to wipe away the fog — sound on!');
  },
};

export default game;

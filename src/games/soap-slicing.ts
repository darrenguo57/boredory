import type { GameApi, GameModule } from './types';
import { TAU, clamp, lerp, rand, pick, chance, seeded, angleDiff, easeOutCubic, easeOutBack } from '../lib/math';
import { Particles } from '../lib/particles';

type PathSink = {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void;
  closePath(): void;
};

function rr(p: PathSink, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2);
  p.moveTo(x + k, y);
  p.arcTo(x + w, y, x + w, y + h, k);
  p.arcTo(x + w, y + h, x, y + h, k);
  p.arcTo(x, y + h, x, y, k);
  p.arcTo(x, y, x + w, y, k);
  p.closePath();
}

function shade(hex: string, amt: number) {
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (amt >= 0) {
    r += (255 - r) * amt;
    g += (255 - g) * amt;
    b += (255 - b) * amt;
  } else {
    r *= 1 + amt;
    g *= 1 + amt;
    b *= 1 + amt;
  }
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

interface SoapPalette {
  a: string;
  core: string;
  b: string;
}

const SOAPS: SoapPalette[] = [
  { a: '#5eead4', core: '#ff6b9d', b: '#2dd4bf' },
  { a: '#c4b5fd', core: '#fde047', b: '#a78bfa' },
  { a: '#fda4af', core: '#38bdf8', b: '#fb7185' },
  { a: '#fdba74', core: '#4ade80', b: '#fb923c' },
  { a: '#7dd3fc', core: '#f472b6', b: '#38bdf8' },
  { a: '#d8b4fe', core: '#34d399', b: '#c084fc' },
];

interface Layer {
  y0: number;
  y1: number;
  color: string;
}

interface Band {
  a: number;
  b: number;
  color: string;
}

interface Ribbon {
  x: number;
  y: number;
  w: number;
  h: number;
  t: number;
  life: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  curl: number;
  curlT: number;
  grounded: boolean;
  bands: Band[];
}

interface FloatText {
  text: string;
  x: number;
  y: number;
  t: number;
  life: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const parts = new Particles(360);
    let slices: Ribbon[] = [];
    let floats: FloatText[] = [];
    let bubbles: { x: number; y: number; r: number; ph: number; sp: number }[] = [];

    // layout
    let W = 0;
    let H = 0;
    let ready = false;
    let BW = 300;
    let BH0 = 190;
    let barX = 0;
    let bBottom = 0;
    let boardH = 24;
    let restX = 0;
    let restY = 0;
    const REST_ANG = -0.3;

    // bar state
    let paletteIdx = 0;
    let layerDefs: Layer[] = [];
    let origTop = 0;
    let origBot = 0;
    let barTopY = 0;
    let slicesThisBar = 0;
    let barCuts = 0;
    let barStartedAt = 0;
    let barCleared = false;
    let clearT = 0;
    let entering = false;
    let enterT = 0;
    let bestMark = false;

    // knife / drag state
    let dragging = false;
    let hovering = false;
    let toolX = 0;
    let toolY = 0;
    let toolAng = 0;
    let targetAng = 0;
    let travel = 0;
    let pendingCut = false;
    let pendingCutY = 0;
    let dragDir = 1;

    // score
    let best = storage.get<number>('soap-slicing:best', 0);
    let slicesTotal = 0;
    let combo = 0;
    let lastCutT = -99;
    let time = 0;
    let emitT = -1;

    /* ------------------------------ layout ------------------------------- */
    function layout(w: number, h: number) {
      W = w;
      H = h;
      BW = clamp(Math.min(w * 0.5, h * 0.74), 110, 460);
      BH0 = BW * 0.62;
      bBottom = h * 0.74;
      barX = (w - BW) / 2;
      boardH = clamp(BH0 * 0.16, 12, 32);

      const knifeLen = clamp(BW * 1.15, 150, 430);
      restX = Math.min(w - knifeLen * 0.36, barX + BW * 0.86);
      restY = bBottom - BH0 * 0.86;

      const rnd = seeded(616);
      bubbles = [];
      for (let i = 0; i < 12; i++) {
        bubbles.push({
          x: rnd() * w,
          y: rnd() * h,
          r: clamp(Math.min(w, h) * (0.012 + rnd() * 0.028), 4, 22),
          ph: rnd() * TAU,
          sp: 8 + rnd() * 16,
        });
      }

      parts.clear();
      slices = [];
      floats = [];
      slicesTotal = 0;
      combo = 0;
      lastCutT = -99;
      entering = false;
      enterT = 0;
      travel = 0;
      pendingCut = false;
      dragging = false;
      hovering = false;
      toolX = restX;
      toolY = restY;
      toolAng = REST_ANG;
      targetAng = REST_ANG;
      emitT = -1;
      setBar(paletteIdx);
      ready = true;
      api.setProgress(null);
      api.setScore('Slices', 0, best ? `${best.toFixed(1)}s` : undefined);
    }

    function setBar(idx: number) {
      paletteIdx = ((idx % SOAPS.length) + SOAPS.length) % SOAPS.length;
      const p = SOAPS[paletteIdx];
      origTop = bBottom - BH0;
      origBot = bBottom;
      const c1 = origTop + BH0 * 0.3;
      const c2 = origTop + BH0 * 0.72;
      const midA = c1 + (c2 - c1) * 0.26;
      const midB = c1 + (c2 - c1) * 0.62;
      layerDefs = [
        { y0: origTop, y1: c1, color: p.a },
        { y0: c1, y1: midA, color: p.core },
        { y0: midA, y1: midB, color: shade(p.core, 0.36) },
        { y0: midB, y1: c2, color: p.core },
        { y0: c2, y1: origBot, color: p.b },
      ];
      barTopY = origTop;
      slicesThisBar = 0;
      barStartedAt = 0;
      barCleared = false;
      clearT = 0;
      combo = 0;
      travel = 0;
      pendingCut = false;
    }

    function barXCur() {
      return barX + (entering ? (1 - easeOutCubic(clamp(enterT, 0, 1))) * BW * 1.35 : 0);
    }

    /* ------------------------------ slicing ------------------------------- */
    function spawnSlice(top: number, bot: number, dir: number) {
      const th = bot - top;
      const bands: Band[] = [];
      for (const L of layerDefs) {
        const o0 = Math.max(top, L.y0);
        const o1 = Math.min(bot, L.y1);
        if (o1 - o0 < 0.8) continue;
        const a = 0.5 - (o1 - top) / th;
        const b = 0.5 - (o0 - top) / th;
        if (b - a < 0.015) continue;
        bands.push({ a, b, color: L.color });
      }
      if (!bands.length) bands.push({ a: -0.5, b: 0.5, color: SOAPS[paletteIdx].a });
      slices.push({
        x: barX + BW / 2,
        y: (top + bot) / 2,
        w: BW * 0.96,
        h: th,
        t: 0,
        life: 2.0,
        vx: dir * rand(80, 150),
        vy: -rand(170, 250),
        rot: rand(-0.16, 0.16),
        vr: dir * rand(1.6, 2.7),
        curl: 0.28,
        curlT: rand(3.9, 5.3),
        grounded: false,
        bands,
      });
      if (slices.length > 12) slices.shift();
    }

    function clearBar() {
      barCleared = true;
      clearT = 0;
      barCuts = slicesThisBar;
      const elapsed = Math.max(0, time - barStartedAt);
      const p = SOAPS[paletteIdx];
      audio.play('success');
      audio.play('chime', { gain: 0.16 });
      parts.burst(barX + BW / 2, bBottom - 8, {
        count: api.reducedMotion ? 12 : 30,
        colors: [p.a, p.core, '#ffffff', '#ffe27a'],
        speed: 360,
        spread: Math.PI * 1.5,
        angle: -Math.PI / 2,
        gravity: 720,
        life: 0.9,
        size: 5,
        shape: 'circle',
      });
      bestMark = false;
      if (!best || elapsed < best) {
        best = Math.round(elapsed * 10) / 10;
        storage.set('soap-slicing:best', best);
        bestMark = true;
      }
      api.setScore('Slices', slicesTotal, `${best.toFixed(1)}s`);
      api.hint(
        bestMark
          ? `Bar cleared in ${elapsed.toFixed(1)}s — new best! Next bar incoming…`
          : `Bar cleared in ${elapsed.toFixed(1)}s — next bar incoming…`,
      );
    }

    function performCut(cutY: number, dir: number) {
      const minSlice = Math.max(8, BH0 * 0.055);
      const minRemain = Math.max(10, BH0 * 0.1);
      const top = barTopY;
      let bot = clamp(cutY, Math.min(top + minSlice, bBottom), bBottom);
      if (bBottom - bot < minRemain) bot = bBottom;
      if (bot - top < 3) return;
      if (!barStartedAt) barStartedAt = time;

      spawnSlice(top, bot, dir);

      const p = SOAPS[paletteIdx];
      const cols = [p.a, p.b, p.core, '#ffffff'];
      const crumbCount = api.reducedMotion ? 6 : 16;
      for (let i = 0; i < crumbCount; i++) {
        parts.spawn({
          x: barX + rand(0.02, 0.98) * BW,
          y: bot + rand(-3, 3),
          vx: rand(-150, 150) + dir * 70,
          vy: rand(-240, -40),
          max: rand(0.45, 0.8),
          size: rand(2.4, 5.2),
          color: pick(cols),
          gravity: 950,
          drag: 0.98,
        });
      }

      barTopY = bot;
      slicesTotal++;
      slicesThisBar++;
      combo = time - lastCutT < 1.7 ? combo + 1 : 1;
      lastCutT = time;
      if (combo >= 2) {
        floats.push({
          text: `Combo ×${combo}`,
          x: clamp(barX + BW / 2 + rand(-BW * 0.14, BW * 0.14), BW * 0.3, W - BW * 0.3),
          y: Math.max(44, bot - 22),
          t: 0,
          life: 0.95,
        });
      }

      audio.play('slice', { pitch: rand(0.9, 1.1) });
      audio.play('crack', { pitch: 1.25, gain: 0.13 });
      if (combo >= 3) audio.play('pop', { pitch: 1.05 + combo * 0.05, gain: 0.11 });

      api.setScore('Slices', slicesTotal, best ? `${best.toFixed(1)}s` : undefined);

      if (barTopY >= bBottom - 0.5) clearBar();
    }

    pointer.onDown = (p) => {
      if (!ready) return;
      dragging = true;
      hovering = false;
      toolX = p.x;
      toolY = p.y;
      travel = 0;
      pendingCut = false;
      audio.noise({ freq: 5200, q: 2.5, gain: 0.04, dur: 0.08, type: 'highpass' });
    };
    pointer.onMove = (p) => {
      if (!ready || !p.down) return;
      dragging = true;
      const dx = p.x - p.px;
      const dy = p.y - p.py;
      const dl = Math.hypot(dx, dy);
      toolX = p.x;
      toolY = p.y;
      if (dl < 0.4) return;
      targetAng = Math.atan2(dy, dx);
      dragDir = dx >= 0 ? 1 : -1;

      if (barCleared || entering) return;
      const x0 = barXCur();
      const yT = barTopY;
      const inX = p.x >= x0 - BW * 0.05 && p.x <= x0 + BW * 1.05;
      const inY = p.y >= yT - BH0 * 0.14 && p.y <= bBottom + BH0 * 0.08;
      if (!inX || !inY) {
        travel = 0;
        pendingCut = false;
        return;
      }
      travel += dl;
      const minSlice = Math.max(8, BH0 * 0.055);
      pendingCutY = clamp(p.y, Math.min(yT + minSlice, bBottom), bBottom);
      pendingCut = true;

      if (time - emitT > 0.045) {
        emitT = time;
        const p0 = SOAPS[paletteIdx];
        const tipX = clamp(p.x, x0, x0 + BW);
        parts.spawn({
          x: tipX,
          y: pendingCutY,
          vx: rand(-70, 70) - dragDir * 40,
          vy: rand(-100, -20),
          max: rand(0.3, 0.5),
          size: rand(2, 3.8),
          color: pick([p0.a, p0.core, '#ffffff']),
          gravity: 700,
          drag: 0.98,
        });
        audio.noise({ freq: 3200 + rand(0, 800), q: 4, gain: 0.035, dur: 0.05, type: 'bandpass' });
      }

      if (travel >= BW * 0.6) {
        performCut(pendingCutY, dragDir);
        travel = 0;
        pendingCut = false;
      }
    };
    pointer.onUp = () => {
      dragging = false;
      travel = 0;
      pendingCut = false;
    };
    pointer.onHover = (x, y) => {
      if (!ready || dragging) return;
      hovering = true;
      toolX = clamp(x, 16, W - 16);
      toolY = clamp(y, 16, H - 16);
    };

    /* ------------------------------- drawing ------------------------------ */
    function drawBackdrop(t: number, dark: boolean) {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      if (dark) {
        bg.addColorStop(0, '#1c1226');
        bg.addColorStop(0.55, '#271a38');
        bg.addColorStop(1, '#191024');
      } else {
        bg.addColorStop(0, '#fff3f6');
        bg.addColorStop(0.55, '#ffe4ee');
        bg.addColorStop(1, '#f0e6ff');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const cx0 = W * 0.5;
      const cy0 = bBottom - BH0 * 0.45;
      const glow = ctx.createRadialGradient(cx0, cy0, 10, cx0, cy0, Math.max(W, H) * 0.6);
      glow.addColorStop(0, dark ? 'rgba(244, 114, 182, 0.22)' : 'rgba(255, 255, 255, 0.8)');
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // table surface
      const tableY = bBottom + boardH * 0.5;
      const tb = ctx.createLinearGradient(0, tableY, 0, H);
      if (dark) {
        tb.addColorStop(0, 'rgba(255, 220, 240, 0.07)');
        tb.addColorStop(1, 'rgba(255, 220, 240, 0)');
      } else {
        tb.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
        tb.addColorStop(1, 'rgba(255, 255, 255, 0)');
      }
      ctx.fillStyle = tb;
      ctx.fillRect(0, tableY, W, H - tableY);

      // floating soap bubbles
      for (const b of bubbles) {
        const yy = (((b.y - t * b.sp) % H) + H) % H;
        const xx = b.x + Math.sin(t * 0.9 + b.ph) * b.r * 0.7;
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = dark ? 'rgba(255, 205, 235, 0.08)' : 'rgba(255, 255, 255, 0.55)';
        ctx.strokeStyle = dark ? 'rgba(255, 205, 235, 0.32)' : 'rgba(255, 255, 255, 0.95)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(xx, yy, b.r, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.4)' : 'rgba(255, 255, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(xx - b.r * 0.34, yy - b.r * 0.36, b.r * 0.2, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawBoard(dark: boolean) {
      const x0 = barX - BW * 0.09;
      const w0 = BW * 1.18;
      const y0 = bBottom - 1;
      const R = Math.min(boardH * 0.42, w0 * 0.1);

      // shadow under the board
      ctx.fillStyle = 'rgba(40, 18, 44, 0.2)';
      ctx.beginPath();
      ctx.ellipse(barX + BW / 2, y0 + boardH * 1.05 + 5, w0 * 0.52, boardH * 0.34, 0, 0, TAU);
      ctx.fill();

      const wg = ctx.createLinearGradient(0, y0, 0, y0 + boardH);
      if (dark) {
        wg.addColorStop(0, '#9a714c');
        wg.addColorStop(0.4, '#77522f');
        wg.addColorStop(1, '#513620');
      } else {
        wg.addColorStop(0, '#edbf88');
        wg.addColorStop(0.4, '#d09a5e');
        wg.addColorStop(1, '#a9743e');
      }
      ctx.fillStyle = wg;
      ctx.beginPath();
      rr(ctx, x0, y0, w0, boardH, R);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70, 38, 16, 0.4)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      rr(ctx, x0, y0, w0, boardH, R);
      ctx.stroke();
      // top lip highlight
      ctx.fillStyle = 'rgba(255, 240, 210, 0.55)';
      ctx.beginPath();
      rr(ctx, x0 + boardH * 0.3, y0 + 2, w0 - boardH * 0.6, Math.max(2, boardH * 0.16), boardH * 0.08);
      ctx.fill();
      // wood grain
      ctx.strokeStyle = 'rgba(90, 50, 20, 0.2)';
      ctx.lineWidth = 1.3;
      ctx.lineCap = 'round';
      const rnd = seeded(88);
      for (let i = 0; i < 4; i++) {
        const gy0 = y0 + boardH * (0.3 + i * 0.16);
        const gx0 = x0 + w0 * (0.08 + rnd() * 0.25);
        const gl = w0 * (0.3 + rnd() * 0.4);
        ctx.beginPath();
        ctx.moveTo(gx0, gy0);
        ctx.quadraticCurveTo(gx0 + gl * 0.5, gy0 + (rnd() - 0.5) * boardH * 0.24, gx0 + gl, gy0);
        ctx.stroke();
      }
      // handle hole
      ctx.fillStyle = dark ? 'rgba(20, 10, 14, 0.55)' : 'rgba(90, 50, 20, 0.42)';
      ctx.beginPath();
      ctx.ellipse(x0 + w0 - boardH * 1.0, y0 + boardH * 0.52, boardH * 0.3, boardH * 0.22, 0, 0, TAU);
      ctx.fill();
    }

    function drawBar(t: number, dark: boolean) {
      const hgt = bBottom - barTopY;
      if (hgt <= 1) return;
      const x0 = barXCur();
      const w0 = BW;
      const radB = Math.min(w0 * 0.13, hgt * 0.34);
      const radT = Math.min(radB * 0.36, hgt * 0.24);

      // contact shadow on the board
      ctx.fillStyle = 'rgba(40, 18, 44, 0.26)';
      ctx.beginPath();
      ctx.ellipse(barX + BW / 2, bBottom + boardH * 0.08, BW * 0.5, Math.max(3, boardH * 0.28), 0, 0, TAU);
      ctx.fill();

      // bar silhouette: big rounded bottom corners, fresh-cut top corners
      const path = () => {
        ctx.beginPath();
        ctx.moveTo(x0, barTopY + radT);
        ctx.quadraticCurveTo(x0, barTopY, x0 + radT, barTopY);
        ctx.lineTo(x0 + w0 - radT, barTopY);
        ctx.quadraticCurveTo(x0 + w0, barTopY, x0 + w0, barTopY + radT);
        ctx.lineTo(x0 + w0, bBottom - radB);
        ctx.quadraticCurveTo(x0 + w0, bBottom, x0 + w0 - radB, bBottom);
        ctx.lineTo(x0 + radB, bBottom);
        ctx.quadraticCurveTo(x0, bBottom, x0, bBottom - radB);
        ctx.closePath();
      };

      ctx.save();
      path();
      ctx.clip();

      // layered colours (positions stay fixed to the original bar)
      for (const L of layerDefs) {
        if (L.y1 <= barTopY || L.y0 >= bBottom) continue;
        const y0 = Math.max(L.y0, barTopY);
        const y1 = Math.min(L.y1, bBottom);
        if (y1 <= y0) continue;
        const lg = ctx.createLinearGradient(x0, 0, x0 + w0, 0);
        lg.addColorStop(0, shade(L.color, 0.3));
        lg.addColorStop(0.18, shade(L.color, 0.12));
        lg.addColorStop(0.55, L.color);
        lg.addColorStop(1, shade(L.color, -0.22));
        ctx.fillStyle = lg;
        ctx.fillRect(x0, y0, w0, y1 - y0 + 0.6);
      }

      // core swirls + bubbles
      const core = layerDefs[1];
      if (core) {
        const cy0 = Math.max(core.y0, barTopY);
        const cy1 = Math.min(layerDefs[3] ? layerDefs[3].y1 : core.y1, bBottom);
        if (cy1 > cy0 + 4) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, cy0, w0, cy1 - cy0);
          ctx.clip();
          ctx.strokeStyle = shade(SOAPS[paletteIdx].core, 0.55);
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = Math.max(2, w0 * 0.02);
          ctx.lineCap = 'round';
          for (let i = 0; i < 3; i++) {
            const yb = cy0 + ((cy1 - cy0) * (0.25 + i * 0.26));
            ctx.beginPath();
            ctx.moveTo(x0 - 4, yb);
            const amp = (cy1 - cy0) * 0.16;
            for (let k = 1; k <= 6; k++) {
              const u = k / 6;
              ctx.quadraticCurveTo(x0 + w0 * (u - 0.5 / 6), yb + (k % 2 ? -amp : amp), x0 + w0 * u, yb);
            }
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
          ctx.restore();
        }
      }

      // soft shading: top light, bottom depth
      const topLight = ctx.createLinearGradient(0, barTopY, 0, barTopY + Math.min(hgt * 0.3, 22));
      topLight.addColorStop(0, 'rgba(255,255,255,0.32)');
      topLight.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = topLight;
      ctx.fillRect(x0, barTopY, w0, Math.min(hgt * 0.3, 22));
      const botShade = ctx.createLinearGradient(0, bBottom - Math.min(hgt * 0.34, 30), 0, bBottom);
      botShade.addColorStop(0, 'rgba(30, 8, 36, 0)');
      botShade.addColorStop(1, 'rgba(30, 8, 36, 0.26)');
      ctx.fillStyle = botShade;
      ctx.fillRect(x0, bBottom - Math.min(hgt * 0.34, 30), w0, Math.min(hgt * 0.34, 30));

      // glossy vertical highlight
      const hlW = w0 * 0.06;
      const hlG = ctx.createLinearGradient(x0 + w0 * 0.09, 0, x0 + w0 * 0.09 + hlW, 0);
      hlG.addColorStop(0, 'rgba(255,255,255,0)');
      hlG.addColorStop(0.5, 'rgba(255,255,255,0.5)');
      hlG.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hlG;
      ctx.beginPath();
      rr(ctx, x0 + w0 * 0.09, barTopY + 6, hlW, Math.max(0, hgt - 14), hlW * 0.5);
      ctx.fill();
      // soft inner shadow just under the cut
      const cutSh = ctx.createLinearGradient(0, barTopY, 0, barTopY + Math.min(hgt * 0.16, 16));
      cutSh.addColorStop(0, 'rgba(20, 6, 28, 0.22)');
      cutSh.addColorStop(1, 'rgba(20, 6, 28, 0)');
      ctx.fillStyle = cutSh;
      ctx.fillRect(x0, barTopY, w0, Math.min(hgt * 0.16, 16));
      ctx.restore();

      // outline + fresh cut edge
      path();
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.5)' : 'rgba(70, 30, 60, 0.35)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x0 + radT + 3, barTopY + 1.2);
      ctx.lineTo(x0 + w0 - radT - 3, barTopY + 1.2);
      ctx.stroke();
    }

    function drawSlice(s: Ribbon) {
      const L = s.w;
      const th = s.h;
      const R = Math.max(L / Math.max(0.05, s.curl), th * 1.12);
      const theta = L / R;
      const N = 18;
      const fade = clamp((s.life - s.t) / 0.5, 0, 1);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.globalAlpha = fade;

      const PX = new Float32Array(N + 1);
      const PY = new Float32Array(N + 1);
      const NX = new Float32Array(N + 1);
      const NY = new Float32Array(N + 1);
      for (let i = 0; i <= N; i++) {
        const phi = (i / N) * theta;
        const sp = Math.sin(phi);
        const cp = Math.cos(phi);
        PX[i] = -L / 2 + R * sp;
        PY[i] = -R + R * cp;
        NX[i] = sp;
        NY[i] = cp;
      }

      for (const bd of s.bands) {
        ctx.beginPath();
        for (let i = 0; i <= N; i++) {
          const x = PX[i] - NX[i] * bd.b * th;
          const y = PY[i] - NY[i] * bd.b * th;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = N; i >= 0; i--) {
          const x = PX[i] - NX[i] * bd.a * th;
          const y = PY[i] - NY[i] * bd.a * th;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = bd.color;
        ctx.fill();
      }

      if (th > 6) {
        // glossy highlight streak along the upper face
        ctx.strokeStyle = 'rgba(255,255,255,0.42)';
        ctx.lineWidth = Math.max(1.2, th * 0.09);
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i <= N; i++) {
          const d = 0.34;
          const x = PX[i] - NX[i] * d * th;
          const y = PY[i] - NY[i] * d * th;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        // ribbon outline
        ctx.strokeStyle = 'rgba(30, 12, 40, 0.28)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i <= N; i++) {
          const x = PX[i] - NX[i] * 0.5 * th;
          const y = PY[i] - NY[i] * 0.5 * th;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let i = N; i >= 0; i--) {
          const x = PX[i] + NX[i] * 0.5 * th;
          const y = PY[i] + NY[i] * 0.5 * th;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawCutPreview() {
      if (!pendingCut || !dragging) return;
      const x0 = barXCur();
      const y = pendingCutY;
      const left = dragDir >= 0 ? x0 : clamp(toolX, x0, x0 + BW);
      const right = dragDir >= 0 ? clamp(toolX, x0, x0 + BW) : x0 + BW;
      if (right - left < 2) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, barTopY, BW, bBottom - barTopY);
      ctx.clip();
      ctx.strokeStyle = 'rgba(30, 8, 36, 0.55)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(left, y - 1.8);
      ctx.lineTo(right, y - 1.8);
      ctx.stroke();
      ctx.restore();
    }

    function drawKnife(t: number) {
      const L = clamp(BW * 1.15, 150, 430);
      const hl = L * 0.36;
      const bh = clamp(L * 0.085, 12, 34);
      const bladeLen = L - hl;
      const tipX = L / 2;
      const bx0 = -L / 2 + hl + bh * 0.22;
      const resting = !dragging && !hovering;
      const bob = resting ? Math.sin(t * 2) * 3 : 0;

      ctx.save();
      ctx.translate(toolX, toolY + bob);
      ctx.rotate(toolAng);

      const bladePath = () => {
        ctx.beginPath();
        ctx.moveTo(bx0, -bh * 0.5);
        ctx.lineTo(tipX - bladeLen * 0.26, -bh * 0.5);
        ctx.quadraticCurveTo(tipX - bladeLen * 0.06, -bh * 0.4, tipX, bh * 0.14);
        ctx.quadraticCurveTo(tipX - bladeLen * 0.2, bh * 0.42, tipX - bladeLen * 0.42, bh * 0.5);
        ctx.lineTo(bx0, bh * 0.5);
        ctx.closePath();
      };

      // drop shadow
      ctx.save();
      ctx.translate(5, 9);
      ctx.fillStyle = 'rgba(30, 15, 35, 0.16)';
      bladePath();
      ctx.fill();
      ctx.beginPath();
      rr(ctx, -L / 2, -bh * 0.36, hl, bh * 0.76, bh * 0.3);
      ctx.fill();
      ctx.restore();

      // handle
      const hg = ctx.createLinearGradient(0, -bh * 0.36, 0, bh * 0.42);
      hg.addColorStop(0, '#6b4c3a');
      hg.addColorStop(0.45, '#402d24');
      hg.addColorStop(1, '#1e1512');
      ctx.fillStyle = hg;
      ctx.beginPath();
      rr(ctx, -L / 2, -bh * 0.36, hl, bh * 0.76, bh * 0.3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      rr(ctx, -L / 2, -bh * 0.36, hl, bh * 0.76, bh * 0.3);
      ctx.stroke();
      // handle shine
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      rr(ctx, -L / 2 + bh * 0.3, -bh * 0.24, hl * 0.7, Math.max(1.6, bh * 0.1), bh * 0.05);
      ctx.fill();
      // rivets
      for (let i = 0; i < 3; i++) {
        const rx = -L / 2 + hl * (0.2 + i * 0.26);
        const rg = ctx.createRadialGradient(rx - 1, -1, 0.4, rx, 0, bh * 0.13);
        rg.addColorStop(0, '#ffffff');
        rg.addColorStop(0.6, '#b5bfcb');
        rg.addColorStop(1, '#5c6674');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(rx, 0, bh * 0.11, 0, TAU);
        ctx.fill();
      }
      // bolster
      const bg2 = ctx.createLinearGradient(0, -bh * 0.44, 0, bh * 0.48);
      bg2.addColorStop(0, '#f4f7fb');
      bg2.addColorStop(0.5, '#b9c3d0');
      bg2.addColorStop(1, '#6d7889');
      ctx.fillStyle = bg2;
      ctx.beginPath();
      rr(ctx, -L / 2 + hl - 1, -bh * 0.42, bh * 0.36, bh * 0.84, bh * 0.12);
      ctx.fill();

      // blade
      const bg = ctx.createLinearGradient(0, -bh * 0.5, 0, bh * 0.5);
      bg.addColorStop(0, '#fbfdff');
      bg.addColorStop(0.35, '#dde6f0');
      bg.addColorStop(0.72, '#a5b2c2');
      bg.addColorStop(1, '#eef3f8');
      ctx.fillStyle = bg;
      bladePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(44, 56, 74, 0.6)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // sharp edge highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = Math.max(1.4, bh * 0.07);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tipX - 2, bh * 0.16);
      ctx.quadraticCurveTo(tipX - bladeLen * 0.2, bh * 0.4, tipX - bladeLen * 0.42, bh * 0.43);
      ctx.lineTo(bx0 + 4, bh * 0.43);
      ctx.stroke();
      // spine reflection
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = Math.max(1.2, bh * 0.06);
      ctx.beginPath();
      ctx.moveTo(bx0 + 6, -bh * 0.36);
      ctx.lineTo(tipX - bladeLen * 0.3, -bh * 0.36);
      ctx.stroke();
      ctx.restore();
    }

    function drawOverlays() {
      // combo floats
      const fSize = clamp(BW * 0.08, 15, 32);
      for (const f of floats) {
        const k = clamp(f.t / f.life, 0, 1);
        const pop = 1 + 0.25 * Math.sin(Math.min(1, f.t / 0.18) * Math.PI);
        ctx.save();
        ctx.globalAlpha = 1 - k * k;
        ctx.translate(f.x, f.y - easeOutCubic(k) * 54);
        ctx.scale(pop, pop);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${fSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.lineWidth = fSize * 0.2;
        ctx.strokeStyle = 'rgba(50, 12, 50, 0.75)';
        ctx.lineJoin = 'round';
        ctx.strokeText(f.text, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(f.text, 0, 0);
        ctx.restore();
      }

      // bar cleared banner
      if (barCleared) {
        const k = easeOutBack(clamp(clearT / 0.38, 0, 1));
        const fs = clamp(Math.min(W, H) * 0.066, 19, 36);
        const title = 'BAR CLEARED!';
        const sub = `${barCuts} ${barCuts === 1 ? 'slice' : 'slices'}  ·  Best ${best.toFixed(1)}s`;
        const bh = fs * 1.75;
        const cy = bh * 0.7;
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
        ctx.fillStyle = 'rgba(46, 16, 46, 0.78)';
        ctx.beginPath();
        rr(ctx, -bwid / 2, -bh / 2, bwid, bh, bh * 0.3);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 180, 220, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        rr(ctx, -bwid / 2, -bh / 2, bwid, bh, bh * 0.3);
        ctx.stroke();
        ctx.font = `800 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(title, 0, -bh * 0.16);
        ctx.font = `600 ${fs * 0.44}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.fillStyle = '#ffc2e2';
        ctx.fillText(sub, 0, bh * 0.25);
        ctx.restore();
      }
    }

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== W || h !== H) layout(w, h);
      if (!ready) return;

      // knife pose
      if (!dragging) {
        targetAng = hovering ? 0 : REST_ANG;
        if (!hovering) {
          const k = Math.min(1, dt * 8);
          toolX += (restX - toolX) * k;
          toolY += (restY - toolY) * k;
        }
      }
      toolAng += angleDiff(toolAng, targetAng) * Math.min(1, dt * 18);

      // bar lifecycle
      if (barCleared) {
        clearT += dt;
        if (clearT > 1.35 && !entering) {
          entering = true;
          enterT = 0;
          setBar(paletteIdx + 1);
          // keep the cleared banner state off while sliding in
          barCleared = false;
        }
      } else if (entering) {
        enterT += dt / 0.5;
        if (enterT >= 1) {
          enterT = 1;
          entering = false;
          api.hint('Slice the next bar — quick cuts build a combo!');
        }
      }

      // slices physics
      const groundY = bBottom + boardH * 0.32;
      for (let i = slices.length - 1; i >= 0; i--) {
        const s = slices[i];
        s.t += dt;
        s.curl += (s.curlT - s.curl) * Math.min(1, dt * 8);
        if (!s.grounded) {
          s.vy += 1500 * dt;
          s.y += s.vy * dt;
          if (s.y >= groundY && s.vy > 0) {
            s.y = groundY;
            if (Math.abs(s.vy) > 150) {
              s.vy = -s.vy * 0.3;
              s.vx *= 0.6;
              s.vr *= 0.55;
            } else {
              s.vy = 0;
              s.grounded = true;
            }
          }
        }
        s.x += s.vx * dt;
        s.rot += s.vr * dt;
        if (s.grounded) {
          const f = Math.pow(0.004, dt);
          s.vx *= f;
          s.vr *= f;
        }
        if (s.t >= s.life) slices.splice(i, 1);
      }

      parts.update(dt);
      for (let i = floats.length - 1; i >= 0; i--) {
        floats[i].t += dt;
        if (floats[i].t >= floats[i].life) floats.splice(i, 1);
      }

      const pal = api.palette();
      drawBackdrop(t, pal.dark);
      drawBoard(pal.dark);
      drawBar(t, pal.dark);
      for (const s of slices) drawSlice(s);
      drawCutPreview();
      parts.draw(ctx);
      drawKnife(t);
      drawOverlays();
    });

    api.hint('Drag the knife all the way across the soap bar to slice it — sound on!');
  },
};

export default game;

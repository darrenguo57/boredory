import type { GameApi, GameModule } from './types';
import { clamp, easeOutBack, easeOutCubic, roundRectPath, seeded, TAU } from '../lib/math';
import { Particles } from '../lib/particles';

const STRAW_DARK = ['#8a5e1f', '#7a5119', '#9a6c26', '#6b4514'];
const STRAW_MID = ['#f0c257', '#e6b143', '#dba436', '#f6cf6d', '#c99234', '#e9bd5a', '#b8822c'];
const STRAW_HI = ['#ffe9a8', '#fff3c9', '#ffdf85', '#f9d976'];
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const ZOOM = 1.6;

/* ----------------------------- procedural hay ----------------------------- */

function drawLog(c: CanvasRenderingContext2D, x: number, y: number, len: number, thick: number, ang: number, rnd: () => number) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  // soft shadow under the log
  c.fillStyle = 'rgba(40,22,4,0.32)';
  c.beginPath();
  c.ellipse(3, thick * 0.5, len * 0.55, thick * 0.85, 0, 0, TAU);
  c.fill();
  // body
  const g = c.createLinearGradient(0, -thick / 2, 0, thick / 2);
  g.addColorStop(0, '#8a6238');
  g.addColorStop(0.28, '#6f4d2a');
  g.addColorStop(0.75, '#4a3018');
  g.addColorStop(1, '#33200f');
  c.fillStyle = g;
  roundRectPath(c, -len / 2, -thick / 2, len, thick, thick * 0.44);
  c.fill();
  // bark streaks
  c.strokeStyle = 'rgba(28,16,5,0.38)';
  c.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const yy = -thick * 0.28 + (i + rnd() * 0.6) * thick * 0.26;
    const x0 = -len * 0.42 + rnd() * len * 0.2;
    c.lineWidth = Math.max(1, thick * 0.085);
    c.beginPath();
    c.moveTo(x0, yy);
    c.quadraticCurveTo(0, yy + (rnd() - 0.5) * thick * 0.2, x0 + len * (0.4 + rnd() * 0.32), yy);
    c.stroke();
  }
  // warm rim light along the top
  c.strokeStyle = 'rgba(255,225,170,0.34)';
  c.lineWidth = Math.max(1, thick * 0.08);
  c.beginPath();
  c.moveTo(-len * 0.38, -thick * 0.3);
  c.lineTo(len * 0.36, -thick * 0.3);
  c.stroke();
  // cut end with growth rings
  c.translate(len / 2 - thick * 0.1, 0);
  c.fillStyle = '#c79a5a';
  c.beginPath();
  c.ellipse(0, 0, thick * 0.26, thick * 0.46, 0, 0, TAU);
  c.fill();
  c.strokeStyle = 'rgba(90,58,26,0.7)';
  c.lineWidth = Math.max(1, thick * 0.06);
  c.beginPath();
  c.ellipse(0, 0, thick * 0.14, thick * 0.27, 0, 0, TAU);
  c.stroke();
  c.restore();
}

function buildHay(seed: number, w: number, h: number): HTMLCanvasElement {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * dpr));
  cv.height = Math.max(1, Math.round(h * dpr));
  const c = cv.getContext('2d');
  if (!c) return cv;
  c.scale(dpr, dpr);
  const rnd = seeded(seed);
  const mn = Math.min(w, h);
  const mx = Math.max(w, h);

  // warm golden base
  const bg = c.createRadialGradient(w * 0.5, h * 0.46, mn * 0.08, w * 0.5, h * 0.5, mx * 0.74);
  bg.addColorStop(0, '#e7b64e');
  bg.addColorStop(0.55, '#c48d30');
  bg.addColorStop(1, '#7a501b');
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);

  // dark depth pockets
  for (let i = 0; i < 28; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = mn * (0.06 + rnd() * 0.14);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(58,34,8,0.4)');
    g.addColorStop(1, 'rgba(58,34,8,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }

  // dark wooden logs tucked into the pile
  const logs = Math.round(clamp((w * h) / 70000, 3, 7));
  for (let i = 0; i < logs; i++) {
    const x = w * (0.1 + rnd() * 0.8);
    const y = h * (0.12 + rnd() * 0.76);
    const len = mn * (0.34 + rnd() * 0.34);
    const thick = mn * (0.055 + rnd() * 0.035);
    const ang = (rnd() - 0.5) * 1.5;
    drawLog(c, x, y, len, thick, ang, rnd);
  }

  // straw strokes in layers: shadow, mid, highlight, fine glints
  const strokes = (count: number, wMin: number, wMax: number, lMin: number, lMax: number, colors: string[], alpha: number) => {
    c.globalAlpha = alpha;
    c.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const x = rnd() * (w + 60) - 30;
      const y = rnd() * (h + 60) - 30;
      const roll = rnd();
      const ang = roll < 0.72 ? -0.5 + rnd() * 1.0 : roll < 0.9 ? -1.2 + rnd() * 2.4 : (rnd() - 0.5) * 0.4;
      const len = lMin + rnd() * (lMax - lMin);
      const bend = (rnd() - 0.5) * len * 0.45;
      const dx = Math.cos(ang) * len * 0.5;
      const dy = Math.sin(ang) * len * 0.5;
      c.strokeStyle = colors[(rnd() * colors.length) | 0];
      c.lineWidth = wMin + rnd() * (wMax - wMin);
      c.beginPath();
      c.moveTo(x - dx, y - dy);
      c.quadraticCurveTo(x - Math.sin(ang) * bend, y + Math.cos(ang) * bend, x + dx, y + dy);
      c.stroke();
    }
    c.globalAlpha = 1;
  };
  const N = Math.round(clamp((w * h) / 150, 1100, 3200));
  strokes(Math.round(N * 0.4), 2.2, 4.6, mn * 0.08, mn * 0.2, STRAW_DARK, 0.72);
  strokes(N, 1.3, 3.2, mn * 0.07, mn * 0.2, STRAW_MID, 0.95);
  strokes(Math.round(N * 0.62), 1.0, 2.2, mn * 0.06, mn * 0.17, STRAW_HI, 0.8);
  strokes(Math.round(N * 0.22), 0.7, 1.3, mn * 0.05, mn * 0.12, ['#fff6d8', '#ffeeb0'], 0.7);

  // a second pass of soft pockets so the pile still reads as deep
  for (let i = 0; i < 14; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = mn * (0.05 + rnd() * 0.11);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(52,30,6,0.3)');
    g.addColorStop(1, 'rgba(52,30,6,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }

  // vignette
  const vg = c.createRadialGradient(w * 0.5, h * 0.5, mn * 0.32, w * 0.5, h * 0.5, mx * 0.72);
  vg.addColorStop(0, 'rgba(30,16,2,0)');
  vg.addColorStop(1, 'rgba(30,16,2,0.5)');
  c.fillStyle = vg;
  c.fillRect(0, 0, w, h);
  return cv;
}

/* --------------------------------- needle --------------------------------- */

function drawNeedle(c: CanvasRenderingContext2D, x: number, y: number, len: number, ang: number, hot: number, t: number) {
  const h = len / 2;
  c.save();
  c.translate(x, y);
  if (hot > 0) {
    const pr = len * 0.85 + 10 + Math.sin(t * 6) * 2.5;
    c.save();
    c.globalAlpha = 0.85 * hot;
    c.strokeStyle = '#ffd60a';
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(0, 0, pr, 0, TAU);
    c.stroke();
    c.globalAlpha = 0.35 * hot;
    c.lineWidth = 6;
    c.beginPath();
    c.arc(0, 0, pr, 0, TAU);
    c.stroke();
    c.restore();
  }
  c.rotate(ang);
  // soft shadow
  c.strokeStyle = 'rgba(28,16,4,0.45)';
  c.lineWidth = Math.max(2.8, len * 0.17);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-h + 1.6, 2);
  c.lineTo(h * 0.86 + 1.6, 2);
  c.stroke();
  // steel shaft
  c.strokeStyle = '#7c828c';
  c.lineWidth = Math.max(2, len * 0.115);
  c.beginPath();
  c.moveTo(-h, 0);
  c.lineTo(h * 0.9, 0);
  c.stroke();
  c.strokeStyle = '#eef2f7';
  c.lineWidth = Math.max(1.1, len * 0.07);
  c.beginPath();
  c.moveTo(-h + 0.6, 0);
  c.lineTo(h * 0.88, 0);
  c.stroke();
  // specular line
  c.strokeStyle = 'rgba(255,255,255,0.95)';
  c.lineWidth = Math.max(0.6, len * 0.03);
  c.beginPath();
  c.moveTo(-h + 1, -len * 0.03);
  c.lineTo(h * 0.62, -len * 0.03);
  c.stroke();
  // sharp tip
  c.fillStyle = '#f4f7fb';
  c.beginPath();
  c.moveTo(h + len * 0.06, 0);
  c.lineTo(h * 0.74, -len * 0.06);
  c.lineTo(h * 0.74, len * 0.06);
  c.closePath();
  c.fill();
  // red bead at the tail
  c.fillStyle = '#ff3b30';
  c.beginPath();
  c.arc(-h, 0, Math.max(1.9, len * 0.105), 0, TAU);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.75)';
  c.beginPath();
  c.arc(-h - len * 0.03, -len * 0.035, Math.max(0.6, len * 0.035), 0, TAU);
  c.fill();
  c.restore();
}

/* -------------------------------- game ---------------------------------- */

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const parts = new Particles(240);

    let w = 0;
    let h = 0;
    let hay: HTMLCanvasElement | null = null;
    let roundIdx = 0;
    let nx = 0;
    let ny = 0;
    let nAng = 0;
    let nLen = 24;
    let state: 'play' | 'found' = 'play';
    let elapsed = 0;
    let foundAt = 0;
    let foundT = 0;
    let flash = 0;
    let foundCount = 0;
    let best = storage.get<number>('haystack-needle:best', 0);
    let lx = 0;
    let ly = 0;
    let targetX = 0;
    let targetY = 0;
    let lensInit = false;
    let lastTenths = -1;
    let ripples: { x: number; y: number; t: number }[] = [];

    const twinkles: { rx: number; ry: number; ph: number }[] = [];
    {
      const r = seeded(4242);
      for (let i = 0; i < 9; i++) twinkles.push({ rx: 0.06 + r() * 0.88, ry: 0.08 + r() * 0.84, ph: r() * TAU });
    }

    /**
     * Deterministic hiding spot per round.
     * Round 0 sits dead centre (onboarding + QA click at 0.5, 0.5); later rounds scatter
     * away from the centre using a seeded generator keyed on the round number.
     */
    function hideFor(r: number): { rx: number; ry: number; ang: number } {
      const rnd = seeded(r * 104729 + 7);
      const a = rnd();
      const b = rnd();
      let rx = 0.14 + a * 0.72;
      const ry = 0.18 + b * 0.64;
      let ang = -1.25 + rnd() * 2.5;
      if (r === 0) {
        rx = 0.5;
        return { rx, ry: 0.5, ang: -0.62 };
      }
      if (Math.abs(rx - 0.5) < 0.16 && Math.abs(ry - 0.5) < 0.16) {
        rx = rx < 0.5 ? 0.17 : 0.83;
        ang = rx < 0.5 ? -0.8 : 0.7;
      }
      return { rx, ry, ang };
    }

    function needleLen(r: number) {
      return clamp(Math.min(w, h) * 0.05, 17, 26) * clamp(1 - r * 0.055, 0.66, 1);
    }

    function placeNeedle() {
      const hs = hideFor(roundIdx);
      nx = hs.rx * w;
      ny = hs.ry * h;
      nAng = hs.ang;
      nLen = needleLen(roundIdx);
    }

    function hitRadius() {
      return nLen * 0.5 + clamp(Math.min(w, h) * 0.05, 18, 26);
    }

    function refreshScore(force = false) {
      const secs = state === 'found' ? foundAt : elapsed;
      const tenths = Math.floor(secs * 10 + 0.0001);
      if (!force && tenths === lastTenths) return;
      lastTenths = tenths;
      api.setScore(`Round ${roundIdx + 1}`, `${secs.toFixed(1)}s`, best ? `${best.toFixed(1)}s` : undefined);
    }

    function nextRound() {
      roundIdx++;
      state = 'play';
      elapsed = 0;
      foundT = 0;
      flash = 0;
      ripples = [];
      hay = null; // rebuilt on the next frame with the new seed
      placeNeedle();
      refreshScore(true);
    }

    function celebrate() {
      state = 'found';
      foundAt = elapsed;
      foundT = 0;
      flash = 1;
      foundCount++;
      audio.play('success', { pitch: 1 + Math.min(roundIdx, 5) * 0.03 });
      audio.play('chime', { pitch: 1.15 });
      const cols = ['#ffd60a', '#fff3c9', '#ff9f0a', '#ff3b30', '#ffffff'];
      const n1 = api.reducedMotion ? 14 : 44;
      const n2 = api.reducedMotion ? 8 : 26;
      parts.burst(nx, ny, { count: n1, colors: cols, speed: 270, life: 1.0, size: 5, gravity: 220, drag: 0.965, shape: 'spark' });
      parts.burst(nx, ny, { count: n2, colors: cols, speed: 190, life: 0.9, size: 4.5, gravity: 160, drag: 0.97 });
      const rounded = Math.round(foundAt * 10) / 10;
      if (!best || rounded < best) {
        best = rounded;
        storage.set('haystack-needle:best', best);
      }
      refreshScore(true);
    }

    pointer.onHover = (x, y) => {
      targetX = x;
      targetY = y;
    };
    pointer.onMove = (p) => {
      targetX = p.x;
      targetY = p.y;
    };
    pointer.onDown = (p) => {
      targetX = p.x;
      targetY = p.y;
      if (state === 'found') {
        audio.play('click', { pitch: 1.1 });
        nextRound();
        return;
      }
      if (Math.hypot(p.x - nx, p.y - ny) <= hitRadius()) {
        celebrate();
        return;
      }
      // miss: hay rustle + ripple + dust puff
      ripples.push({ x: p.x, y: p.y, t: 0 });
      if (ripples.length > 8) ripples.shift();
      audio.play('thud', { pitch: 1.9, gain: 0.1 });
      parts.burst(p.x, p.y, {
        count: api.reducedMotion ? 3 : 9,
        colors: ['#f0c257', '#ffe9a8', '#c99234', '#e6b143'],
        speed: 80,
        life: 0.45,
        size: 3,
        gravity: 140,
        drag: 0.95,
      });
    };

    api.onFrame((dt, t) => {
      const W = api.stage.width;
      const H = api.stage.height;
      if (W !== w || H !== h) {
        w = W;
        h = H;
        hay = null;
        placeNeedle();
        if (!lensInit) {
          lx = targetX = w / 2;
          ly = targetY = h / 2;
          lensInit = true;
        }
      }
      if (!hay) hay = buildHay(1337 + roundIdx * 7919, w, h);

      if (state === 'play') {
        elapsed += dt;
        refreshScore();
      } else {
        foundT += dt;
      }
      flash = Math.max(0, flash - dt * 2.4);

      // ---- layout ----
      const R = clamp(Math.min(w, h) * 0.135, 42, 72);
      const follow = 1 - Math.exp(-dt * 22);
      lx += (targetX - lx) * follow;
      ly += (targetY - ly) * follow;
      lx = clamp(lx, R + 6, Math.max(R + 6, w - R - 6));
      ly = clamp(ly, R + 6, Math.max(R + 6, h - R - 6));

      // ---- 1. haystack scene ----
      ctx.drawImage(hay, 0, 0, w, h);

      // ---- 2. drifting straw glints ----
      for (const tw of twinkles) {
        const a = Math.pow(Math.max(0, Math.sin(t * 1.6 + tw.ph)), 8);
        if (a < 0.04) continue;
        const x = tw.rx * w;
        const y = tw.ry * h;
        ctx.save();
        ctx.globalAlpha = a * 0.85;
        ctx.strokeStyle = '#fff6d8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x - 5, y);
        ctx.lineTo(x + 5, y);
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x, y + 5);
        ctx.stroke();
        ctx.restore();
      }

      // ---- 3. needle in the main view ----
      const hot = state === 'found' ? Math.min(1, foundT * 5) : 0;
      drawNeedle(ctx, nx, ny, nLen, nAng, hot, t);

      // ---- 4. miss ripples + particles ----
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.t += dt;
        const k = rp.t / 0.45;
        if (k >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.7;
        ctx.strokeStyle = '#fff3c9';
        ctx.lineWidth = 2.2 * (1 - k) + 0.8;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 10 + easeOutCubic(k) * 34, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      parts.update(dt);
      parts.draw(ctx);

      // ---- 5. magnifier lens (zoomed copy of the scene, clipped to the glass) ----
      ctx.save();
      ctx.fillStyle = 'rgba(18,9,0,0.36)';
      ctx.beginPath();
      ctx.ellipse(lx + R * 0.08, ly + R * 0.16, R * 1.05, R * 1.05, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, R, 0, TAU);
      ctx.clip();
      ctx.translate(lx, ly);
      ctx.scale(ZOOM, ZOOM);
      ctx.translate(-lx, -ly);
      ctx.drawImage(hay, 0, 0, w, h);
      drawNeedle(ctx, nx, ny, nLen, nAng, hot, t);
      ctx.restore();

      // glass glare + inner edge shade
      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, R, 0, TAU);
      ctx.clip();
      const gl = ctx.createLinearGradient(lx - R, ly - R, lx + R * 0.6, ly + R * 0.6);
      gl.addColorStop(0, 'rgba(255,255,255,0.28)');
      gl.addColorStop(0.42, 'rgba(255,255,255,0.05)');
      gl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(lx - R, ly - R, R * 2, R * 2);
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(lx, ly, R - 2.5, 0, TAU);
      ctx.stroke();
      ctx.restore();

      // metal rim
      const rimW = Math.max(5, R * 0.13);
      const ringG = ctx.createLinearGradient(lx - R, ly - R, lx + R, ly + R);
      ringG.addColorStop(0, '#f7f7fa');
      ringG.addColorStop(0.35, '#a7a7b0');
      ringG.addColorStop(0.62, '#3d3d45');
      ringG.addColorStop(1, '#1c1c21');
      ctx.strokeStyle = ringG;
      ctx.lineWidth = rimW;
      ctx.beginPath();
      ctx.arc(lx, ly, R + rimW * 0.25, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(14,10,6,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(lx, ly, R + rimW * 0.78, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(lx, ly, R - 1, Math.PI * 1.05, Math.PI * 1.6);
      ctx.stroke();

      // handle
      const ha = Math.PI * 0.24;
      const hLen = R * 1.28;
      const hW = Math.max(10, R * 0.3);
      ctx.save();
      ctx.translate(lx + Math.cos(ha) * (R + 1), ly + Math.sin(ha) * (R + 1));
      ctx.rotate(ha);
      ctx.fillStyle = 'rgba(18,9,0,0.3)';
      roundRectPath(ctx, -hW * 0.5 + 3, 4, hLen, hW, hW * 0.5);
      ctx.fill();
      const hg = ctx.createLinearGradient(0, -hW / 2, 0, hW / 2);
      hg.addColorStop(0, '#4d4d55');
      hg.addColorStop(0.45, '#242428');
      hg.addColorStop(1, '#0f0f12');
      ctx.fillStyle = hg;
      roundRectPath(ctx, -hW * 0.5, -hW * 0.5, hLen, hW, hW * 0.5);
      ctx.fill();
      // accent grip bands
      ctx.fillStyle = '#ffd60a';
      const bandW = hLen * 0.12;
      roundRectPath(ctx, hLen * 0.5, -hW * 0.5, bandW, hW, 2);
      ctx.fill();
      roundRectPath(ctx, hLen * 0.5 + bandW * 1.5, -hW * 0.5, bandW * 0.6, hW, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(hW * 0.22, -hW * 0.26);
      ctx.lineTo(hLen - hW * 0.5, -hW * 0.26);
      ctx.stroke();
      ctx.restore();

      // ---- 6. HUD chips ----
      const chipFs = Math.round(clamp(Math.min(w, h) * 0.03, 12, 15));
      ctx.save();
      ctx.font = `700 ${chipFs}px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const chipTxt = `Found ${foundCount}`;
      const tw = ctx.measureText(chipTxt).width;
      const padC = 12;
      const chH = 28;
      const chipX = w - 14 - tw - padC * 2;
      ctx.fillStyle = 'rgba(24,16,6,0.64)';
      roundRectPath(ctx, chipX, 13, tw + padC * 2, chH, chH / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,214,10,0.35)';
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, chipX, 13, tw + padC * 2, chH, chH / 2);
      ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(chipTxt, w - 14 - padC, 13 + chH / 2 + 0.5);
      ctx.restore();

      // ---- 7. found celebration ----
      if (state === 'found') {
        if (flash > 0) {
          ctx.fillStyle = `rgba(255,244,214,${flash * 0.34})`;
          ctx.fillRect(0, 0, w, h);
        }
        const pop = easeOutBack(clamp(foundT / 0.28, 0, 1));
        const title = roundIdx === 0 ? 'Found it!' : `Found in ${foundAt.toFixed(1)}s`;
        const sub = `Click anywhere for Round ${roundIdx + 2}`;
        const fs1 = Math.round(clamp(Math.min(w, h) * 0.075, 22, 36));
        const fs2 = Math.round(clamp(Math.min(w, h) * 0.036, 12, 17));
        ctx.save();
        ctx.translate(w / 2, h * 0.8);
        ctx.scale(pop, pop);
        ctx.font = `800 ${fs1}px ${FONT}`;
        const w1 = ctx.measureText(title).width;
        ctx.font = `600 ${fs2}px ${FONT}`;
        const w2 = ctx.measureText(sub).width;
        const bw = Math.min(w - 16, Math.max(w1, w2) + 44);
        const bh = fs1 + fs2 + 34;
        const bgGrad = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
        bgGrad.addColorStop(0, 'rgba(28,19,6,0.9)');
        bgGrad.addColorStop(1, 'rgba(14,9,2,0.9)');
        ctx.fillStyle = bgGrad;
        roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, Math.min(22, bh / 2));
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,214,10,0.7)';
        ctx.lineWidth = 2;
        roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, Math.min(22, bh / 2));
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${fs1}px ${FONT}`;
        ctx.fillStyle = '#ffd60a';
        ctx.fillText(title, 0, -bh / 2 + 13 + fs1 * 0.5);
        ctx.font = `600 ${fs2}px ${FONT}`;
        ctx.fillStyle = '#fff3c9';
        ctx.fillText(sub, 0, bh / 2 - 11 - fs2 * 0.5);
        ctx.restore();
      }
    });

    placeNeedle();
    api.setScore('Round 1', '0.0s', best ? `${best.toFixed(1)}s` : undefined);
    api.hint('Move the magnifier and click the needle');
  },
};

export default game;

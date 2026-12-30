import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, TAU, easeOutCubic, roundRectPath, hexToRgba } from '../lib/math';
import { Particles } from '../lib/particles';

interface Scheme {
  name: string;
  liquidTop: string;
  liquidBottom: string;
  blobCore: string;
  blobMid: string;
  blobDeep: string;
  glow: string;
}

const SCHEMES: Scheme[] = [
  { name: 'Sunset', liquidTop: '#3a0b20', liquidBottom: '#8c1424', blobCore: '#fff6d0', blobMid: '#ff9a3d', blobDeep: '#ff3b30', glow: '#ff6a3d' },
  { name: 'Ocean', liquidTop: '#0c1440', liquidBottom: '#1e3aa0', blobCore: '#e6f6ff', blobMid: '#64d2ff', blobDeep: '#7d5fff', glow: '#5ac8fa' },
  { name: 'Lagoon', liquidTop: '#05282a', liquidBottom: '#0b6a52', blobCore: '#f0ffd6', blobMid: '#4be07a', blobDeep: '#00b8a9', glow: '#30d158' },
];

const MAX_BLOBS = 14;
const START_BLOBS = 9;

interface Blob {
  x: number; // -1..1 across local glass width
  y: number; // 0 top .. 1 bottom inside glass
  r: number; // fraction of bottom half-width
  vy: number;
  temp: number;
  ph: number;
  spawn: number;
}

interface RingFx {
  x: number;
  y: number;
  age: number;
  life: number;
  r0: number;
  r1: number;
  color: string;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const parts = new Particles(140);

    let layoutW = 0;
    let layoutH = 0;
    let cx = 0;
    let topY = 0;
    let capH = 0;
    let baseH = 0;
    let glassTop = 0;
    let glassBot = 0;
    let glassH = 0;
    let hwTop = 0;
    let hwBot = 0;
    let vesselH = 0;
    let vesselW = 0;
    let chip = { x: 0, y: 0, w: 0, h: 0 };
    let time = 0;
    let pulse = 0;
    let ringFx: RingFx[] = [];
    let blobs: Blob[] = [];
    const savedScheme = storage.get<number>('lava-lamp:scheme', 0);
    let schemeIdx = Number.isFinite(savedScheme) ? ((Math.trunc(savedScheme) % SCHEMES.length) + SCHEMES.length) % SCHEMES.length : 0;
    let best = storage.get<number>('lava-lamp:best', 0) || 0;

    function makeBlob(y: number, x: number, r?: number): Blob {
      return {
        x,
        y,
        r: r ?? rand(0.3, 0.5),
        vy: rand(-0.03, 0.03),
        temp: rand(0.22, 0.78),
        ph: rand(0, TAU),
        spawn: 1,
      };
    }

    for (let i = 0; i < START_BLOBS; i++) {
      blobs.push(makeBlob(0.22 + (i / START_BLOBS) * 0.58, rand(-0.7, 0.7)));
    }

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      const s = Math.min(w, h);
      vesselW = clamp(s * 0.4, 110, 230);
      vesselH = clamp(h * 0.64, 180, Math.min(430, h * 0.72));
      vesselW = Math.min(vesselW, vesselH * 0.62);
      cx = w * 0.5;
      const chipReserve = clamp(s * 0.11, 44, 70);
      topY = (h - chipReserve - vesselH) / 2;
      capH = vesselH * 0.135;
      baseH = vesselH * 0.15;
      glassTop = topY + capH;
      glassBot = topY + vesselH - baseH;
      glassH = glassBot - glassTop;
      hwTop = vesselW * 0.25;
      hwBot = vesselW * 0.5;
      const pad = clamp(s * 0.045, 14, 26);
      const sw = clamp(s * 0.045, 18, 26);
      chip.h = clamp(s * 0.075, 28, 38);
      chip.w = sw * 3 + 26;
      chip.x = w - pad - chip.w;
      chip.y = h - pad - chip.h;
      ringFx = [];
    }

    function glassPath() {
      ctx.beginPath();
      ctx.moveTo(cx - hwTop, glassTop);
      ctx.bezierCurveTo(cx - hwTop, glassTop + glassH * 0.34, cx - hwBot, glassTop + glassH * 0.44, cx - hwBot, glassTop + glassH * 0.72);
      ctx.quadraticCurveTo(cx - hwBot, glassBot, cx - hwBot * 0.56, glassBot);
      ctx.quadraticCurveTo(cx, glassBot + hwBot * 0.14, cx + hwBot * 0.56, glassBot);
      ctx.quadraticCurveTo(cx + hwBot, glassBot, cx + hwBot, glassTop + glassH * 0.72);
      ctx.bezierCurveTo(cx + hwBot, glassTop + glassH * 0.44, cx + hwTop, glassTop + glassH * 0.34, cx + hwTop, glassTop);
      ctx.closePath();
    }

    function halfWidthAt(yn: number) {
      const s = clamp(yn / 0.72, 0, 1);
      const e = s * s * (3 - 2 * s);
      const w = lerp(hwTop, hwBot, e);
      if (yn > 0.88) return w * lerp(1, 0.86, (yn - 0.88) / 0.12);
      return w;
    }

    function updateBlobs(dt: number, t: number) {
      const n = blobs.length;
      for (let i = 0; i < n; i++) {
        const b = blobs[i];
        b.spawn = Math.min(1, b.spawn + dt * 3.2);
        const rFrac = (b.r * hwBot) / Math.max(1, glassH);
        const yMin = Math.max(0.06, rFrac * 0.9);
        const yMax = Math.min(0.94, 1 - rFrac * 0.72);
        if (b.y > yMax - 0.2) b.temp = Math.min(1, b.temp + dt * 0.3);
        else if (b.y < yMin + 0.2) b.temp = Math.max(0, b.temp - dt * 0.26);
        else b.temp += (0.5 - b.temp) * dt * 0.06;
        b.vy += (b.temp - 0.5) * 0.42 * dt;
        b.vy *= 1 - Math.min(1, dt * 1.25);
        b.vy = clamp(b.vy, -0.24, 0.24);
        b.y += b.vy * dt;
        if (b.y < yMin) {
          b.y = yMin;
          if (b.vy < 0) b.vy *= -0.25;
        }
        if (b.y > yMax) {
          b.y = yMax;
          if (b.vy > 0) b.vy *= -0.25;
        }
        b.x += (Math.sin(t * 0.23 + b.ph) * 0.1 - b.x * 0.07) * dt;
        b.x = clamp(b.x, -1, 1);
      }
      // soft separation so blobs squeeze and slide around each other
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const a = blobs[i];
          const b = blobs[j];
          const dy = b.y - a.y;
          const dx = (b.x - a.x) * 1.15;
          const minD = (a.r + b.r) * 0.62;
          const d = Math.hypot(dx, dy) + 1e-4;
          if (d < minD) {
            const push = (minD - d) * 0.5;
            const ny = dy / d;
            const nx = dx / d;
            a.y = clamp(a.y - ny * push * 0.6, 0.06, 0.94);
            b.y = clamp(b.y + ny * push * 0.6, 0.06, 0.94);
            a.x = clamp(a.x - nx * push * 0.45, -1, 1);
            b.x = clamp(b.x + nx * push * 0.45, -1, 1);
            const swap = (a.temp - b.temp) * 0.02;
            a.temp -= swap;
            b.temp += swap;
          }
        }
      }
    }

    function drawBlob(b: Blob, sc: Scheme, t: number, alpha: number, composite: GlobalCompositeOperation, halo: boolean) {
      const rPx = b.r * hwBot * (0.35 + 0.65 * easeOutCubic(b.spawn)) * (1 + 0.045 * Math.sin(t * 1.4 + b.ph));
      const hw = halfWidthAt(b.y);
      const px = cx + b.x * Math.max(0, hw - rPx * 0.72);
      const py = glassTop + b.y * glassH;
      const wob = 1 + Math.min(0.16, Math.abs(b.vy) * 0.95);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.globalCompositeOperation = composite;
      ctx.translate(px, py);
      ctx.rotate(Math.sin(t * 0.35 + b.ph) * 0.12);
      if (halo) {
        const hg = ctx.createRadialGradient(0, 0, rPx * 0.5, 0, 0, rPx * 1.85);
        hg.addColorStop(0, hexToRgba(sc.blobMid, 0.3));
        hg.addColorStop(1, hexToRgba(sc.blobDeep, 0));
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(0, 0, rPx * 1.85, 0, TAU);
        ctx.fill();
      }
      // wobbly organic outline
      ctx.beginPath();
      const N = 14;
      for (let k = 0; k <= N; k++) {
        const a = (k / N) * TAU;
        const rad = rPx * (1 + 0.09 * Math.sin(3 * a + b.ph + t * 0.9) + 0.055 * Math.cos(2 * a - t * 0.6 + b.ph));
        const x = (Math.cos(a) * rad) / wob;
        const y = Math.sin(a) * rad * wob;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const core = ctx.createRadialGradient(-rPx * 0.22, -rPx * 0.28, rPx * 0.05, 0, 0, rPx * 1.08);
      core.addColorStop(0, hexToRgba(sc.blobCore, 0.98));
      core.addColorStop(0.3, hexToRgba(sc.blobMid, 0.94));
      core.addColorStop(0.78, hexToRgba(sc.blobDeep, 0.9));
      core.addColorStop(1, hexToRgba(sc.blobDeep, 0));
      ctx.fillStyle = core;
      ctx.fill();
      if (halo) {
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.beginPath();
        ctx.ellipse(-rPx * 0.3, -rPx * 0.36, rPx * 0.22, rPx * 0.12, -0.6, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawLamp(sc: Scheme, t: number) {
      const glowK = 0.85 + 0.15 * Math.sin(t * 1.3) + pulse * 0.4;

      // warm ambient spill behind the lamp
      const amb = ctx.createRadialGradient(cx, glassTop + glassH * 0.5, vesselW * 0.1, cx, glassTop + glassH * 0.6, Math.max(vesselW, vesselH) * 1.3);
      amb.addColorStop(0, hexToRgba(sc.glow, 0.3 * glowK));
      amb.addColorStop(0.5, hexToRgba(sc.blobDeep, 0.13 * glowK));
      amb.addColorStop(1, hexToRgba(sc.glow, 0));
      ctx.fillStyle = amb;
      ctx.fillRect(0, 0, layoutW, layoutH);

      // ground glow under the base
      const baseBotY = topY + vesselH;
      ctx.fillStyle = hexToRgba(sc.glow, 0.14 + 0.07 * glowK);
      ctx.beginPath();
      ctx.ellipse(cx, baseBotY + 2, hwBot * 1.75, baseH * 0.2, 0, 0, TAU);
      ctx.fill();

      // glass interior
      ctx.save();
      glassPath();
      ctx.clip();
      const liq = ctx.createLinearGradient(0, glassTop, 0, glassBot + hwBot * 0.14);
      liq.addColorStop(0, sc.liquidTop);
      liq.addColorStop(0.55, sc.liquidBottom);
      liq.addColorStop(1, sc.liquidTop);
      ctx.fillStyle = liq;
      ctx.fillRect(cx - hwBot - 6, glassTop - 6, hwBot * 2 + 12, glassH + hwBot + 18);

      // bulb glow at the bottom of the vessel
      const bulb = ctx.createRadialGradient(cx, glassBot + hwBot * 0.04, 2, cx, glassBot, hwBot * 1.3);
      bulb.addColorStop(0, hexToRgba(sc.blobCore, 0.48 * glowK));
      bulb.addColorStop(0.35, hexToRgba(sc.blobMid, 0.32 * glowK));
      bulb.addColorStop(1, hexToRgba(sc.glow, 0));
      ctx.fillStyle = bulb;
      ctx.fillRect(cx - hwBot - 6, glassTop - 6, hwBot * 2 + 12, glassH + hwBot + 18);

      // blobs: glow + body, then additive pass for a soft merge where they touch
      for (const b of blobs) drawBlob(b, sc, t, 1, 'source-over', true);
      for (const b of blobs) drawBlob(b, sc, t, 0.28, 'lighter', false);

      // spawn ripple rings
      for (const rg of ringFx) {
        const k = clamp(rg.age / rg.life, 0, 1);
        const rr = lerp(rg.r0, rg.r1, easeOutCubic(k));
        ctx.strokeStyle = hexToRgba(rg.color, (1 - k) * 0.75);
        ctx.lineWidth = 2.4 * (1 - k) + 0.6;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rr, 0, TAU);
        ctx.stroke();
      }

      // glass sheen
      const sheen = ctx.createLinearGradient(cx - hwBot, 0, cx + hwBot, 0);
      sheen.addColorStop(0, 'rgba(255,255,255,0.15)');
      sheen.addColorStop(0.18, 'rgba(255,255,255,0.05)');
      sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.86, 'rgba(255,255,255,0.04)');
      sheen.addColorStop(1, 'rgba(255,255,255,0.12)');
      ctx.fillStyle = sheen;
      ctx.fillRect(cx - hwBot - 4, glassTop - 4, hwBot * 2 + 8, glassH + 14);
      const streak = ctx.createLinearGradient(0, glassTop, 0, glassBot);
      streak.addColorStop(0, 'rgba(255,255,255,0)');
      streak.addColorStop(0.15, 'rgba(255,255,255,0.22)');
      streak.addColorStop(0.7, 'rgba(255,255,255,0.06)');
      streak.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = streak;
      ctx.beginPath();
      ctx.ellipse(cx - hwBot * 0.58, glassTop + glassH * 0.52, hwBot * 0.1, glassH * 0.36, -0.14, 0, TAU);
      ctx.fill();
      ctx.restore();

      // rim
      glassPath();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = clamp(vesselW * 0.012, 1.5, 2.6);
      ctx.stroke();

      const metal = (x0: number, x1: number) => {
        const g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, '#15121f');
        g.addColorStop(0.28, '#49435e');
        g.addColorStop(0.46, '#8b85a2');
        g.addColorStop(0.62, '#484259');
        g.addColorStop(1, '#13101b');
        return g;
      };

      // metal base
      const baseTopY = glassBot - hwBot * 0.05;
      const bwTop = hwBot * 1.02;
      const bwBot = hwBot * 1.12;
      ctx.fillStyle = metal(cx - bwBot, cx + bwBot);
      ctx.beginPath();
      ctx.moveTo(cx - bwTop, baseTopY);
      ctx.lineTo(cx + bwTop, baseTopY);
      ctx.quadraticCurveTo(cx + bwTop, baseTopY + baseH * 0.12, cx + bwBot * 0.94, baseTopY + baseH * 0.2);
      ctx.lineTo(cx + bwBot, baseBotY - baseH * 0.18);
      ctx.quadraticCurveTo(cx + bwBot, baseBotY, cx + bwBot - baseH * 0.18, baseBotY);
      ctx.lineTo(cx - bwBot + baseH * 0.18, baseBotY);
      ctx.quadraticCurveTo(cx - bwBot, baseBotY, cx - bwBot, baseBotY - baseH * 0.18);
      ctx.lineTo(cx - bwBot * 0.94, baseTopY + baseH * 0.2);
      ctx.quadraticCurveTo(cx - bwTop, baseTopY + baseH * 0.12, cx - bwTop, baseTopY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = hexToRgba(sc.blobMid, 0.42 + 0.22 * pulse);
      ctx.fillRect(cx - bwTop * 0.86, baseTopY + baseH * 0.24, bwTop * 1.72, Math.max(1.5, baseH * 0.07));

      // metal cap
      const capOver = hwTop * 0.3;
      const capBotY = glassTop + capH * 0.28;
      const cwTop = hwTop + capOver * 0.7;
      const cwBot = hwTop + capOver;
      ctx.fillStyle = metal(cx - cwBot, cx + cwBot);
      ctx.beginPath();
      ctx.moveTo(cx - cwBot, capBotY);
      ctx.lineTo(cx - cwTop, topY + capH * 0.22);
      ctx.quadraticCurveTo(cx - cwTop, topY, cx - cwTop * 0.72, topY);
      ctx.lineTo(cx + cwTop * 0.72, topY);
      ctx.quadraticCurveTo(cx + cwTop, topY, cx + cwTop, topY + capH * 0.22);
      ctx.lineTo(cx + cwBot, capBotY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = hexToRgba(sc.blobMid, 0.34 + 0.2 * pulse);
      ctx.fillRect(cx - cwBot * 0.94, capBotY - Math.max(1.5, capH * 0.08), cwBot * 1.88, Math.max(1.5, capH * 0.08));
    }

    function drawChip(t: number) {
      const s = Math.min(layoutW, layoutH);
      ctx.save();
      roundRectPath(ctx, chip.x, chip.y, chip.w, chip.h, chip.h / 2);
      ctx.fillStyle = 'rgba(10,8,20,0.58)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const sw = clamp(s * 0.045, 18, 26);
      for (let i = 0; i < SCHEMES.length; i++) {
        const sx = chip.x + 7 + sw / 2 + i * (sw + 6);
        const sy = chip.y + chip.h / 2;
        const active = i === schemeIdx;
        const g = ctx.createLinearGradient(sx, sy - sw / 2, sx, sy + sw / 2);
        g.addColorStop(0, SCHEMES[i].blobCore);
        g.addColorStop(0.45, SCHEMES[i].blobMid);
        g.addColorStop(1, SCHEMES[i].blobDeep);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, sw * (active ? 0.42 : 0.33) * (active ? 1 + 0.05 * Math.sin(t * 3) : 1), 0, TAU);
        ctx.fill();
        if (active) {
          ctx.strokeStyle = 'rgba(255,255,255,0.92)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(sx, sy, sw * 0.56, 0, TAU);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    pointer.onDown = (p) => {
      const x = p.x;
      const y = p.y;
      // palette chip?
      if (x >= chip.x - 4 && x <= chip.x + chip.w + 4 && y >= chip.y - 6 && y <= chip.y + chip.h + 6) {
        schemeIdx = (schemeIdx + 1) % SCHEMES.length;
        storage.set('lava-lamp:scheme', schemeIdx);
        pulse = 1;
        const ns = SCHEMES[schemeIdx];
        audio.play('click', { pitch: 1.05 + schemeIdx * 0.08 });
        parts.burst(chip.x + chip.w / 2, chip.y + chip.h / 2, {
          count: api.reducedMotion ? 4 : 10,
          colors: [ns.blobMid, ns.blobCore, ns.glow],
          speed: 85,
          life: 0.55,
          size: 2.6,
          gravity: -30,
          drag: 0.94,
        });
        return;
      }
      const sc = SCHEMES[schemeIdx];
      if (blobs.length >= MAX_BLOBS) blobs.shift();
      const nb: Blob = {
        x: rand(-0.45, 0.45),
        y: rand(0.3, 0.62),
        r: rand(0.34, 0.44),
        vy: rand(-0.06, 0.08),
        temp: rand(0.42, 0.72),
        ph: rand(0, TAU),
        spawn: 0,
      };
      blobs.push(nb);
      pulse = Math.max(pulse, 0.85);
      audio.play('drop', { pitch: 0.85 + blobs.length * 0.035 });
      const spawnPx = cx + nb.x * Math.max(0, halfWidthAt(nb.y) - nb.r * hwBot * 0.72);
      const spawnPy = glassTop + nb.y * glassH;
      parts.burst(x, y, {
        count: api.reducedMotion ? 4 : 10,
        colors: [sc.blobMid, sc.blobCore, sc.glow],
        speed: 95,
        life: 0.6,
        size: 3,
        gravity: -24,
        drag: 0.93,
      });
      ringFx.push({ x: spawnPx, y: spawnPy, age: 0, life: 0.55, r0: nb.r * hwBot * 0.5, r1: nb.r * hwBot * 2.2, color: sc.blobCore });
      if (ringFx.length > 6) ringFx.shift();
      if (blobs.length > best) {
        best = blobs.length;
        storage.set('lava-lamp:best', best);
      }
      api.setScore('Blobs', blobs.length, best);
    };

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();
      const sc = SCHEMES[schemeIdx];

      // background
      const bg = ctx.createLinearGradient(0, 0, w * 0.25, h);
      if (pal.dark) {
        bg.addColorStop(0, '#150b28');
        bg.addColorStop(0.55, '#1d0f33');
        bg.addColorStop(1, '#120a20');
      } else {
        bg.addColorStop(0, '#2a153c');
        bg.addColorStop(0.55, '#341b4c');
        bg.addColorStop(1, '#1c0f2e');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // slow drifting bokeh
      ctx.save();
      const s = Math.min(w, h);
      for (let i = 0; i < 7; i++) {
        const bx = (((i * 0.37 + 0.11) % 1) + Math.sin(t * 0.17 + i * 1.7) * 0.03) * w;
        const by = (((i * 0.53 + 0.07) % 1) + Math.cos(t * 0.14 + i * 1.1) * 0.03) * h;
        const br = s * (0.035 + (i % 3) * 0.02);
        ctx.fillStyle = hexToRgba(i % 2 ? sc.blobMid : sc.glow, 0.045 + 0.03 * (0.5 + 0.5 * Math.sin(t * 0.7 + i)));
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      pulse = Math.max(0, pulse - dt * 1.5);
      for (let i = ringFx.length - 1; i >= 0; i--) {
        ringFx[i].age += dt;
        if (ringFx[i].age >= ringFx[i].life) ringFx.splice(i, 1);
      }

      updateBlobs(dt, t);
      drawLamp(sc, t);

      parts.update(dt);
      ctx.save();
      parts.draw(ctx);
      ctx.restore();

      drawChip(t);
    });

    api.setScore('Blobs', blobs.length, best);
    api.hint('Tap anywhere to add a wax blob — swatch chip changes colors');
    return {
      destroy() {
        blobs = [];
        ringFx = [];
        parts.clear();
      },
    };
  },
};

export default game;

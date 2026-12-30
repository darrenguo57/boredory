import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, TAU, easeOutCubic, hexToRgba, roundRectPath } from '../lib/math';
import { Particles } from '../lib/particles';

const COLORS = ['#ff375f', '#ff9f0a', '#ffd60a', '#30d158', '#32ade6', '#bf5af2'];

interface Blob {
  x: number;
  y: number;
  r: number;
  r0: number;
  rMax: number;
  color: string;
  life: number;
  dur: number;
}

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio } = api;
    const P = () => api.palette();
    const particles = new Particles(160);

    // persistent paint layer (offscreen canvas, composited every frame)
    let layer: HTMLCanvasElement | null = null;
    let lctx: CanvasRenderingContext2D | null = null;

    let layoutW = 0;
    let layoutH = 0;
    let pad = 16;
    let chipR = 24;
    let gap = 12;
    let rowCy = 44;
    let clearW = 70;
    let clearH = 32;
    let clearX = 0;
    let barBottom = 90;
    let blobR = 36;
    let chips: { x: number; y: number; color: string }[] = [];
    const chipPulse: number[] = COLORS.map(() => 0);
    const blobs: Blob[] = [];

    let selected = 0;
    let strokes = 0;
    let painting = false;
    let lastX = 0;
    let lastY = 0;
    let lastPourSoundAt = -10;
    let lastMoveSoundAt = -10;
    let clearFlash = 0;
    let time = 0;

    api.setProgress(null);
    api.setScore('Strokes', 0);

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      const m = Math.min(w, h);
      pad = clamp(m * 0.05, 8, 26);
      clearH = clamp(m * 0.072, 24, 36);
      clearW = clamp(m * 0.15, 56, 84);
      const gapBase = clamp(m * 0.032, 7, 16);
      const chipBase = clamp(m * 0.058, 15, 30);
      const rowH = Math.max(chipBase * 2, clearH);
      rowCy = pad + rowH / 2;
      clearX = w - pad - clearW;
      const n = COLORS.length;
      const avail = Math.max(80, clearX - pad * 2);
      chipR = Math.min(chipBase, (avail - gapBase * (n - 1)) / (2 * n));
      gap = Math.max(4, Math.min(gapBase, (avail - chipR * 2 * n) / (n - 1)));
      const total = n * chipR * 2 + (n - 1) * gap;
      const start = pad + (avail - total) / 2 + chipR;
      chips = COLORS.map((color, i) => ({ x: start + i * (chipR * 2 + gap), y: rowCy, color }));
      barBottom = rowCy + rowH / 2 + pad * 0.9;
      blobR = clamp(m * 0.086, 20, 44);
      // (re)create the paint layer, keeping whatever is already painted
      const next = document.createElement('canvas');
      next.width = Math.max(1, Math.round(w));
      next.height = Math.max(1, Math.round(h));
      const nctx = next.getContext('2d');
      if (nctx && layer && layer.width > 1 && layer.height > 1) {
        try {
          nctx.drawImage(layer, 0, 0, next.width, next.height);
        } catch {
          /* ignore */
        }
      }
      layer = next;
      lctx = nctx;
      blobs.length = 0;
    }

    function hitChip(x: number, y: number): number {
      for (let i = 0; i < chips.length; i++) {
        if (Math.hypot(x - chips[i].x, y - chips[i].y) <= chipR * 1.32) return i;
      }
      return -1;
    }

    function hitClear(x: number, y: number): boolean {
      return x >= clearX - 4 && x <= clearX + clearW + 4 && Math.abs(y - rowCy) <= clearH / 2 + 5;
    }

    function stamp(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number, angle: number, stretch: number, gloss: boolean) {
      c.save();
      c.translate(x, y);
      if (stretch > 1.02) {
        c.rotate(angle);
        c.scale(stretch, 1);
      } else if (angle !== 0) {
        c.rotate(angle);
      }
      const g = c.createRadialGradient(-r * 0.22, -r * 0.3, r * 0.04, 0, 0, r);
      g.addColorStop(0, hexToRgba(color, alpha));
      g.addColorStop(0.55, hexToRgba(color, alpha * 0.97));
      g.addColorStop(0.84, hexToRgba(color, alpha * 0.62));
      g.addColorStop(1, hexToRgba(color, 0));
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.fill();
      if (gloss) {
        c.fillStyle = hexToRgba('#ffffff', 0.32 * alpha);
        c.beginPath();
        c.ellipse(-r * 0.14, -r * 0.36, r * 0.48, r * 0.15, 0, 0, TAU);
        c.fill();
        // darker wet rim along the bottom for a raised, glossy bead look
        c.strokeStyle = hexToRgba('#000000', 0.12 * alpha);
        c.lineWidth = Math.max(1, r * 0.08);
        c.beginPath();
        c.arc(0, 0, r * 0.86, 0.3, Math.PI - 0.3);
        c.stroke();
      }
      c.restore();
    }

    function addDrip(x: number, y: number, color: string, big: boolean) {
      if (!lctx) return;
      const rMax = blobR * (big ? 0.96 : 0.74) * rand(0.88, 1.12);
      const r0 = rMax * 0.5;
      stamp(lctx, x, y, rMax, color, 0.97, rand(0, TAU), 1, true);
      blobs.push({ x, y, r: r0, r0, rMax, color, life: 0, dur: rand(0.45, 0.85) });
      // satellite droplets around the main drip
      const n = big ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU);
        const d = rMax * rand(0.86, 1.22);
        stamp(lctx, x + Math.cos(a) * d, y + Math.sin(a) * d, rMax * rand(0.1, 0.2), color, 0.86, a, 1.15, false);
      }
      particles.burst(x, y, {
        count: api.reducedMotion ? 4 : 8,
        colors: [color, color, '#ffffff'],
        speed: blobR * 5,
        life: 0.45,
        size: clamp(blobR * 0.15, 2, 5.5),
        gravity: blobR * 11,
        drag: 0.97,
        shape: 'circle',
      });
    }

    function paintAt(x: number, y: number) {
      if (!lctx) return;
      const dx = x - lastX;
      const dy = y - lastY;
      const d = Math.hypot(dx, dy);
      const spacing = blobR * 0.3;
      const color = COLORS[selected];
      if (d < spacing * 0.55) {
        // slow drag: lay a gentle puddle so wobbling in place still paints
        if (d > 1.2) {
          const ang = Math.atan2(dy, dx);
          const steps = Math.max(1, Math.ceil(d / (spacing * 0.5)));
          for (let i = 1; i <= steps; i++) {
            const t = i / steps;
            stamp(lctx, lastX + dx * t, lastY + dy * t, blobR * 0.5 * rand(0.92, 1.06), color, 0.55, ang, 1.15, i % 3 === 0);
          }
          lastX = x;
          lastY = y;
        }
        return;
      }
      const steps = Math.max(1, Math.ceil(d / spacing));
      const ang = Math.atan2(dy, dx);
      const stretch = clamp(1 + d / (blobR * 2.4), 1, 1.85);
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const px = lastX + dx * t;
        const py = lastY + dy * t;
        const wob = Math.sin(time * 9 + px * 0.04 + py * 0.03) * 0.09;
        const r = blobR * (0.56 + wob) * rand(0.93, 1.07);
        stamp(lctx, px, py, r, color, 0.92, ang, stretch, i % 2 === 0);
        if (rand() < 0.16) {
          const side = rand(0, TAU);
          const off = r * rand(0.85, 1.25);
          stamp(lctx, px + Math.cos(side) * off, py + Math.sin(side) * off, r * rand(0.14, 0.28), color, 0.75, side, 1.2, false);
          if (blobs.length < 54) blobs.push({ x: px, y: py, r: r * 0.7, r0: r * 0.7, rMax: r * rand(1.05, 1.35), color, life: 0, dur: rand(0.4, 0.7) });
        }
      }
      // slow organic spread at the head of the ribbon
      if (blobs.length < 60) blobs.push({ x, y, r: blobR * 0.5, r0: blobR * 0.5, rMax: blobR * rand(0.72, 1.0), color, life: 0, dur: rand(0.45, 0.8) });
      lastX = x;
      lastY = y;
    }

    function clearCanvas() {
      if (lctx && layer) lctx.clearRect(0, 0, layer.width, layer.height);
      blobs.length = 0;
      painting = false;
      clearFlash = 1;
      audio.play('splash', { pitch: 1.15, gain: 0.16 });
      audio.play('click', { pitch: 0.8, gain: 0.07 });
    }

    function selectColor(i: number) {
      selected = i;
      chipPulse[i] = 1;
      audio.play('click', { pitch: 0.82 + i * 0.07, gain: 0.1 });
    }

    pointer.onDown = (p) => {
      const ci = hitChip(p.x, p.y);
      if (ci >= 0) {
        selectColor(ci);
        return;
      }
      if (hitClear(p.x, p.y)) {
        clearCanvas();
        return;
      }
      painting = true;
      strokes++;
      api.setScore('Strokes', strokes);
      chipPulse[selected] = 1;
      lastX = p.x;
      lastY = p.y;
      addDrip(p.x, p.y, COLORS[selected], true);
      if (time - lastPourSoundAt > 0.05) {
        lastPourSoundAt = time;
        audio.play('drop', { pitch: 0.76 + selected * 0.08 + rand(-0.04, 0.04), gain: 0.24 });
      }
    };

    pointer.onMove = (p) => {
      if (!p.down || !painting) return;
      paintAt(p.x, p.y);
      if (time - lastMoveSoundAt > 0.1) {
        lastMoveSoundAt = time;
        audio.play('pop', { pitch: rand(0.62, 1.15), gain: 0.065 });
      }
    };

    pointer.onUp = () => {
      painting = false;
    };

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();

      // ---- backdrop ----
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (pal.dark) {
        bg.addColorStop(0, '#191420');
        bg.addColorStop(1, '#0d0b13');
      } else {
        bg.addColorStop(0, '#fdf9f4');
        bg.addColorStop(1, '#f0e9e1');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // faint studio dots on the empty canvas area (texture before painting)
      ctx.save();
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.045)' : 'rgba(60,40,30,0.055)';
      const step = clamp(Math.min(w, h) * 0.085, 22, 44);
      for (let y = barBottom + step * 0.5; y < h; y += step) {
        for (let x = pad + step * 0.5; x < w - pad * 0.5; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 1.4, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();

      // ---- persistent paint layer ----
      if (layer && lctx) {
        // active blobs keep spreading a little every frame, blending into what is below
        for (let i = blobs.length - 1; i >= 0; i--) {
          const b = blobs[i];
          b.life += dt;
          const k = clamp(b.life / b.dur, 0, 1);
          const nr = lerp(b.r0, b.rMax, easeOutCubic(k));
          if (nr > b.r + 0.5) {
            stamp(lctx, b.x, b.y, nr, b.color, 0.13, 0, 1, false);
            b.r = nr;
          }
          if (k >= 1) blobs.splice(i, 1);
        }
        ctx.drawImage(layer, 0, 0, w, h);
      }

      // top bar keeps the palette readable even if paint lands up there
      const bar = ctx.createLinearGradient(0, 0, 0, barBottom);
      if (pal.dark) {
        bar.addColorStop(0, 'rgba(15,12,20,0.95)');
        bar.addColorStop(0.7, 'rgba(15,12,20,0.8)');
        bar.addColorStop(1, 'rgba(15,12,20,0)');
      } else {
        bar.addColorStop(0, 'rgba(250,245,238,0.96)');
        bar.addColorStop(0.7, 'rgba(250,245,238,0.84)');
        bar.addColorStop(1, 'rgba(250,245,238,0)');
      }
      ctx.fillStyle = bar;
      ctx.fillRect(0, 0, w, barBottom);
      const hair = ctx.createLinearGradient(0, 0, w, 0);
      hair.addColorStop(0, hexToRgba(COLORS[2], 0));
      hair.addColorStop(0.5, pal.dark ? 'rgba(255,255,255,0.14)' : 'rgba(40,25,20,0.12)');
      hair.addColorStop(1, hexToRgba(COLORS[2], 0));
      ctx.fillStyle = hair;
      ctx.fillRect(0, barBottom - 1, w, 1);

      // ---- palette beads ----
      for (let i = 0; i < chips.length; i++) {
        const c = chips[i];
        const sel = i === selected;
        chipPulse[i] = Math.max(0, chipPulse[i] - dt * 3.4);
        const rr = chipR * (sel ? 1 + chipPulse[i] * 0.14 : 0.8 + chipPulse[i] * 0.1);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.ellipse(c.x + rr * 0.06, c.y + rr * 0.3, rr * 0.86, rr * 0.78, 0, 0, TAU);
        ctx.fill();
        ctx.save();
        ctx.globalAlpha = sel ? 1 : 0.84;
        const g = ctx.createRadialGradient(c.x - rr * 0.3, c.y - rr * 0.34, rr * 0.06, c.x, c.y, rr);
        g.addColorStop(0, c.color);
        g.addColorStop(0.62, c.color);
        g.addColorStop(1, hexToRgba(c.color, 0.72));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(c.x, c.y, rr, 0, TAU);
        ctx.fill();
        const hl = ctx.createRadialGradient(c.x - rr * 0.34, c.y - rr * 0.4, 0, c.x - rr * 0.34, c.y - rr * 0.4, rr * 0.9);
        hl.addColorStop(0, 'rgba(255,255,255,0.72)');
        hl.addColorStop(0.5, 'rgba(255,255,255,0.12)');
        hl.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = hl;
        ctx.beginPath();
        ctx.arc(c.x, c.y, rr, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.beginPath();
        ctx.ellipse(c.x - rr * 0.34, c.y - rr * 0.42, rr * 0.2, rr * 0.11, -0.6, 0, TAU);
        ctx.fill();
        ctx.restore();
        if (sel) {
          const bounce = 0.5 + 0.5 * Math.sin(t * 3.2);
          ctx.strokeStyle = hexToRgba(c.color, 0.45 + 0.3 * bounce);
          ctx.lineWidth = Math.max(2, chipR * 0.1);
          ctx.beginPath();
          ctx.arc(c.x, c.y, rr + chipR * 0.24 + bounce * 1.5, 0, TAU);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255,255,255,0.95)';
          ctx.lineWidth = Math.max(1.5, chipR * 0.06);
          ctx.beginPath();
          ctx.arc(c.x, c.y, rr + 3, 0, TAU);
          ctx.stroke();
        }
      }

      // ---- Clear chip ----
      clearFlash = Math.max(0, clearFlash - dt * 3.2);
      ctx.save();
      ctx.translate(clearX + clearW / 2, rowCy);
      ctx.scale(1 + clearFlash * 0.08, 1 + clearFlash * 0.08);
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      roundRectPath(ctx, -clearW / 2 + 1, -clearH / 2 + 2.5, clearW, clearH, clearH / 2);
      ctx.fill();
      ctx.fillStyle = clearFlash > 0 ? hexToRgba('#ffffff', 0.25 + clearFlash * 0.3) : pal.dark ? '#2a2433' : '#ffffff';
      roundRectPath(ctx, -clearW / 2, -clearH / 2, clearW, clearH, clearH / 2);
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.16)' : 'rgba(40,25,20,0.16)';
      ctx.lineWidth = 1.5;
      roundRectPath(ctx, -clearW / 2, -clearH / 2, clearW, clearH, clearH / 2);
      ctx.stroke();
      ctx.fillStyle = pal.text;
      ctx.font = `600 ${Math.round(clearH * 0.44)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Clear', 0, 0.5);
      ctx.restore();

      // ---- brush cursor ring ----
      const hx = pointer.hoverX;
      const hy = pointer.hoverY;
      if (hx > 0 && hy > 0 && hy > barBottom * 0.7 && !hitClear(hx, hy) && hitChip(hx, hy) < 0) {
        ctx.save();
        ctx.globalAlpha = painting ? 0.8 : 0.45;
        ctx.strokeStyle = COLORS[selected];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hx, hy, blobR * 0.56, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = hexToRgba(COLORS[selected], 0.14);
        ctx.fill();
        ctx.restore();
      }

      // ---- droplets ----
      particles.update(dt);
      particles.draw(ctx);
      ctx.globalAlpha = 1;

      // idle prompt before the first stroke
      if (strokes === 0) {
        ctx.save();
        ctx.globalAlpha = 0.6 + 0.3 * Math.sin(t * 2.2);
        ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.8)' : 'rgba(60,40,32,0.78)';
        ctx.font = `600 ${Math.round(clamp(Math.min(w, h) * 0.045, 13, 20))}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Click to drip  ·  drag to pour', w / 2, h * 0.8);
        ctx.restore();
      }
    });

    api.hint('Pick a color, then click or drag on the canvas to pour paint');
    return { destroy() {} };
  },
};

export default game;

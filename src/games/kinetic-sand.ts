import type { GameApi, GameModule } from './types';
import type { Palette } from '../lib/palette';
import { clamp, lerp, rand, randInt, TAU, roundRectPath, seeded } from '../lib/math';
import { Particles } from '../lib/particles';

type Tool = 'rake' | 'smoother' | 'press';

interface Chip {
  id: Tool | 'reset';
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const GRID_AREA = 30000; // sand cells (landscape ~262x115, portrait ~130x231)
const REST = 0.52; // resting height of the sand bed
const SAND_COLORS = ['#e8b26a', '#f4cf96', '#c98f4a', '#ffe8c4'];

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio } = api;
    const P = () => api.palette();
    const particles = new Particles(260);

    /* ------------------------------ state ------------------------------ */
    let layoutW = 0;
    let layoutH = 0;
    let tray = { x: 0, y: 0, w: 1, h: 1 };
    let chips: Chip[] = [];
    let chipFont = '';
    let tool: Tool = 'rake';
    let rr = 6.5; // rake radius in cells

    let GW = 220;
    let GH = 140;
    let field = new Float32Array(0);
    let grain = new Float32Array(0);
    let off: HTMLCanvasElement | null = null;
    let offCtx: CanvasRenderingContext2D | null = null;
    let imgData: ImageData | null = null;
    let dirty = true;
    let smoothing = false;
    const lut = new Uint8ClampedArray(256 * 3);
    let lutDark: boolean | null = null;

    let clock = 0;
    let sfxCd = 0;
    let resetFlash = 0;
    let carving = false;
    let lastX = 0;
    let lastY = 0;

    const rndA = seeded(77);
    const sparkles = Array.from({ length: 18 }, () => ({
      x: rndA(),
      y: rndA(),
      ph: rndA() * TAU,
      sp: 0.5 + rndA() * 1.4,
      r: 0.6 + rndA() * 0.8,
    }));

    /* --------------------------- sand field ---------------------------- */

    function buildGrid(aspect: number) {
      GW = clamp(Math.round(Math.sqrt(GRID_AREA * aspect)), 96, 320);
      GH = clamp(Math.round(GRID_AREA / GW), 64, 260);
      field = new Float32Array(GW * GH);
      grain = new Float32Array(GW * GH);
      const rnd = seeded(4242);
      for (let y = 0; y < GH; y++) {
        for (let x = 0; x < GW; x++) {
          const i = y * GW + x;
          let h = REST;
          h += 0.05 * Math.sin(x * 0.085 + Math.sin(y * 0.06) * 1.8);
          h += 0.04 * Math.sin(y * 0.11 + x * 0.03);
          h += 0.03 * Math.sin((x + y) * 0.05);
          h += (rnd() - 0.5) * 0.02;
          field[i] = clamp(h, 0, 1);
          grain[i] = (rnd() - 0.5) * 2;
        }
      }
      if (!off) off = document.createElement('canvas');
      off.width = GW;
      off.height = GH;
      offCtx = off.getContext('2d');
      if (offCtx) imgData = offCtx.createImageData(GW, GH);
      dirty = true;
      smoothing = false;
    }

    function buildLut(dark: boolean) {
      const cDark = dark ? [66, 44, 24] : [104, 64, 30];
      const cMid = dark ? [184, 126, 68] : [214, 154, 84];
      const cHi = dark ? [246, 210, 156] : [255, 228, 178];
      for (let i = 0; i < 256; i++) {
        const t = i / 255;
        let k: number;
        let a: number[];
        let b: number[];
        if (t < 0.5) {
          k = t * 2;
          a = cDark;
          b = cMid;
        } else {
          k = (t - 0.5) * 2;
          a = cMid;
          b = cHi;
        }
        lut[i * 3] = lerp(a[0], b[0], k);
        lut[i * 3 + 1] = lerp(a[1], b[1], k);
        lut[i * 3 + 2] = lerp(a[2], b[2], k);
      }
      lutDark = dark;
    }

    function rebuildImage() {
      if (!offCtx || !imgData) return;
      const data = imgData.data;
      let p = 0;
      for (let y = 0; y < GH; y++) {
        const row = y * GW;
        const rowU = (y > 0 ? y - 1 : 0) * GW;
        const rowD = (y < GH - 1 ? y + 1 : GH - 1) * GW;
        for (let x = 0; x < GW; x++) {
          const xL = x > 0 ? x - 1 : 0;
          const xR = x < GW - 1 ? x + 1 : GW - 1;
          const i = row + x;
          const h = field[i];
          const dx = (field[row + xR] - field[row + xL]) * 0.5;
          const dy = (field[rowD + x] - field[rowU + x]) * 0.5;
          // bevel lighting: heights and slopes facing the top-left light pop, grooves sink into shadow
          const lit = 0.36 + (h - REST) * 1.05 + (dx + dy) * 3.2 + grain[i] * 0.042;
          let idx = (lit * 255) | 0;
          if (idx < 0) idx = 0;
          else if (255 < idx) idx = 255;
          const li = idx * 3;
          data[p++] = lut[li];
          data[p++] = lut[li + 1];
          data[p++] = lut[li + 2];
          data[p++] = 255;
        }
      }
      offCtx.putImageData(imgData, 0, 0);
      dirty = false;
    }

    /* ------------------------------ tools ------------------------------ */

    function applyAt(gx: number, gy: number) {
      const R = tool === 'rake' ? rr : tool === 'smoother' ? rr * 1.55 : rr * 1.9;
      const reach = tool === 'rake' ? R * 1.55 : tool === 'press' ? R * 1.28 : R;
      const x0 = Math.max(0, Math.floor(gx - reach));
      const x1 = Math.min(GW - 1, Math.ceil(gx + reach));
      const y0 = Math.max(0, Math.floor(gy - reach));
      const y1 = Math.min(GH - 1, Math.ceil(gy + reach));
      const R2 = R * R;
      for (let y = y0; y <= y1; y++) {
        const dy = y - gy;
        const row = y * GW;
        for (let x = x0; x <= x1; x++) {
          const dx = x - gx;
          const d2 = dx * dx + dy * dy;
          if (d2 > reach * reach) continue;
          const i = row + x;
          if (tool === 'rake') {
            if (d2 < R2) {
              // scoop the groove
              field[i] -= 0.062 * (1 - d2 / R2);
              if (field[i] < 0) field[i] = 0;
            } else {
              // pile displaced sand on the shoulder
              const d = Math.sqrt(d2) / R;
              const f = 1 - (d - 1) / 0.55;
              field[i] += 0.055 * f * f;
              if (field[i] > 1) field[i] = 1;
            }
          } else if (tool === 'smoother') {
            if (d2 < R2) {
              const f = (1 - d2 / R2) * 0.24;
              field[i] += (REST - field[i]) * f;
            }
          } else {
            if (d2 < R2) {
              const f = Math.pow(1 - d2 / R2, 0.6);
              field[i] += (0.34 - field[i]) * 0.27 * f;
            } else {
              const d = Math.sqrt(d2) / R;
              const f = 1 - (d - 1) / 0.28;
              field[i] += 0.03 * f;
              if (field[i] > 1) field[i] = 1;
            }
          }
        }
      }
      dirty = true;
    }

    function carveSegment(x0: number, y0: number, x1: number, y1: number) {
      const gx0 = ((x0 - tray.x) / tray.w) * GW;
      const gy0 = ((y0 - tray.y) / tray.h) * GH;
      const gx1 = ((x1 - tray.x) / tray.w) * GW;
      const gy1 = ((y1 - tray.y) / tray.h) * GH;
      const dist = Math.hypot(gx1 - gx0, gy1 - gy0);
      const spacing = Math.max(1, rr * 0.42);
      const n = Math.max(1, Math.ceil(dist / spacing));
      const startI = dist <= 0.001 ? 0 : 1;
      for (let i = startI; i <= n; i++) {
        const t = i / n;
        applyAt(gx0 + (gx1 - gx0) * t, gy0 + (gy1 - gy0) * t);
      }
      // loose grains kicked up around the tool
      const g = clamp(Math.min(layoutW, layoutH) * 0.6, 300, 700);
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const spreadX = rr * (tray.w / GW) * 0.8;
      const spreadY = rr * (tray.h / GH) * 0.8;
      const count = api.reducedMotion ? 1 : dist > 2 ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const a = rand(0, TAU);
        const sp = rand(40, 150);
        particles.spawn({
          x: cx + rand(-1, 1) * spreadX,
          y: cy + rand(-1, 1) * spreadY,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - rand(20, 90),
          max: rand(0.35, 0.7),
          size: rand(1.6, 3.6),
          color: SAND_COLORS[randInt(0, SAND_COLORS.length - 1)],
          gravity: g,
          drag: 0.965,
          shape: randInt(0, 1) === 1 ? 'square' : 'circle',
          rot: rand(0, TAU),
          vr: rand(-8, 8),
        });
      }
      if (sfxCd <= 0) {
        sfxCd = 0.085;
        const base = tool === 'rake' ? 1150 : tool === 'smoother' ? 850 : 620;
        audio.noise({ freq: base + rand(-180, 220), q: 0.7, dur: 0.1, gain: tool === 'press' ? 0.14 : 0.1, type: 'bandpass' });
      }
    }

    function doReset() {
      smoothing = true;
      resetFlash = 0.4;
      audio.play('whoosh', { pitch: 0.75, gain: 0.16 });
    }

    function selectTool(t: Tool) {
      if (tool === t) return;
      tool = t;
      audio.play('click', { pitch: t === 'press' ? 0.8 : t === 'smoother' ? 0.95 : 1.1 });
    }

    /* --------------------------- pointer input -------------------------- */

    pointer.onDown = (p) => {
      if (!layoutW) return;
      for (const c of chips) {
        if (p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h) {
          if (c.id === 'reset') doReset();
          else selectTool(c.id);
          return;
        }
      }
      if (p.x < tray.x - 2 || p.x > tray.x + tray.w + 2 || p.y < tray.y - 2 || p.y > tray.y + tray.h + 2) return;
      smoothing = false;
      carving = true;
      lastX = clamp(p.x, tray.x + 1, tray.x + tray.w - 1);
      lastY = clamp(p.y, tray.y + 1, tray.y + tray.h - 1);
      carveSegment(lastX, lastY, lastX, lastY);
    };

    pointer.onMove = (p) => {
      if (!carving || !p.down || !layoutW) return;
      const x = clamp(p.x, tray.x + 1, tray.x + tray.w - 1);
      const y = clamp(p.y, tray.y + 1, tray.y + tray.h - 1);
      if (Math.hypot(x - lastX, y - lastY) < 0.4) return;
      carveSegment(lastX, lastY, x, y);
      lastX = x;
      lastY = y;
    };

    pointer.onUp = () => {
      carving = false;
    };

    /* ------------------------------ update ------------------------------ */

    function update(dt: number) {
      clock += dt;
      if (sfxCd > 0) sfxCd -= dt;
      if (resetFlash > 0) resetFlash -= dt;
      particles.update(dt);
      if (smoothing) {
        const f = 1 - Math.exp(-dt * 8);
        let maxDev = 0;
        for (let i = 0; i < field.length; i++) {
          const v = field[i] + (REST - field[i]) * f;
          field[i] = v;
          const dev = Math.abs(v - REST);
          if (dev > maxDev) maxDev = dev;
        }
        dirty = true;
        if (maxDev < 0.004) {
          field.fill(REST);
          smoothing = false;
        }
      }
    }

    /* ------------------------------ drawing ----------------------------- */

    function drawChips(pal: Palette) {
      for (const c of chips) {
        const active = c.id === 'reset' ? resetFlash > 0 : tool === c.id;
        const hov = pointer.hoverX >= c.x && pointer.hoverX <= c.x + c.w && pointer.hoverY >= c.y && pointer.hoverY <= c.y + c.h;
        ctx.save();
        if (active) {
          ctx.fillStyle = 'rgba(0,0,0,0.16)';
          roundRectPath(ctx, c.x, c.y + 2, c.w, c.h, c.h / 2);
          ctx.fill();
          const cg = ctx.createLinearGradient(0, c.y, 0, c.y + c.h);
          cg.addColorStop(0, '#f4c078');
          cg.addColorStop(1, '#d99545');
          roundRectPath(ctx, c.x, c.y, c.w, c.h, c.h / 2);
          ctx.fillStyle = cg;
          ctx.fill();
          ctx.strokeStyle = 'rgba(120,70,20,0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          roundRectPath(ctx, c.x, c.y, c.w, c.h, c.h / 2);
          ctx.fillStyle = hov ? (pal.dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.95)') : pal.dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.62)';
          ctx.fill();
          ctx.strokeStyle =
            c.id === 'reset' ? (pal.dark ? 'rgba(224,164,88,0.6)' : 'rgba(180,120,50,0.55)') : pal.line;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.font = chipFont;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = active ? '#2a1a08' : pal.text;
        ctx.fillText(c.label, c.x + c.w / 2, c.y + c.h / 2 + 1);
        ctx.restore();
      }
    }

    function draw() {
      const pal = P();
      const w = layoutW;
      const h = layoutH;
      const m = Math.min(w, h);
      if (lutDark !== pal.dark) {
        buildLut(pal.dark);
        dirty = true;
      }
      if (dirty) rebuildImage();

      // opaque warm backdrop
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (pal.dark) {
        bg.addColorStop(0, '#17120e');
        bg.addColorStop(1, '#261c14');
      } else {
        bg.addColorStop(0, '#f6efe4');
        bg.addColorStop(1, '#ecdcc6');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w / 2, tray.y + tray.h * 0.5, 10, w / 2, tray.y + tray.h * 0.5, Math.max(w, h) * 0.72);
      glow.addColorStop(0, pal.dark ? 'rgba(224,164,88,0.13)' : 'rgba(255,255,255,0.8)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // tray frame
      const rim = clamp(m * 0.024, 6, 14);
      const rOut = clamp(m * 0.038, 12, 22);
      const rIn = Math.max(4, rOut - rim * 0.7);
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      roundRectPath(ctx, tray.x - rim + 2, tray.y - rim + 8, tray.w + rim * 2, tray.h + rim * 2, rOut);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.11)';
      roundRectPath(ctx, tray.x - rim, tray.y - rim + 4, tray.w + rim * 2, tray.h + rim * 2, rOut);
      ctx.fill();
      const wg = ctx.createLinearGradient(0, tray.y - rim, 0, tray.y + tray.h + rim);
      if (pal.dark) {
        wg.addColorStop(0, '#6c5239');
        wg.addColorStop(0.5, '#4c3a28');
        wg.addColorStop(1, '#34261a');
      } else {
        wg.addColorStop(0, '#e8c79b');
        wg.addColorStop(0.5, '#d4ac78');
        wg.addColorStop(1, '#bc9059');
      }
      roundRectPath(ctx, tray.x - rim, tray.y - rim, tray.w + rim * 2, tray.h + rim * 2, rOut);
      ctx.fillStyle = wg;
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,220,170,0.16)' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // sand surface
      ctx.save();
      roundRectPath(ctx, tray.x, tray.y, tray.w, tray.h, rIn);
      ctx.clip();
      ctx.fillStyle = pal.dark ? '#7a5a34' : '#c29057';
      ctx.fillRect(tray.x, tray.y, tray.w, tray.h);
      if (off) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(off, tray.x, tray.y, tray.w, tray.h);
      }
      // recessed edges
      const shTop = ctx.createLinearGradient(0, tray.y, 0, tray.y + 14);
      shTop.addColorStop(0, 'rgba(0,0,0,0.36)');
      shTop.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shTop;
      ctx.fillRect(tray.x, tray.y, tray.w, 14);
      const shLeft = ctx.createLinearGradient(tray.x, 0, tray.x + 14, 0);
      shLeft.addColorStop(0, 'rgba(0,0,0,0.24)');
      shLeft.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shLeft;
      ctx.fillRect(tray.x, tray.y, 14, tray.h);
      const shBot = ctx.createLinearGradient(0, tray.y + tray.h - 12, 0, tray.y + tray.h);
      shBot.addColorStop(0, 'rgba(255,236,200,0)');
      shBot.addColorStop(1, pal.dark ? 'rgba(255,220,170,0.1)' : 'rgba(255,242,214,0.3)');
      ctx.fillStyle = shBot;
      ctx.fillRect(tray.x, tray.y + tray.h - 12, tray.w, 12);
      const shRight = ctx.createLinearGradient(tray.x + tray.w - 12, 0, tray.x + tray.w, 0);
      shRight.addColorStop(0, 'rgba(255,236,200,0)');
      shRight.addColorStop(1, pal.dark ? 'rgba(255,220,170,0.07)' : 'rgba(255,242,214,0.2)');
      ctx.fillStyle = shRight;
      ctx.fillRect(tray.x + tray.w - 12, tray.y, 12, tray.h);

      // slow light sheen sweeping across the sand
      const sx = ((clock * 0.06) % 1.4 - 0.2) * tray.w + tray.x;
      const sw = tray.w * 0.17;
      const sg = ctx.createLinearGradient(sx - sw, 0, sx + sw, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, pal.dark ? 'rgba(255,240,210,0.06)' : 'rgba(255,255,255,0.11)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(tray.x, tray.y, tray.w, tray.h);

      // twinkling quartz grains
      if (!api.reducedMotion) {
        for (const s of sparkles) {
          const tw = Math.pow(Math.max(0, Math.sin(clock * s.sp + s.ph)), 10);
          if (tw < 0.04) continue;
          const px = tray.x + s.x * tray.w;
          const py = tray.y + s.y * tray.h;
          const rad = clamp(m * 0.006, 1.4, 3) * s.r * (0.6 + 0.4 * tw);
          ctx.fillStyle = `rgba(255,250,230,${0.75 * tw})`;
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, TAU);
          ctx.fill();
        }
      }

      ctx.save();
      particles.draw(ctx);
      ctx.restore();
      ctx.restore();

      // inner lip of the tray
      roundRectPath(ctx, tray.x, tray.y, tray.w, tray.h, rIn);
      ctx.strokeStyle = pal.dark ? 'rgba(0,0,0,0.5)' : 'rgba(120,80,40,0.36)';
      ctx.lineWidth = 2;
      ctx.stroke();

      drawChips(pal);
    }

    /* ------------------------------ layout ------------------------------ */

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      const m = Math.min(w, h);
      const pad = clamp(m * 0.055, 12, 34);
      let fpx = clamp(m * 0.042, 11, 15);
      let padX = Math.max(9, fpx * 0.85);
      let gap = Math.max(5, fpx * 0.42);
      const defs: { id: Chip['id']; label: string }[] = [
        { id: 'rake', label: 'Rake' },
        { id: 'smoother', label: 'Smoother' },
        { id: 'press', label: 'Press' },
        { id: 'reset', label: 'Smooth' },
      ];
      const measure = (size: number, px: number) => {
        ctx.font = `700 ${size}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
        return defs.map((d) => ctx.measureText(d.label).width + px * 2);
      };
      let widths = measure(fpx, padX);
      const total = () => widths[0] + widths[1] + widths[2] + widths[3] + gap * 3;
      const avail = w - pad * 2;
      if (total() > avail) {
        const k = avail / total();
        fpx = Math.max(9, fpx * k);
        padX = Math.max(6, padX * k);
        gap = Math.max(4, gap * k);
        widths = measure(fpx, padX);
      }
      chipFont = `700 ${fpx}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      const ch = Math.max(26, fpx * 2.05);
      const topY = pad;
      chips = [];
      let cx = pad;
      for (let i = 0; i < 3; i++) {
        chips.push({ id: defs[i].id, label: defs[i].label, x: cx, y: topY, w: widths[i], h: ch });
        cx += widths[i] + gap;
      }
      chips.push({ id: 'reset', label: defs[3].label, x: w - pad - widths[3], y: topY, w: widths[3], h: ch });
      const gapY = clamp(m * 0.03, 8, 16);
      tray = { x: pad, y: topY + ch + gapY, w: w - pad * 2, h: Math.max(60, h - (topY + ch + gapY) - pad) };
      buildGrid(tray.w / tray.h);
      rr = clamp(GW * 0.03, 4.5, 8.5);
    }

    api.onFrame((dt) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      update(dt);
      draw();
    });

    api.hint('Drag to carve');

    return {
      destroy() {
        pointer.onDown = undefined;
        pointer.onMove = undefined;
        pointer.onUp = undefined;
        particles.clear();
      },
    };
  },
};

export default game;

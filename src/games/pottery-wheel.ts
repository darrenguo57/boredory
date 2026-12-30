import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, TAU, easeOutCubic, hexToRgba, roundRectPath } from '../lib/math';
import { Particles } from '../lib/particles';

const ACCENT = '#c98a5a';
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const K = 11; // profile sample points from foot (0) to rim (1)
const TAPER = 0.12;
const R0 = 0.92; // base radius at rest, in units of maxR
const GLAZE_AT = 0.92;

interface Goal {
  name: string;
  h: number; // height as a fraction of maxH
  b: number; // belly bulge (+) / waist pinch (-)
}

const GOALS: Goal[] = [
  { name: 'Vase', h: 0.84, b: 0.5 },
  { name: 'Bowl', h: 0.34, b: 0.22 },
  { name: 'Hourglass', h: 0.74, b: -0.45 },
  { name: 'Bottle', h: 0.96, b: 0.3 },
];

/* Muted, earthen glazes — kiln-cellar tones rather than neon. */
const GLAZES = [
  { name: 'Celadon', c: '#8fb3a1', hi: '#e6f1ea', lo: '#4c6a5c' },
  { name: 'Terracotta', c: '#b9734f', hi: '#f2d6c0', lo: '#6b3e29' },
  { name: 'Cream', c: '#e2d3bb', hi: '#fffaf0', lo: '#9b8b73' },
  { name: 'Indigo', c: '#5c6b8a', hi: '#d5dcec', lo: '#2c364a' },
  { name: 'Dusty Rose', c: '#c39696', hi: '#f7e4e4', lo: '#7a5656' },
  { name: 'Moss', c: '#7f8a5c', hi: '#e4e8cf', lo: '#474f31' },
];

const bulgeShape = (t: number) => Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), 0.85));

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const particles = new Particles(200);

    let layoutW = 0;
    let layoutH = 0;
    let cx = 0;
    let wheelCy = 0;
    let Rw = 100;
    let maxR = 60;
    let baseY = 0;
    let maxH = 280;
    let minH = 68;
    let H0 = 120;
    let prevMaxH = 0;
    let pad = 14;
    let chipH = 30;
    let resetRect: Rect = { x: 0, y: 0, w: 70, h: 30 };
    let matchRect: Rect = { x: 0, y: 0, w: 110, h: 30 };
    let nextRect: Rect = { x: 0, y: 0, w: 120, h: 34 };
    let swR = 13;
    let swY = 0;
    let swatches: { x: number; y: number }[] = [];

    // clay parameters
    let H = 0;
    let targetH = 0;
    let b = 0;
    let targetB = 0;
    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let startH = 0;
    let startB = 0;
    let lastSquishAt = -10;

    let goalIdx = 0;
    let glazed = false;
    let glazeIdx = 0;
    let glazeAmt = 0;
    let glazePop = 0;
    let holdT = 0;
    let shapesDone = 0;
    let resetPop = 0;
    let lastProgress = -1;

    let wheelAngle = 0;
    let wheelSpeed = 2.5;
    let sparkT = 0;
    let time = 0;
    let best = storage.get<number>('pottery-wheel:best', 0);

    const speckles: { t: number; a: number; s: number; tone: number }[] = [];
    for (let i = 0; i < 36; i++) {
      speckles.push({ t: rand(0.05, 0.96), a: rand(0, TAU), s: rand(0.018, 0.05), tone: Math.random() < 0.5 ? 1 : -1 });
    }

    api.setProgress(0);
    api.setScore('Shaped', 0, best > 0 ? best : undefined);

    function layout(w: number, h: number) {
      const keepFrac = prevMaxH > 0 ? H / prevMaxH : 0.42;
      layoutW = w;
      layoutH = h;
      const m = Math.min(w, h);
      cx = w / 2;
      wheelCy = h * 0.72;
      Rw = clamp(Math.min(w * 0.33, h * 0.21), 54, 170);
      maxR = Rw * 0.62;
      baseY = wheelCy - Rw * 0.03;
      maxH = Math.min(baseY - h * 0.125, Rw * 3.2);
      minH = maxH * 0.24;
      H0 = maxH * 0.42;
      if (prevMaxH > 0) {
        H = clamp(keepFrac * maxH, minH, maxH);
        targetH = H;
      } else {
        H = H0;
        targetH = H0;
      }
      prevMaxH = maxH;

      // top chips
      pad = clamp(m * 0.035, 8, 18);
      chipH = clamp(m * 0.066, 24, 32);
      const resetW = clamp(m * 0.16, 56, 76);
      const matchW = clamp(m * 0.26, 88, 126);
      resetRect = { x: pad, y: pad, w: resetW, h: chipH };
      matchRect = { x: w - pad - matchW, y: pad, w: matchW, h: chipH };

      // bottom chips (glaze stage)
      swR = clamp(m * 0.03, 10, 15);
      const swGap = swR * 0.9;
      const total = GLAZES.length * swR * 2 + (GLAZES.length - 1) * swGap;
      const startX = cx - total / 2 + swR;
      swY = h - clamp(m * 0.115, 46, 68);
      swatches = GLAZES.map((_, i) => ({ x: startX + i * (swR * 2 + swGap), y: swY }));
      const nextW = clamp(m * 0.24, 94, 132);
      const nextH = clamp(m * 0.07, 28, 36);
      const nextCy = h - clamp(m * 0.04, 15, 26);
      nextRect = { x: cx - nextW / 2, y: nextCy - nextH / 2, w: nextW, h: nextH };
    }

    function inRect(x: number, y: number, r: Rect) {
      return x >= r.x - 4 && x <= r.x + r.w + 4 && y >= r.y - 4 && y <= r.y + r.h + 4;
    }

    function baseRadiusFor(hh: number) {
      return clamp(R0 * Math.sqrt(H0 / Math.max(1, hh)), 0.34, 1.14);
    }

    function clayRadii(): number[] {
      const Rb = baseRadiusFor(H);
      const out: number[] = [];
      for (let i = 0; i < K; i++) {
        const t = i / (K - 1);
        out.push(maxR * Math.max(0.07, Rb * (1 - TAPER * t + b * bulgeShape(t))));
      }
      return out;
    }

    function radiiAt(radii: number[], t: number) {
      const f = clamp(t, 0, 1) * (K - 1);
      const i0 = Math.floor(f);
      const i1 = Math.min(K - 1, i0 + 1);
      return lerp(radii[i0], radii[i1], f - i0);
    }

    function matchNow(): number {
      const goal = GOALS[goalIdx];
      const dh = Math.abs(H / maxH - goal.h);
      const db = Math.abs(b - goal.b);
      return clamp(1 - (dh * 0.95 + db * 0.5), 0, 1);
    }

    function traceSilhouette(radii: number[], height: number, by: number) {
      const rTop = radii[K - 1];
      const rBot = radii[0];
      const topY = by - height;
      const ratio = 0.3;
      ctx.beginPath();
      ctx.moveTo(cx - rBot, by);
      // left side, bottom → top
      let px = cx - rBot;
      let py = by;
      for (let i = 1; i < K; i++) {
        const t = i / (K - 1);
        const x = cx - radii[i];
        const y = by - height * t;
        ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
        px = x;
        py = y;
      }
      ctx.lineTo(px, py);
      // top back arc
      ctx.ellipse(cx, topY, rTop, Math.max(2, rTop * ratio), 0, Math.PI, 0, false);
      // right side, top → bottom
      px = cx + rTop;
      py = topY;
      for (let i = K - 2; i >= 0; i--) {
        const t = i / (K - 1);
        const x = cx + radii[i];
        const y = by - height * t;
        ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
        px = x;
        py = y;
      }
      ctx.lineTo(px, py);
      // bottom front arc (right → left through the bottom)
      ctx.ellipse(cx, by, rBot, Math.max(2, rBot * ratio), 0, 0, Math.PI, false);
      ctx.closePath();
    }

    function startGlaze() {
      if (glazed) return;
      glazed = true;
      dragging = false;
      glazeIdx = shapesDone % GLAZES.length;
      shapesDone++;
      glazePop = 1;
      holdT = 0;
      if (shapesDone > best) {
        best = storage.best('pottery-wheel:best', shapesDone);
      }
      api.setScore('Shaped', shapesDone, best > 0 ? best : undefined);
      api.setProgress(null);
      const topY = baseY - H;
      const g = GLAZES[glazeIdx];
      audio.play('chime', { pitch: 1 + (glazeIdx % 3) * 0.06, gain: 0.24 });
      audio.play('bell', { pitch: 1.3, gain: 0.09 });
      const cols = [g.hi, g.c, '#ffffff'];
      const n = api.reducedMotion ? 8 : 24;
      particles.burst(cx, topY, {
        count: n,
        colors: cols,
        speed: maxR * 4.4,
        life: 0.9,
        size: clamp(maxR * 0.09, 2.5, 6.5),
        gravity: maxR * 1.6,
        drag: 0.95,
        shape: 'spark',
      });
      particles.burst(cx, baseY - H * 0.4, {
        count: Math.round(n * 0.6),
        colors: cols,
        speed: maxR * 3.2,
        spread: Math.PI * 0.9,
        angle: -Math.PI / 2,
        life: 0.8,
        size: clamp(maxR * 0.08, 2, 5),
        gravity: maxR * 0.6,
        drag: 0.95,
        shape: 'circle',
      });
    }

    function pickGlaze(i: number) {
      glazeIdx = i;
      glazePop = 1;
      const g = GLAZES[i];
      audio.play('drop', { pitch: 0.82 + i * 0.07, gain: 0.2 });
      audio.play('chime', { pitch: 1.15 + i * 0.05, gain: 0.09 });
      particles.burst(cx, baseY - H, {
        count: api.reducedMotion ? 5 : 14,
        colors: [g.hi, g.c, '#ffffff'],
        speed: maxR * 3.4,
        life: 0.7,
        size: clamp(maxR * 0.08, 2, 5.5),
        gravity: maxR * 1.2,
        drag: 0.95,
        shape: 'spark',
      });
    }

    function resetClay() {
      targetH = H0;
      targetB = 0;
      glazed = false;
      glazeAmt = 0;
      holdT = 0;
      resetPop = 1;
      lastProgress = -1;
      audio.play('click', { pitch: 0.85, gain: 0.09 });
      audio.play('drop', { pitch: 0.5, gain: 0.08 });
    }

    function nextShape() {
      goalIdx = (goalIdx + 1) % GOALS.length;
      glazed = false;
      glazeAmt = 0;
      targetH = H0;
      targetB = 0;
      holdT = 0;
      lastProgress = -1;
      resetPop = 1;
      audio.play('whoosh', { pitch: 1.05, gain: 0.12 });
      audio.play('click', { pitch: 1.1, gain: 0.08 });
    }

    pointer.onDown = (p) => {
      if (inRect(p.x, p.y, resetRect)) {
        resetClay();
        return;
      }
      if (glazed) {
        for (let i = 0; i < swatches.length; i++) {
          if (Math.hypot(p.x - swatches[i].x, p.y - swatches[i].y) <= swR * 1.35) {
            pickGlaze(i);
            return;
          }
        }
        if (inRect(p.x, p.y, nextRect)) nextShape();
        return;
      }
      dragging = true;
      dragStartX = p.x;
      dragStartY = p.y;
      startH = targetH;
      startB = targetB;
      holdT = 0;
      audio.play('click', { pitch: 0.72, gain: 0.05 });
    };

    pointer.onMove = (p) => {
      if (!dragging || !p.down || glazed) return;
      const up = dragStartY - p.y;
      targetH = clamp(startH + up * 1.15, minH, maxH);
      targetB = clamp(startB + (p.x - dragStartX) / (maxR * 2.2), -0.75, 0.75);
      if (time - lastSquishAt > 0.11) {
        lastSquishAt = time;
        audio.play('drop', { pitch: 0.42 + (targetH / maxH) * 0.4 + rand(-0.03, 0.03), gain: 0.06 });
      }
      if (particles.list.length < 44 && Math.abs(p.x - p.px) + Math.abs(p.y - p.py) > 7 && Math.random() < 0.35) {
        const side = Math.random() < 0.5 ? -1 : 1;
        particles.spawn({
          x: cx + side * maxR * rand(0.6, 1.0),
          y: baseY - rand(0.15, 0.85) * H,
          vx: side * rand(20, 70),
          vy: rand(-60, -10),
          max: rand(0.3, 0.55),
          size: rand(1.8, 3.6),
          color: Math.random() < 0.5 ? '#d9a878' : '#b07a4a',
          gravity: maxR * 3,
          drag: 0.96,
          shape: 'circle',
        });
      }
    };

    pointer.onUp = () => {
      if (dragging) dragging = false;
    };

    function drawWheel(pal: ReturnType<typeof P>) {
      const panY = wheelCy + Rw * 0.1;
      // shadow on table
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(cx, panY + Rw * 0.14, Rw * 1.34, Rw * 0.36, 0, 0, TAU);
      ctx.fill();
      // splash pan side
      ctx.fillStyle = pal.dark ? '#1d1a19' : '#6f6257';
      ctx.beginPath();
      ctx.ellipse(cx, panY + Rw * 0.07, Rw * 1.22, Rw * 0.36, 0, 0, TAU);
      ctx.fill();
      // splash pan rim
      const panG = ctx.createLinearGradient(cx - Rw * 1.22, panY - Rw * 0.3, cx + Rw * 1.22, panY + Rw * 0.3);
      panG.addColorStop(0, pal.dark ? '#5b534c' : '#d3c6b6');
      panG.addColorStop(0.5, pal.dark ? '#3a3531' : '#a3947f');
      panG.addColorStop(1, pal.dark ? '#2a2624' : '#7d6f5e');
      ctx.fillStyle = panG;
      ctx.beginPath();
      ctx.ellipse(cx, panY, Rw * 1.22, Rw * 0.36, 0, 0, TAU);
      ctx.fill();
      // basin recess
      ctx.fillStyle = pal.dark ? '#221e1c' : '#87796a';
      ctx.beginPath();
      ctx.ellipse(cx, panY + Rw * 0.012, Rw * 1.1, Rw * 0.31, 0, 0, TAU);
      ctx.fill();

      // wheel side (thickness)
      ctx.fillStyle = pal.dark ? '#22252b' : '#3a3e47';
      ctx.beginPath();
      ctx.ellipse(cx, wheelCy + Rw * 0.07, Rw, Rw * 0.3, 0, 0, TAU);
      ctx.fill();

      // wheel top
      const topG = ctx.createRadialGradient(cx - Rw * 0.3, wheelCy - Rw * 0.08, Rw * 0.08, cx, wheelCy, Rw * 1.05);
      topG.addColorStop(0, pal.dark ? '#8d95a4' : '#aeb6c4');
      topG.addColorStop(0.55, '#6a7180');
      topG.addColorStop(1, '#444a56');
      ctx.fillStyle = topG;
      ctx.beginPath();
      ctx.ellipse(cx, wheelCy, Rw, Rw * 0.3, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(200,210,225,0.35)' : 'rgba(240,244,250,0.65)';
      ctx.lineWidth = Math.max(1.5, Rw * 0.02);
      ctx.stroke();

      // spinning marks, drawn squashed to sit on the disc
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, wheelCy, Rw * 0.98, Rw * 0.29, 0, 0, TAU);
      ctx.clip();
      ctx.translate(cx, wheelCy);
      ctx.scale(1, 0.3);
      for (let k = 0; k < 12; k++) {
        const a = wheelAngle + (k * TAU) / 12;
        const hot = k % 3 === 0;
        ctx.strokeStyle = hot ? hexToRgba('#ffb45e', 0.92) : 'rgba(255,255,255,0.16)';
        ctx.lineWidth = hot ? Rw * 0.085 : Rw * 0.035;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * Rw * 0.26, Math.sin(a) * Rw * 0.26);
        ctx.lineTo(Math.cos(a) * Rw * 0.93, Math.sin(a) * Rw * 0.93);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.24)';
      ctx.lineWidth = Rw * 0.05;
      ctx.beginPath();
      ctx.arc(0, 0, Rw * 0.64, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = Rw * 0.028;
      ctx.beginPath();
      ctx.arc(0, 0, Rw * 0.9, 0, TAU);
      ctx.stroke();
      ctx.restore();

      // hub
      const hubG = ctx.createRadialGradient(cx - Rw * 0.04, wheelCy - Rw * 0.02, 1, cx, wheelCy, Rw * 0.16);
      hubG.addColorStop(0, '#f2f5fa');
      hubG.addColorStop(0.6, '#9aa1ae');
      hubG.addColorStop(1, '#5a606d');
      ctx.fillStyle = hubG;
      ctx.beginPath();
      ctx.ellipse(cx, wheelCy, Rw * 0.16, Rw * 0.05, 0, 0, TAU);
      ctx.fill();
    }

    function drawTarget(pal: ReturnType<typeof P>) {
      const goal = GOALS[goalIdx];
      const gh = goal.h * maxH;
      const RbG = baseRadiusFor(gh);
      const gr: number[] = [];
      for (let i = 0; i < K; i++) {
        const t = i / (K - 1);
        gr.push(maxR * Math.max(0.07, RbG * (1 - TAPER * t + goal.b * bulgeShape(t))));
      }
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (glazed) {
        ctx.strokeStyle = 'rgba(255,214,102,0.95)';
        ctx.shadowColor = 'rgba(255,214,102,0.8)';
        ctx.shadowBlur = maxR * 0.22;
      } else {
        ctx.strokeStyle = pal.dark ? 'rgba(255,226,186,0.8)' : 'rgba(116,70,32,0.72)';
        ctx.setLineDash([Math.max(5, maxR * 0.17), Math.max(4, maxR * 0.12)]);
        ctx.lineDashOffset = -time * 26;
      }
      ctx.lineWidth = Math.max(1.8, maxR * 0.05);
      traceSilhouette(gr, gh, baseY);
      ctx.stroke();
      ctx.restore();
    }

    function drawClay(pal: ReturnType<typeof P>, radii: number[]) {
      const rBot = radii[0];
      const rTop = radii[K - 1];
      const topY = baseY - H;
      const rMaxNow = Math.max(...radii);

      // contact shadow on the wheel
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(cx, baseY + rBot * 0.1, rBot * 1.08, Math.max(3, rBot * 0.3), 0, 0, TAU);
      ctx.fill();

      // raw clay body
      traceSilhouette(radii, H, baseY);
      const g = ctx.createLinearGradient(cx - rMaxNow, 0, cx + rMaxNow, 0);
      g.addColorStop(0, '#d7a575');
      g.addColorStop(0.16, '#ecc093');
      g.addColorStop(0.42, '#cf9462');
      g.addColorStop(0.72, '#ad7040');
      g.addColorStop(0.92, '#84502b');
      g.addColorStop(1, '#6a3e20');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,40,20,0.55)';
      ctx.lineWidth = Math.max(1.5, maxR * 0.028);
      ctx.stroke();

      // glossy glaze layer
      if (glazeAmt > 0.001) {
        const gl = GLAZES[glazeIdx];
        traceSilhouette(radii, H, baseY);
        const gg = ctx.createLinearGradient(cx - rMaxNow, 0, cx + rMaxNow, 0);
        gg.addColorStop(0, gl.lo);
        gg.addColorStop(0.14, gl.c);
        gg.addColorStop(0.3, gl.hi);
        gg.addColorStop(0.5, gl.c);
        gg.addColorStop(0.82, gl.lo);
        gg.addColorStop(1, '#1a1024');
        ctx.save();
        ctx.globalAlpha = easeOutCubic(clamp(glazeAmt, 0, 1));
        ctx.fillStyle = gg;
        ctx.fill();
        ctx.restore();
      }

      // shading + grain clipped to the silhouette
      ctx.save();
      traceSilhouette(radii, H, baseY);
      ctx.clip();

      // world-fixed vertical highlight band (wet sheen)
      const hlX = cx - rMaxNow * 0.46;
      const hlW = rMaxNow * 0.42;
      const hl = ctx.createLinearGradient(hlX - hlW, 0, hlX + hlW, 0);
      hl.addColorStop(0, 'rgba(255,255,255,0)');
      hl.addColorStop(0.5, `rgba(255,255,255,${lerp(0.3, 0.62, glazeAmt)})`);
      hl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hl;
      ctx.fillRect(hlX - hlW, topY - rMaxNow, hlW * 2, H + rMaxNow * 2);

      if (glazeAmt > 0.02) {
        const hl2X = cx - rMaxNow * 0.22;
        const hl2 = ctx.createLinearGradient(hl2X - 5, 0, hl2X + 5, 0);
        hl2.addColorStop(0, 'rgba(255,255,255,0)');
        hl2.addColorStop(0.5, `rgba(255,255,255,${0.42 * glazeAmt})`);
        hl2.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = hl2;
        ctx.fillRect(hl2X - 5, topY, 10, H);
      }

      // right-side core shadow
      const shX = cx + rMaxNow * 0.55;
      const sh = ctx.createLinearGradient(shX, 0, cx + rMaxNow * 1.06, 0);
      sh.addColorStop(0, 'rgba(30,12,4,0)');
      sh.addColorStop(1, 'rgba(30,12,4,0.34)');
      ctx.fillStyle = sh;
      ctx.fillRect(cx, topY - 10, rMaxNow * 1.1, H + 20);

      // throwing lines: front arcs whose dash phase spins with the wheel
      for (let i = 1; i <= 7; i++) {
        const tt = i / 8;
        const rr = radiiAt(radii, tt);
        const y = baseY - H * tt;
        ctx.strokeStyle = glazeAmt > 0.5 ? 'rgba(255,255,255,0.16)' : 'rgba(110,62,30,0.26)';
        ctx.lineWidth = Math.max(1, maxR * 0.022);
        const seg = Math.max(3, maxR * 0.32);
        ctx.setLineDash([seg, seg * 1.3]);
        ctx.lineDashOffset = -wheelAngle * rr * 1.15;
        ctx.beginPath();
        ctx.ellipse(cx, y, rr, Math.max(1.5, rr * 0.3), 0, 0, Math.PI, false);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // rotating clay speckles (front-facing only)
      for (const sp of speckles) {
        const a = sp.a + wheelAngle;
        const c = Math.cos(a);
        if (c < 0.06) continue;
        const rr = radiiAt(radii, sp.t);
        const x = cx + Math.sin(a) * rr * 0.96;
        const y = baseY - H * sp.t + c * rr * 0.04;
        ctx.globalAlpha = 0.3 * c;
        ctx.fillStyle = sp.tone > 0 ? '#fff3df' : '#5a3318';
        ctx.beginPath();
        ctx.ellipse(x, y, sp.s * maxR * (0.35 + 0.65 * c), sp.s * maxR * 0.45, 0, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // ---- rim / opening ----
      const ryT = Math.max(2, rTop * 0.3);
      const rimG = ctx.createLinearGradient(cx - rTop, 0, cx + rTop, 0);
      if (glazeAmt > 0.5) {
        const gl = GLAZES[glazeIdx];
        rimG.addColorStop(0, gl.hi);
        rimG.addColorStop(0.5, gl.c);
        rimG.addColorStop(1, gl.lo);
      } else {
        rimG.addColorStop(0, '#eec496');
        rimG.addColorStop(0.5, '#d59c69');
        rimG.addColorStop(1, '#9d6438');
      }
      ctx.fillStyle = rimG;
      ctx.beginPath();
      ctx.ellipse(cx, topY, rTop, ryT, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,40,20,0.5)';
      ctx.lineWidth = Math.max(1.2, maxR * 0.02);
      ctx.stroke();

      const innerR = rTop * 0.72;
      const holeG = ctx.createLinearGradient(cx - innerR, topY, cx + innerR, topY);
      if (glazeAmt > 0.5) {
        const gl = GLAZES[glazeIdx];
        holeG.addColorStop(0, gl.lo);
        holeG.addColorStop(0.6, '#2a1f33');
        holeG.addColorStop(1, gl.lo);
      } else {
        holeG.addColorStop(0, '#6f4526');
        holeG.addColorStop(0.55, '#a97244');
        holeG.addColorStop(1, '#d29a68');
      }
      ctx.fillStyle = holeG;
      ctx.beginPath();
      ctx.ellipse(cx, topY + ryT * 0.12, innerR, Math.max(1.5, ryT * 0.74), 0, 0, TAU);
      ctx.fill();

      // rim highlight arc along the back-left
      ctx.strokeStyle = `rgba(255,255,255,${0.5 + 0.3 * glazeAmt})`;
      ctx.lineWidth = Math.max(1.6, rTop * 0.055);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(cx, topY, rTop * 0.94, ryT * 0.94, 0, Math.PI * 1.05, Math.PI * 1.6);
      ctx.stroke();

      // glaze pop ring
      if (glazePop > 0) {
        ctx.save();
        ctx.globalAlpha = glazePop * 0.8;
        ctx.strokeStyle = '#fff6d8';
        ctx.lineWidth = Math.max(2, maxR * 0.05) * glazePop;
        ctx.beginPath();
        ctx.ellipse(cx, topY, rTop * (1 + (1 - glazePop) * 0.6), ryT * (1 + (1 - glazePop) * 0.9), 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      void pal;
    }

    function pill(x: number, y: number, cw: number, ch: number, label: string, bg: string, border: string, textCol: string, fontPx: number, bold: boolean, scale = 1) {
      ctx.save();
      ctx.translate(x + cw / 2, y + ch / 2);
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      roundRectPath(ctx, -cw / 2 + 1, -ch / 2 + 2.5, cw, ch, ch / 2);
      ctx.fill();
      ctx.fillStyle = bg;
      roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, ch / 2);
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.5;
      roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, ch / 2);
      ctx.stroke();
      ctx.fillStyle = textCol;
      ctx.font = `${bold ? 700 : 600} ${fontPx}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0.5);
      ctx.restore();
    }

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();
      const m = Math.min(w, h);

      // ---------- simulation ----------
      const kf = 1 - Math.exp(-14 * dt);
      H += (targetH - H) * kf;
      b += (targetB - b) * kf;
      wheelSpeed += ((dragging ? 5.4 : 2.5) - wheelSpeed) * (1 - Math.exp(-3 * dt));
      wheelAngle = (wheelAngle + wheelSpeed * dt) % (TAU * 500);
      glazeAmt = clamp(glazeAmt + (glazed ? dt * 3.2 : -dt * 6), 0, 1);
      glazePop = Math.max(0, glazePop - dt * 2.2);
      resetPop = Math.max(0, resetPop - dt * 4);

      const radii = clayRadii();

      let match = 1;
      if (!glazed) {
        match = matchNow();
        if (match >= GLAZE_AT) {
          holdT += dt;
          if (!dragging || holdT > 0.5) startGlaze();
        } else {
          holdT = 0;
        }
        const pm = Math.round(match * 100) / 100;
        if (pm !== lastProgress) {
          lastProgress = pm;
          api.setProgress(pm);
        }
      }

      // glaze sparkles
      if (glazed) {
        sparkT -= dt;
        if (sparkT <= 0) {
          sparkT = 0.07;
          const tt = rand(0.12, 0.98);
          const rr = radiiAt(radii, tt);
          const side = rand(-0.92, 0.92);
          const g = GLAZES[glazeIdx];
          particles.spawn({
            x: cx + rr * side,
            y: baseY - tt * H - rr * 0.08,
            vx: rand(-0.25, 0.25) * maxR,
            vy: -rand(0.5, 1.3) * maxR,
            max: rand(0.45, 0.9),
            size: rand(1.8, 3.8) * (maxR / 60) + 0.8,
            color: Math.random() < 0.35 ? '#ffffff' : g.hi,
            gravity: -maxR * 0.3,
            drag: 0.97,
            shape: Math.random() < 0.5 ? 'spark' : 'circle',
            vr: rand(-6, 6),
          });
        }
      } else {
        sparkT = 0;
      }
      particles.update(dt);

      // ---------- studio backdrop ----------
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (pal.dark) {
        bg.addColorStop(0, '#1d1613');
        bg.addColorStop(0.55, '#2b2019');
        bg.addColorStop(1, '#17110e');
      } else {
        bg.addColorStop(0, '#fbf1e4');
        bg.addColorStop(0.55, '#f3e2cd');
        bg.addColorStop(1, '#e3c9a9');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // soft window light from top-left
      const wx = w * 0.18;
      const wy = h * 0.12;
      const gr = Math.max(w, h) * 0.7;
      const glow = ctx.createRadialGradient(wx, wy, 0, wx, wy, gr);
      glow.addColorStop(0, pal.dark ? 'rgba(255,206,150,0.15)' : 'rgba(255,250,236,0.9)');
      glow.addColorStop(0.5, pal.dark ? 'rgba(255,190,120,0.04)' : 'rgba(255,244,226,0.32)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // table top
      const tableY = wheelCy + Rw * 0.12;
      const tg = ctx.createLinearGradient(0, tableY, 0, h);
      if (pal.dark) {
        tg.addColorStop(0, '#241a13');
        tg.addColorStop(1, '#120c09');
      } else {
        tg.addColorStop(0, '#d8b893');
        tg.addColorStop(1, '#bd9a72');
      }
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(0, tableY + Rw * 0.06);
      ctx.quadraticCurveTo(w * 0.5, tableY - Rw * 0.06, w, tableY + Rw * 0.06);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,220,180,0.08)' : 'rgba(255,250,240,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, tableY + Rw * 0.06);
      ctx.quadraticCurveTo(w * 0.5, tableY - Rw * 0.06, w, tableY + Rw * 0.06);
      ctx.stroke();

      // ---------- wheel, clay, goal outline ----------
      drawWheel(pal);
      drawClay(pal, radii);
      drawTarget(pal);

      // ---------- particles ----------
      particles.draw(ctx);
      ctx.globalAlpha = 1;

      // ---------- HUD: top chips ----------
      const fsChip = Math.round(chipH * 0.46);
      pill(
        resetRect.x,
        resetRect.y,
        resetRect.w,
        resetRect.h,
        'Reset',
        pal.dark ? '#2c231d' : '#ffffff',
        pal.dark ? 'rgba(255,255,255,0.16)' : 'rgba(90,60,30,0.18)',
        pal.text,
        fsChip,
        false,
        1 + resetPop * 0.08,
      );

      // goal label (top centre)
      const fsGoal = Math.round(clamp(m * 0.034, 11, 15));
      ctx.save();
      ctx.fillStyle = pal.muted;
      ctx.font = `600 ${fsGoal}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Goal: ${GOALS[goalIdx].name}`, cx, resetRect.y + chipH / 2);
      ctx.restore();

      // match pill (top-right) with live fill
      const scaleM = glazed ? 1 + glazePop * 0.07 : 1;
      ctx.save();
      ctx.translate(matchRect.x + matchRect.w / 2, matchRect.y + matchRect.h / 2);
      ctx.scale(scaleM, scaleM);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      roundRectPath(ctx, -matchRect.w / 2 + 1, -matchRect.h / 2 + 2.5, matchRect.w, matchRect.h, matchRect.h / 2);
      ctx.fill();
      roundRectPath(ctx, -matchRect.w / 2, -matchRect.h / 2, matchRect.w, matchRect.h, matchRect.h / 2);
      ctx.save();
      ctx.clip();
      ctx.fillStyle = pal.dark ? '#2c231d' : '#ffffff';
      ctx.fillRect(-matchRect.w / 2, -matchRect.h / 2, matchRect.w, matchRect.h);
      ctx.fillStyle = glazed ? 'rgba(255,209,102,0.55)' : hexToRgba(ACCENT, pal.dark ? 0.5 : 0.38);
      ctx.fillRect(-matchRect.w / 2, -matchRect.h / 2, matchRect.w * (glazed ? 1 : match), matchRect.h);
      ctx.restore();
      ctx.strokeStyle = glazed ? 'rgba(255,214,102,0.9)' : match >= GLAZE_AT ? hexToRgba(ACCENT, 0.95) : pal.dark ? 'rgba(255,255,255,0.16)' : 'rgba(90,60,30,0.2)';
      ctx.lineWidth = glazed || match >= GLAZE_AT ? 2 : 1.3;
      roundRectPath(ctx, -matchRect.w / 2, -matchRect.h / 2, matchRect.w, matchRect.h, matchRect.h / 2);
      ctx.stroke();
      ctx.fillStyle = pal.text;
      ctx.font = `700 ${fsChip}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glazed ? 'Glazed ✓' : `Match ${Math.round(match * 100)}%`, 0, 0.5);
      ctx.restore();

      // ---------- HUD: bottom ----------
      if (glazed) {
        // glaze swatches
        for (let i = 0; i < swatches.length; i++) {
          const s = swatches[i];
          const g = GLAZES[i];
          const active = i === glazeIdx;
          const rr = swR * (active ? 1.14 : 0.92);
          ctx.fillStyle = 'rgba(0,0,0,0.24)';
          ctx.beginPath();
          ctx.ellipse(s.x + 1, s.y + rr * 0.34, rr * 0.88, rr * 0.74, 0, 0, TAU);
          ctx.fill();
          const sg = ctx.createRadialGradient(s.x - rr * 0.32, s.y - rr * 0.36, rr * 0.08, s.x, s.y, rr);
          sg.addColorStop(0, g.hi);
          sg.addColorStop(0.35, g.c);
          sg.addColorStop(1, g.lo);
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(s.x, s.y, rr, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.beginPath();
          ctx.ellipse(s.x - rr * 0.32, s.y - rr * 0.4, rr * 0.22, rr * 0.12, -0.6, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = active ? '#ffffff' : 'rgba(0,0,0,0.3)';
          ctx.lineWidth = active ? Math.max(2, swR * 0.16) : 1.2;
          ctx.beginPath();
          ctx.arc(s.x, s.y, rr + (active ? 2.5 : 0), 0, TAU);
          ctx.stroke();
          if (active) {
            const pulse = 0.5 + 0.5 * Math.sin(t * 4);
            ctx.strokeStyle = hexToRgba(g.hi, 0.5 + 0.35 * pulse);
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(s.x, s.y, rr + 5 + pulse * 2, 0, TAU);
            ctx.stroke();
          }
        }
        // Next shape chip
        const nx = nextRect.x;
        const ny = nextRect.y;
        const nw = nextRect.w;
        const nh = nextRect.h;
        const bounce = 0.5 + 0.5 * Math.sin(t * 4.2);
        ctx.save();
        ctx.translate(nx + nw / 2, ny + nh / 2);
        ctx.scale(1 + bounce * 0.03, 1 + bounce * 0.03);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        roundRectPath(ctx, -nw / 2 + 1, -nh / 2 + 3, nw, nh, nh / 2);
        ctx.fill();
        ctx.fillStyle = pal.dark ? '#ffd166' : '#1f1a16';
        roundRectPath(ctx, -nw / 2, -nh / 2, nw, nh, nh / 2);
        ctx.fill();
        ctx.fillStyle = pal.dark ? '#1f1a16' : '#ffe9bd';
        ctx.font = `700 ${Math.round(nh * 0.44)}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Next shape →', 0, 0.5);
        ctx.restore();
      } else {
        // shaping caption
        const cap = 'Drag up / down: height  ·  left / right: curve';
        ctx.save();
        ctx.fillStyle = pal.dark ? 'rgba(255,236,214,0.62)' : 'rgba(74,46,24,0.66)';
        ctx.font = `600 ${Math.round(clamp(m * 0.032, 10.5, 14))}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(cap, cx, h - clamp(m * 0.045, 16, 28));
        ctx.restore();
      }
    });

    api.hint('Drag up or down on the clay to shape it — match the dashed outline');
    return { destroy() {} };
  },
};

export default game;

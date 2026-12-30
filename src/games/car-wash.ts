import type { GameApi, GameModule } from './types';
import { TAU, clamp, lerp, rand, chance, seeded, easeOutCubic, easeOutBack } from '../lib/math';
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

    // offscreen mud mask (drawn over the car, erased with destination-out)
    const mask = document.createElement('canvas');
    const mctx = mask.getContext('2d') as CanvasRenderingContext2D;
    const probeCanvas = document.createElement('canvas');
    const probe = probeCanvas.getContext('2d') as CanvasRenderingContext2D;

    const parts = new Particles(460);
    let sparkles: Twinkle[] = [];
    let shineStars: { x: number; y: number; ph: number; size: number }[] = [];

    // layout
    let W = 0;
    let H = 0;
    let ready = false;
    let carW = 0;
    let carH = 0;
    let carX = 0;
    let carY = 0;
    let u = 1;
    let r = 48;
    let carPath = new Path2D();
    // progress grid over the car bounding box
    let gx = 0;
    let gy = 0;
    let gc = 10;
    let gx0 = 0;
    let gy0 = 0;
    let grid = new Uint8Array(0);
    let total = 0;
    let remaining = 0;
    let lastPct = -1;

    let best = storage.get<number>('car-wash:best', 0);
    let time = 0;
    let startedAt = 0;
    let elapsed = 0;
    let finished = false;
    let shineT = 0;
    let spraying = false;
    let sx = 0;
    let sy = 0;
    let emitT = -1;
    let soundT = -1;

    /* ------------------------------ layout ------------------------------- */
    function layout(w: number, h: number) {
      W = w;
      H = h;
      carW = Math.min(w * 0.84, h * 1.36);
      carH = carW * 0.42;
      u = carW / 100;
      carX = (w - carW) / 2;
      carY = h * 0.53 - carH / 2;
      r = clamp(carH * 0.17, 20, 76);

      const X = (v: number) => carX + v * u;
      const Y = (v: number) => carY + v * u;
      const p = new Path2D();
      // body
      rr(p, X(2), Y(17.5), 96 * u, 15.8 * u, 7 * u);
      // cabin
      p.moveTo(X(19.5), Y(19));
      p.quadraticCurveTo(X(22), Y(10.2), X(29.5), Y(8.5));
      p.quadraticCurveTo(X(42), Y(7.1), X(55), Y(7.2));
      p.quadraticCurveTo(X(63.5), Y(7.5), X(69), Y(12.8));
      p.lineTo(X(75.5), Y(19));
      p.closePath();
      // wheels
      for (const wx of [22, 78]) {
        p.moveTo(X(wx) + 8 * u, Y(32.2));
        p.arc(X(wx), Y(32.2), 8 * u, 0, TAU);
        p.closePath();
      }
      carPath = p;

      probeCanvas.width = Math.max(1, Math.ceil(w));
      probeCanvas.height = Math.max(1, Math.ceil(h));

      buildMask();
      buildGrid();

      const rnd = seeded(77);
      shineStars = [];
      for (let i = 0; i < 12; i++) {
        shineStars.push({
          x: carX + (0.14 + rnd() * 0.72) * carW,
          y: carY + (0.2 + rnd() * 0.56) * carH,
          ph: rnd() * TAU,
          size: clamp(carH * 0.05, 6, 15) * (0.7 + rnd() * 0.6),
        });
      }

      parts.clear();
      sparkles = [];
      startedAt = 0;
      elapsed = 0;
      finished = false;
      shineT = 0;
      spraying = false;
      lastPct = -1;
      emitT = -1;
      soundT = -1;
      sx = w / 2;
      sy = h * 0.5;
      ready = true;
      api.setScore('Cleaned', '0%', best ? `${best.toFixed(1)}s` : undefined);
      api.setProgress(0);
    }

    function buildMask() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      mask.width = Math.max(1, Math.round(W * dpr));
      mask.height = Math.max(1, Math.round(H * dpr));
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.clearRect(0, 0, mask.width, mask.height);
      mctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const x0 = carX - u * 4;
      const y0 = carY - u * 4;
      const ww = carW + u * 8;
      const hh = carH + u * 8;

      // base mud layer
      const g = mctx.createLinearGradient(0, carY, 0, carY + carH);
      g.addColorStop(0, 'rgba(142, 102, 62, 0.97)');
      g.addColorStop(0.45, 'rgba(110, 76, 44, 0.97)');
      g.addColorStop(1, 'rgba(74, 48, 26, 0.98)');
      mctx.fillStyle = g;
      mctx.fillRect(x0, y0, ww, hh);

      const rnd = seeded(9871);
      const cols = ['#7b5630', '#6a4626', '#8b643a', '#5a3a1e', '#94703f', '#4e3219', '#a07a4a'];

      // big muddy blobs
      for (let i = 0; i < 64; i++) {
        mctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
        mctx.globalAlpha = 0.42 + rnd() * 0.48;
        const bx = x0 + rnd() * ww;
        const by = y0 + rnd() * hh;
        const brx = (0.05 + rnd() * 0.14) * carW;
        const bry = brx * (0.45 + rnd() * 0.5);
        mctx.beginPath();
        mctx.ellipse(bx, by, brx, bry, rnd() * 3, 0, TAU);
        mctx.fill();
      }
      // splatter dots
      for (let i = 0; i < 380; i++) {
        mctx.globalAlpha = 0.5 + rnd() * 0.5;
        mctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
        const bx = x0 + rnd() * ww;
        const by = y0 + rnd() * hh;
        const br = (0.25 + rnd() * 1.1) * u;
        mctx.beginPath();
        mctx.arc(bx, by, br, 0, TAU);
        mctx.fill();
      }
      // drips
      mctx.globalAlpha = 0.32;
      mctx.strokeStyle = '#3f2813';
      mctx.lineCap = 'round';
      for (let i = 0; i < 26; i++) {
        mctx.lineWidth = (0.4 + rnd() * 1.3) * u;
        const bx = x0 + rnd() * ww;
        const by = y0 + rnd() * hh * 0.6;
        const len = (0.08 + rnd() * 0.22) * carH;
        mctx.beginPath();
        mctx.moveTo(bx, by);
        mctx.quadraticCurveTo(bx + (rnd() - 0.5) * u * 4, by + len * 0.5, bx + (rnd() - 0.5) * u * 6, by + len);
        mctx.stroke();
      }
      // dried lighter patches
      mctx.globalAlpha = 0.22;
      mctx.fillStyle = '#cfa772';
      for (let i = 0; i < 40; i++) {
        const bx = x0 + rnd() * ww;
        const by = y0 + rnd() * hh;
        const brx = (0.03 + rnd() * 0.09) * carW;
        const bry = brx * (0.3 + rnd() * 0.4);
        mctx.beginPath();
        mctx.ellipse(bx, by, brx, bry, rnd() * 3, 0, TAU);
        mctx.fill();
      }
      mctx.globalAlpha = 1;
    }

    function buildGrid() {
      gc = Math.max(5, carW / 60);
      gx0 = carX;
      gy0 = carY;
      gx = Math.ceil(carW / gc);
      gy = Math.ceil(carH / gc);
      grid = new Uint8Array(gx * gy);
      total = 0;
      for (let j = 0; j < gy; j++) {
        for (let i = 0; i < gx; i++) {
          const cx = gx0 + (i + 0.5) * gc;
          const cy = gy0 + (j + 0.5) * gc;
          if (probe.isPointInPath(carPath, cx, cy)) {
            grid[j * gx + i] = 1;
            total++;
          }
        }
      }
      remaining = total;
    }

    /* ------------------------------ logic -------------------------------- */
    function eraseAt(x: number, y: number, rr0: number) {
      mctx.save();
      mctx.globalCompositeOperation = 'destination-out';
      const g = mctx.createRadialGradient(x, y, rr0 * 0.5, x, y, rr0);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.88, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      mctx.fillStyle = g;
      mctx.beginPath();
      mctx.arc(x, y, rr0, 0, TAU);
      mctx.fill();
      mctx.restore();

      const rr2 = (rr0 * 0.9) * (rr0 * 0.9);
      const i0 = Math.max(0, Math.floor((x - rr0 - gx0) / gc));
      const i1 = Math.min(gx - 1, Math.floor((x + rr0 - gx0) / gc));
      const j0 = Math.max(0, Math.floor((y - rr0 - gy0) / gc));
      const j1 = Math.min(gy - 1, Math.floor((y + rr0 - gy0) / gc));
      let hit = 0;
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const idx = j * gx + i;
          if (!grid[idx]) continue;
          const cx = gx0 + (i + 0.5) * gc;
          const cy = gy0 + (j + 0.5) * gc;
          const dx = cx - x;
          const dy = cy - y;
          if (dx * dx + dy * dy <= rr2) {
            grid[idx] = 0;
            remaining--;
            hit++;
          }
        }
      }
      return hit;
    }

    function emitAt(x: number, y: number, rr0: number, hit: number) {
      const low = api.reducedMotion;
      const drops = ['#c9efff', '#eaf9ff', '#8fdcff', '#ffffff'];
      parts.burst(x, y, {
        count: low ? 2 : 5,
        colors: drops,
        speed: 270,
        spread: 2.2,
        angle: -Math.PI / 2 + rand(-0.6, 0.6),
        life: 0.55,
        size: 3.2,
        gravity: 640,
        drag: 0.96,
      });
      for (let i = 0; i < (low ? 1 : 2); i++) {
        parts.spawn({
          x: x + rand(-rr0 * 0.7, rr0 * 0.7),
          y: y + rand(-rr0 * 0.6, rr0 * 0.5),
          vx: rand(-60, 60),
          vy: rand(-95, -30),
          max: rand(0.5, 0.9),
          size: rand(4, 9),
          color: 'rgba(255,255,255,0.85)',
          gravity: -40,
          drag: 0.94,
        });
      }
      if (hit > 0) {
        const mud = ['#6b4a2b', '#55381f', '#8a653c', '#3f2813'];
        parts.burst(x, y, {
          count: low ? 2 : 5,
          colors: mud,
          speed: 250,
          spread: 2.4,
          angle: -Math.PI / 2 + rand(-0.7, 0.7),
          life: 0.6,
          size: 4.2,
          gravity: 800,
          drag: 0.97,
        });
        if (chance(0.4) && sparkles.length < 26) {
          const a = rand(0, TAU);
          const d = rand(0, rr0 * 0.75);
          sparkles.push({
            x: x + Math.cos(a) * d,
            y: y + Math.sin(a) * d,
            t: 0,
            life: rand(0.35, 0.65),
            size: rand(5, 11),
            rot: rand(0, TAU),
          });
        }
      }
    }

    function finishUp() {
      finished = true;
      elapsed = Math.max(0, time - startedAt);
      shineT = 0;
      audio.play('chime');
      audio.play('success', { gain: 0.16 });
      parts.burst(carX + carW * 0.5, carY + carH * 0.45, {
        count: api.reducedMotion ? 16 : 38,
        colors: ['#ffffff', '#ffe27a', '#9be7ff', '#c7f9ff'],
        speed: 360,
        gravity: 120,
        life: 1.0,
        size: 4,
        shape: 'spark',
      });
      let isBest = false;
      if (!best || elapsed < best) {
        best = Math.round(elapsed * 10) / 10;
        storage.set('car-wash:best', best);
        isBest = true;
      }
      api.setScore('Cleaned', '100%', `${best.toFixed(1)}s`);
      api.setProgress(1);
      api.hint(
        isBest
          ? `Showroom shine in ${elapsed.toFixed(1)}s — new best! Hit Restart for a fresh car`
          : `Showroom shine in ${elapsed.toFixed(1)}s — hit Restart for a fresh car`,
      );
    }

    function updateProgress() {
      const cleaned = total ? (total - remaining) / total : 0;
      const pct = Math.floor(cleaned * 100);
      if (pct !== lastPct) {
        lastPct = pct;
        api.setProgress(cleaned);
        if (!finished) api.setScore('Cleaned', `${pct}%`, best ? `${best.toFixed(1)}s` : undefined);
      }
      if (remaining <= 0 && !finished && startedAt) finishUp();
    }

    function sprayStep(x: number, y: number, rr0: number) {
      sx = x;
      sy = y;
      if (!startedAt) startedAt = time;
      const hit = eraseAt(x, y, rr0);
      updateProgress();
      return hit;
    }

    function sprayFx(hit: number) {
      if (time - emitT > 0.03) {
        emitT = time;
        emitAt(sx, sy, r, hit);
      }
      if (time - soundT > 0.085) {
        soundT = time;
        audio.noise({ freq: 1500 + rand(0, 1100), q: 0.9, gain: 0.075, dur: 0.1, type: 'bandpass' });
        if (chance(0.3)) audio.play('splash', { pitch: rand(1.1, 1.5), gain: 0.06 });
      }
    }

    pointer.onDown = (p) => {
      if (!ready) return;
      spraying = true;
      const hit = sprayStep(p.x, p.y, r);
      sprayFx(hit);
    };
    pointer.onMove = (p) => {
      if (!ready || !p.down) return;
      spraying = true;
      const dist = Math.hypot(p.x - p.px, p.y - p.py);
      const steps = Math.max(1, Math.ceil(dist / Math.max(4, r * 0.35)));
      let hit = 0;
      for (let i = 1; i <= steps; i++) {
        const x = lerp(p.px, p.x, i / steps);
        const y = lerp(p.py, p.y, i / steps);
        hit += sprayStep(x, y, r);
      }
      sprayFx(hit);
    };
    pointer.onUp = () => {
      spraying = false;
    };

    /* ------------------------------- drawing ------------------------------ */
    function drawBay(t: number, dark: boolean) {
      const tile = clamp(Math.min(W, H) * 0.17, 36, 96);
      ctx.strokeStyle = dark ? 'rgba(150, 210, 250, 0.07)' : 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let x = (W % tile) / 2; x < W; x += tile) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, H);
      }
      for (let y = (H % tile) / 2; y < H; y += tile) {
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();

      const floorY = carY + carH * 0.955;
      const fl = ctx.createLinearGradient(0, floorY, 0, H);
      if (dark) {
        fl.addColorStop(0, '#123049');
        fl.addColorStop(1, '#071320');
      } else {
        fl.addColorStop(0, '#93bfdd');
        fl.addColorStop(1, '#6a9bc1');
      }
      ctx.fillStyle = fl;
      ctx.fillRect(0, floorY, W, H - floorY);
      ctx.fillStyle = dark ? 'rgba(160, 220, 255, 0.16)' : 'rgba(255,255,255,0.5)';
      ctx.fillRect(0, floorY - 1.5, W, 3);

      ctx.strokeStyle = dark ? 'rgba(150, 210, 250, 0.08)' : 'rgba(255,255,255,0.26)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 1; i <= 4; i++) {
        const y = floorY + ((H - floorY) * i) / 5;
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
      }
      ctx.stroke();

      // puddles
      ctx.fillStyle = dark ? 'rgba(120, 200, 255, 0.10)' : 'rgba(214, 241, 255, 0.45)';
      ctx.beginPath();
      ctx.ellipse(W * 0.5, floorY + (H - floorY) * 0.42, carW * 0.52, Math.max(4, (H - floorY) * 0.2), 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(W * 0.14, floorY + (H - floorY) * 0.62, carW * 0.12, Math.max(2, (H - floorY) * 0.07), 0, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(W * 0.87, floorY + (H - floorY) * 0.55, carW * 0.1, Math.max(2, (H - floorY) * 0.06), 0, 0, TAU);
      ctx.fill();

      // drifting soap bubbles
      const rnd = seeded(4242);
      const span = H * 0.9;
      for (let i = 0; i < 11; i++) {
        const bx = rnd() * W;
        const speed = 10 + rnd() * 16;
        const by = (((rnd() * span + t * speed) % span) + span) % span - H * 0.1;
        const br = clamp(Math.min(W, H) * (0.012 + rnd() * 0.022), 4, 18);
        const wob = Math.sin(t * 1.3 + i * 1.7) * br * 0.5;
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = dark ? 'rgba(140, 210, 255, 0.10)' : 'rgba(255, 255, 255, 0.2)';
        ctx.strokeStyle = dark ? 'rgba(180, 230, 255, 0.5)' : 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx + wob, by, br, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.78)';
        ctx.beginPath();
        ctx.arc(bx + wob - br * 0.34, by - br * 0.36, br * 0.2, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawCar() {
      ctx.save();
      ctx.translate(carX, carY);
      ctx.scale(u, u);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // ground shadow
      ctx.fillStyle = 'rgba(6, 22, 40, 0.34)';
      ctx.beginPath();
      ctx.ellipse(50, 41.7, 47, 2.5, 0, 0, TAU);
      ctx.fill();

      const paint = ctx.createLinearGradient(0, 7, 0, 34);
      paint.addColorStop(0, '#ff7d7d');
      paint.addColorStop(0.32, '#f04a58');
      paint.addColorStop(0.72, '#cf2140');
      paint.addColorStop(1, '#8d1128');

      // cabin
      ctx.fillStyle = paint;
      ctx.beginPath();
      ctx.moveTo(19.5, 19);
      ctx.quadraticCurveTo(22, 10.2, 29.5, 8.5);
      ctx.quadraticCurveTo(42, 7.1, 55, 7.2);
      ctx.quadraticCurveTo(63.5, 7.5, 69, 12.8);
      ctx.lineTo(75.5, 19);
      ctx.closePath();
      ctx.fill();

      // body
      ctx.beginPath();
      rr(ctx, 2, 17.5, 96, 15.8, 7);
      ctx.fillStyle = paint;
      ctx.fill();

      // body shading, gloss and wheel wells (clipped to the body)
      ctx.save();
      ctx.beginPath();
      rr(ctx, 2, 17.5, 96, 15.8, 7);
      ctx.clip();
      const shade = ctx.createLinearGradient(0, 23, 0, 33.3);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(1, 'rgba(46, 0, 10, 0.45)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 17, 100, 17);
      ctx.fillStyle = 'rgba(52, 6, 14, 0.5)';
      ctx.fillRect(0, 30.5, 100, 3);
      const gloss = ctx.createLinearGradient(0, 17.5, 0, 23.5);
      gloss.addColorStop(0, 'rgba(255,255,255,0.5)');
      gloss.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gloss;
      ctx.fillRect(0, 17.5, 100, 6);
      ctx.fillStyle = '#1d0a0e';
      for (const wx of [22, 78]) {
        ctx.beginPath();
        ctx.arc(wx, 32.2, 9.6, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // glass
      const glass = ctx.createLinearGradient(0, 9, 0, 18.2);
      glass.addColorStop(0, '#e8f7ff');
      glass.addColorStop(0.45, '#a9d4f4');
      glass.addColorStop(1, '#3c6fa3');
      ctx.fillStyle = glass;
      ctx.beginPath();
      ctx.moveTo(24.6, 17.8);
      ctx.lineTo(28.4, 11.2);
      ctx.quadraticCurveTo(28.7, 10.6, 29.5, 10.6);
      ctx.lineTo(37.6, 10.5);
      ctx.lineTo(37.6, 17.8);
      ctx.closePath();
      ctx.moveTo(41.4, 17.8);
      ctx.lineTo(41.4, 10.5);
      ctx.lineTo(55, 10.1);
      ctx.quadraticCurveTo(56, 10.1, 56.8, 11);
      ctx.lineTo(64.8, 17.8);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.moveTo(27.4, 18.6);
      ctx.lineTo(33.4, 9.4);
      ctx.lineTo(36.1, 9.4);
      ctx.lineTo(30.1, 18.6);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(45, 18.6);
      ctx.lineTo(51, 9.4);
      ctx.lineTo(52.7, 9.4);
      ctx.lineTo(46.7, 18.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // outlines
      ctx.strokeStyle = 'rgba(70, 8, 16, 0.5)';
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      ctx.moveTo(19.5, 19);
      ctx.quadraticCurveTo(22, 10.2, 29.5, 8.5);
      ctx.quadraticCurveTo(42, 7.1, 55, 7.2);
      ctx.quadraticCurveTo(63.5, 7.5, 69, 12.8);
      ctx.lineTo(75.5, 19);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(70, 8, 16, 0.55)';
      ctx.beginPath();
      rr(ctx, 2, 17.5, 96, 15.8, 7);
      ctx.stroke();

      // specular streaks
      ctx.strokeStyle = 'rgba(255,255,255,0.62)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(9, 21.4);
      ctx.quadraticCurveTo(30, 19.2, 58, 19.6);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(66, 20.1);
      ctx.quadraticCurveTo(76, 20.2, 86, 20.9);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(32, 9.4);
      ctx.quadraticCurveTo(42, 8.2, 53, 8.3);
      ctx.stroke();

      // door seams + handles
      ctx.strokeStyle = 'rgba(64, 8, 18, 0.45)';
      ctx.lineWidth = 0.45;
      ctx.beginPath();
      ctx.moveTo(40, 18.4);
      ctx.quadraticCurveTo(39.4, 25, 40, 31.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(64.2, 18.6);
      ctx.quadraticCurveTo(63.8, 25, 64.4, 31.3);
      ctx.stroke();
      ctx.fillStyle = '#ffdada';
      ctx.beginPath();
      rr(ctx, 44.4, 21.2, 5, 1.3, 0.65);
      ctx.fill();
      ctx.beginPath();
      rr(ctx, 57.4, 21.2, 5, 1.3, 0.65);
      ctx.fill();

      // lights
      const hl = ctx.createLinearGradient(93.2, 20.4, 93.2, 24.2);
      hl.addColorStop(0, '#fffbe0');
      hl.addColorStop(1, '#ffd35c');
      ctx.fillStyle = hl;
      ctx.beginPath();
      rr(ctx, 93.2, 20.4, 4.4, 3.6, 1.5);
      ctx.fill();
      const tl = ctx.createLinearGradient(2.4, 20.4, 2.4, 24);
      tl.addColorStop(0, '#ffb35c');
      tl.addColorStop(1, '#ff5a1f');
      ctx.fillStyle = tl;
      ctx.beginPath();
      rr(ctx, 2.2, 20.6, 2.8, 3.2, 1.2);
      ctx.fill();

      // bumpers
      const bump = ctx.createLinearGradient(0, 26.8, 0, 31.2);
      bump.addColorStop(0, '#3d4350');
      bump.addColorStop(1, '#1b1f28');
      ctx.fillStyle = bump;
      ctx.beginPath();
      rr(ctx, 0.4, 26.8, 5, 4.2, 1.8);
      ctx.fill();
      ctx.beginPath();
      rr(ctx, 93.4, 26.8, 5.6, 4.2, 1.8);
      ctx.fill();

      // side mirror
      ctx.fillStyle = '#d92b41';
      ctx.beginPath();
      rr(ctx, 65.6, 16.6, 4.6, 2.8, 1.2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      rr(ctx, 66.3, 17, 3.2, 0.8, 0.4);
      ctx.fill();

      // wheels
      for (const wx of [22, 78]) {
        ctx.save();
        ctx.translate(wx, 32.2);
        const tire = ctx.createRadialGradient(-1.6, -1.8, 0.5, 0, 0, 8.4);
        tire.addColorStop(0, '#414654');
        tire.addColorStop(0.6, '#22252e');
        tire.addColorStop(1, '#0e1015');
        ctx.fillStyle = tire;
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.arc(0, 0, 6.9, 0, TAU);
        ctx.stroke();
        const rim = ctx.createLinearGradient(-4, -4, 4, 4);
        rim.addColorStop(0, '#ffffff');
        rim.addColorStop(0.5, '#c7d0dc');
        rim.addColorStop(1, '#7d8799');
        ctx.fillStyle = rim;
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(40, 50, 66, 0.55)';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = '#5b6474';
        ctx.lineWidth = 0.9;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + 0.3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 1.2, Math.sin(a) * 1.2);
          ctx.lineTo(Math.cos(a) * 4.1, Math.sin(a) * 4.1);
          ctx.stroke();
        }
        ctx.fillStyle = '#7b8595';
        ctx.beginPath();
        ctx.arc(0, 0, 1.5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.arc(-0.45, -0.45, 0.5, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawShine(t: number) {
      const cyc = (shineT % 2.4) / 1.2;
      if (cyc <= 1) {
        const p = easeOutCubic(cyc);
        ctx.save();
        ctx.clip(carPath);
        const bx = carX - carW * 0.3 + p * carW * 1.6;
        const bandW = carW * 0.16;
        const g = ctx.createLinearGradient(bx - bandW, 0, bx + bandW, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, 'rgba(255,255,255,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(bx - bandW - carH * 0.4, carY - 10);
        ctx.lineTo(bx + bandW - carH * 0.4, carY - 10);
        ctx.lineTo(bx + bandW + carH * 0.4, carY + carH + 10);
        ctx.lineTo(bx - bandW + carH * 0.4, carY + carH + 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      if (api.reducedMotion) return;
      for (const s of shineStars) {
        const tw = 0.5 + 0.5 * Math.sin(t * 3.1 + s.ph);
        star4(ctx, s.x, s.y, s.size * (0.55 + 0.45 * tw), s.ph, 0.2 + 0.65 * tw, '#ffffff');
      }
    }

    function drawSprayTool(t: number) {
      if (!spraying || !pointer.isDown) return;
      const len = r * 1.5;
      const tx = clamp(sx - len * 0.74, r * 0.5, W - r * 0.5);
      const ty = clamp(sy - len * 0.67, r * 0.5, H - r * 0.5);
      const ja = Math.atan2(sy - ty, sx - tx);
      const jd = Math.hypot(sx - tx, sy - ty) || 1;
      const jx = (sx - tx) / jd;
      const jy = (sy - ty) / jd;
      const px = -jy;
      const py = jx;

      // splash glow at the impact point
      const glow = ctx.createRadialGradient(sx, sy, r * 0.05, sx, sy, r * 1.0);
      glow.addColorStop(0, 'rgba(225, 247, 255, 0.7)');
      glow.addColorStop(0.5, 'rgba(170, 225, 255, 0.25)');
      glow.addColorStop(1, 'rgba(170, 225, 255, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, TAU);
      ctx.fill();

      // water cone
      const g = ctx.createLinearGradient(tx, ty, sx, sy);
      g.addColorStop(0, 'rgba(235, 250, 255, 0.9)');
      g.addColorStop(0.55, 'rgba(180, 230, 255, 0.38)');
      g.addColorStop(1, 'rgba(200, 240, 255, 0.08)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(tx + px * r * 0.07, ty + py * r * 0.07);
      ctx.lineTo(sx + px * r * 0.52 + jx * r * 0.06, sy + py * r * 0.52 + jy * r * 0.06);
      ctx.lineTo(sx - px * r * 0.52 + jx * r * 0.06, sy - py * r * 0.52 + jy * r * 0.06);
      ctx.lineTo(tx - px * r * 0.07, ty - py * r * 0.07);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.beginPath();
      ctx.moveTo(tx + px * r * 0.03, ty + py * r * 0.03);
      ctx.lineTo(sx + px * r * 0.24, sy + py * r * 0.24);
      ctx.lineTo(sx - px * r * 0.24, sy - py * r * 0.24);
      ctx.lineTo(tx - px * r * 0.03, ty - py * r * 0.03);
      ctx.closePath();
      ctx.fill();

      // shimmering streaks
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = Math.max(1.2, r * 0.045);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.55;
      for (let i = 0; i < 4; i++) {
        const off = Math.sin(t * 26 + i * 1.9) * r * 0.36;
        const midX = (tx + sx) / 2 + px * off;
        const midY = (ty + sy) / 2 + py * off;
        const endX = sx + px * off * 0.9 + jx * r * 0.08;
        const endY = sy + py * off * 0.9 + jy * r * 0.08;
        ctx.beginPath();
        ctx.moveTo(tx + px * off * 0.08, ty + py * off * 0.08);
        ctx.quadraticCurveTo(midX, midY, endX, endY);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // impact splash ellipse
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(sx + jx * r * 0.05, sy + jy * r * 0.05, r * 0.46, r * 0.18, ja + Math.PI / 2, 0, TAU);
      ctx.fill();

      // pressure washer gun
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(ja);
      const bl = r * 1.05;
      const bw = r * 0.42;
      // handle
      ctx.save();
      ctx.translate(-bl * 0.62, bw * 0.08);
      ctx.rotate(0.42);
      const hg = ctx.createLinearGradient(0, 0, bw * 0.55, 0);
      hg.addColorStop(0, '#3b4356');
      hg.addColorStop(0.5, '#232938');
      hg.addColorStop(1, '#151923');
      ctx.fillStyle = hg;
      ctx.beginPath();
      rr(ctx, -bw * 0.22, 0, bw * 0.46, bw * 1.55, bw * 0.16);
      ctx.fill();
      ctx.restore();
      // barrel
      const bg = ctx.createLinearGradient(0, -bw * 0.52, 0, bw * 0.52);
      bg.addColorStop(0, '#ffe9a3');
      bg.addColorStop(0.35, '#ffc93c');
      bg.addColorStop(0.75, '#f09a17');
      bg.addColorStop(1, '#b96a0a');
      ctx.fillStyle = bg;
      ctx.beginPath();
      rr(ctx, -bl, -bw * 0.46, bl, bw * 0.92, bw * 0.3);
      ctx.fill();
      ctx.fillStyle = '#243044';
      ctx.beginPath();
      rr(ctx, -bl * 0.94, -bw * 0.46, bw * 0.3, bw * 0.92, bw * 0.1);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      rr(ctx, -bl * 0.86, -bw * 0.32, bl * 0.7, bw * 0.14, bw * 0.07);
      ctx.fill();
      // nozzle tip
      const ng = ctx.createLinearGradient(0, -bw * 0.56, 0, bw * 0.56);
      ng.addColorStop(0, '#d7dee8');
      ng.addColorStop(0.5, '#8b96a8');
      ng.addColorStop(1, '#4a5262');
      ctx.fillStyle = ng;
      ctx.beginPath();
      rr(ctx, -bw * 0.22, -bw * 0.56, bw * 0.42, bw * 1.12, bw * 0.14);
      ctx.fill();
      ctx.restore();
    }

    function drawDone() {
      const k = easeOutBack(clamp(shineT / 0.4, 0, 1));
      const fs = clamp(Math.min(W, H) * 0.07, 20, 38);
      const title = 'SPARKLING CLEAN!';
      const sub = `${elapsed.toFixed(1)}s  ·  Best ${best.toFixed(1)}s`;
      const bh = fs * 1.75;
      const cy = clamp(carY * 0.52, bh * 0.7, H * 0.17);
      ctx.save();
      ctx.translate(W / 2, cy);
      ctx.scale(k, k);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      const tw = ctx.measureText(title).width;
      ctx.font = `600 ${fs * 0.44}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      const sw = ctx.measureText(sub).width;
      const bw = Math.max(tw, sw) + fs * 1.4;
      ctx.fillStyle = 'rgba(8, 22, 38, 0.74)';
      ctx.beginPath();
      rr(ctx, -bw / 2, -bh / 2, bw, bh, bh * 0.3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(160, 230, 255, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      rr(ctx, -bw / 2, -bh / 2, bw, bh, bh * 0.3);
      ctx.stroke();
      ctx.font = `800 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(title, 0, -bh * 0.16);
      ctx.font = `600 ${fs * 0.44}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#9fe4ff';
      ctx.fillText(sub, 0, bh * 0.25);
      ctx.restore();
    }

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== W || h !== H) layout(w, h);
      if (!ready) return;

      // holding the pointer keeps the jet blasting
      if (spraying && pointer.isDown) {
        const hit = sprayStep(sx, sy, r * (0.95 + 0.05 * Math.sin(t * 24)));
        sprayFx(hit);
      } else if (spraying) {
        spraying = false;
      }

      parts.update(dt);
      for (let i = sparkles.length - 1; i >= 0; i--) {
        sparkles[i].t += dt;
        if (sparkles[i].t >= sparkles[i].life) sparkles.splice(i, 1);
      }
      if (finished) shineT += dt;

      const pal = api.palette();
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      if (pal.dark) {
        bg.addColorStop(0, '#0a1a2c');
        bg.addColorStop(0.55, '#12314d');
        bg.addColorStop(1, '#0d2238');
      } else {
        bg.addColorStop(0, '#e9f6ff');
        bg.addColorStop(0.55, '#cbe8fc');
        bg.addColorStop(1, '#b2d8f2');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      const gl = ctx.createRadialGradient(W * 0.5, H * 0.44, 10, W * 0.5, H * 0.45, Math.max(W, H) * 0.62);
      gl.addColorStop(0, pal.dark ? 'rgba(90, 170, 230, 0.28)' : 'rgba(255, 255, 255, 0.65)');
      gl.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gl;
      ctx.fillRect(0, 0, W, H);

      drawBay(t, pal.dark);
      drawCar();

      // mud overlay clipped to the car silhouette
      if (remaining > 0) {
        ctx.save();
        ctx.clip(carPath);
        ctx.drawImage(mask, 0, 0, W, H);
        ctx.restore();
      }

      if (finished) drawShine(t);

      for (const s of sparkles) {
        const k = clamp(s.t / s.life, 0, 1);
        const a = Math.sin(Math.PI * k);
        star4(ctx, s.x, s.y, s.size * (0.5 + 0.7 * a), s.rot + s.t * 2, a, k < 0.4 ? '#ffffff' : '#fff6c9');
      }

      parts.draw(ctx);
      drawSprayTool(t);
      if (finished) drawDone();
    });

    api.hint('Drag across the car to spray off the mud — sound on!');
  },
};

export default game;

import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, TAU, hexToRgba, easeOutCubic } from '../lib/math';
import { Particles } from '../lib/particles';

const N_BALLS = 5;
const G_OVER_L = 25; // pendulum omega0 = 5 rad/s
const AIR_DAMP = 0.16;
const REST_E = 0.985;
const MAX_PULL = 1.0472; // 60 degrees
const SIN60 = 0.866;

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const particles = new Particles(160);

    interface Ball {
      th: number;
      w: number;
      held: boolean;
      x: number;
      y: number;
    }
    interface Flash {
      x: number;
      y: number;
      age: number;
      dur: number;
    }

    let layoutW = 0;
    let layoutH = 0;
    let cx = 0;
    let r = 0;
    let span = 0;
    let L = 0;
    let pivotY = 0;
    let restY = 0;
    let baseY = 0;
    let postX = 0;

    let balls: Ball[] = [];
    let flashes: Flash[] = [];
    let clicks = 0;
    let best = storage.get<number>('newton-cradle:best', 0);
    let dragBall = -1;
    let dragStartX = 0;
    let dragStartBX = 0;
    let dragW = 0;
    let lastMoveT = 0;
    let nowT = 0;
    let lastTickAt = -1;
    let pulse = 0;
    let inited = false;
    let maxPull = MAX_PULL;
    let sinMax = SIN60;

    function pxOf(i: number) {
      return cx + (i - 2) * 2 * r;
    }

    function syncPositions() {
      for (let i = 0; i < N_BALLS; i++) {
        const b = balls[i];
        b.x = pxOf(i) + L * Math.sin(b.th);
        b.y = pivotY + L * Math.cos(b.th);
      }
    }

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      cx = w / 2;
      r = clamp(Math.min(w * 0.062, h * 0.1), 13, 42);
      span = 10 * r;
      L = clamp(Math.min(h * 0.46, span * 1.35), r * 3.2, r * 5.6);
      const total = L + r * 2.65;
      const topY = Math.max(h * 0.05, (h - total) / 2 + h * 0.03);
      pivotY = topY + r * 1.1;
      restY = pivotY + L;
      baseY = restY + r * 1.55;
      postX = span / 2 + r * 1.15;
      maxPull = Math.min(MAX_PULL, Math.asin(clamp((cx - 4 * r - r * 1.12) / L, 0.3, 0.95)));
      sinMax = Math.sin(maxPull);
      if (!inited) {
        inited = true;
        balls = [];
        for (let i = 0; i < N_BALLS; i++) balls.push({ th: 0, w: 0, held: false, x: 0, y: 0 });
      }
      syncPositions();
    }

    function registerClick(i: number, approach: number) {
      clicks++;
      if (clicks > best) best = storage.best('newton-cradle:best', clicks);
      api.setScore('Clicks', clicks, best > 0 ? best : undefined);
      const a = balls[i];
      const b = balls[i + 1];
      const fx = (a.x + b.x) / 2;
      const fy = (a.y + b.y) / 2;
      flashes.push({ x: fx, y: fy, age: 0, dur: 0.32 });
      if (flashes.length > 10) flashes.shift();
      pulse = Math.max(pulse, 0.6);
      const n = api.reducedMotion ? 2 : Math.min(9, 3 + Math.round(approach * 2));
      for (let k = 0; k < n; k++) {
        const ang = rand(-Math.PI, 0) + (k % 2 === 0 ? 0.4 : -0.4);
        particles.spawn({
          x: fx + rand(-r * 0.3, r * 0.3),
          y: fy + rand(-r * 0.4, r * 0.4),
          vx: Math.cos(ang) * rand(r * 1.5, r * 4.2),
          vy: Math.sin(ang) * rand(r * 1.5, r * 4.2),
          max: rand(0.25, 0.5),
          size: rand(1.6, 3.4) * clamp(r / 34, 0.7, 1.4),
          color: k % 3 === 0 ? '#ffffff' : k % 3 === 1 ? '#d9b8ff' : '#af52de',
          gravity: r * 4,
          drag: 0.92,
          shape: k % 2 === 0 ? 'spark' : 'circle',
        });
      }
      if (nowT - lastTickAt > 0.035) {
        lastTickAt = nowT;
        audio.play('tick', {
          pitch: 0.92 + i * 0.11 + rand(-0.03, 0.03),
          gain: clamp(0.05 + approach * 0.028, 0.05, 0.15),
        });
      }
    }

    function resolvePair(i: number) {
      const a = balls[i];
      const b = balls[i + 1];
      if (a.th <= b.th) return;
      const approach = a.w - b.w;
      if (a.held && b.held) return;
      if (a.held) {
        b.th = a.th + 0.0012;
        if (a.w > b.w) b.w = a.w * REST_E;
        if (approach > 0.4) registerClick(i, approach);
        return;
      }
      if (b.held) {
        a.th = b.th - 0.0012;
        if (b.w < a.w) a.w = b.w * REST_E;
        if (approach > 0.4) registerClick(i, approach);
        return;
      }
      const mid = (a.th + b.th) / 2;
      a.th = mid - 0.0006;
      b.th = mid + 0.0006;
      const avg = (a.w + b.w) / 2;
      const rel = ((a.w - b.w) / 2) * REST_E;
      a.w = avg - rel;
      b.w = avg + rel;
      if (approach > 0.35) registerClick(i, approach);
    }

    function stepPhysics(dt: number) {
      const steps = Math.max(1, Math.ceil(dt / 0.008));
      const h = dt / steps;
      for (let s = 0; s < steps; s++) {
        for (let i = 0; i < N_BALLS; i++) {
          const b = balls[i];
          if (b.held) continue;
          b.w += (-G_OVER_L * Math.sin(b.th) - AIR_DAMP * b.w) * h;
          b.th += b.w * h;
          if (Math.abs(b.th) > 1.48) {
            b.th = Math.sign(b.th) * 1.48;
            b.w *= -0.25;
          }
        }
        for (let i = 0; i < N_BALLS - 1; i++) resolvePair(i);
      }
    }

    pointer.onDown = (p) => {
      if (balls.length < N_BALLS) return;
      syncPositions();
      const idx = p.x < cx ? 0 : N_BALLS - 1;
      const b = balls[idx];
      dragBall = idx;
      b.held = true;
      dragStartX = p.x;
      dragStartBX = b.x;
      dragW = 0;
      lastMoveT = performance.now();
      pulse = Math.max(pulse, 0.3);
      audio.play('click', { pitch: 1.15, gain: 0.06 });
    };

    pointer.onMove = (p) => {
      if (dragBall < 0) return;
      const b = balls[dragBall];
      const now = performance.now();
      const dtm = clamp((now - lastMoveT) / 1000, 0.006, 0.06);
      lastMoveT = now;
      const want = dragStartBX + (p.x - dragStartX) - pxOf(dragBall);
      const target = clamp(Math.asin(clamp(want / L, -sinMax, sinMax)), -maxPull, maxPull);
      const inst = clamp((target - b.th) / dtm, -5, 5);
      dragW = lerp(dragW, inst, 0.6);
      b.th = target;
      b.w = dragW;
      syncPositions();
    };

    pointer.onUp = (p) => {
      if (dragBall < 0) return;
      const idx = dragBall;
      const b = balls[idx];
      b.held = false;
      dragBall = -1;
      if (!p.moved) {
        // gentle click nudge toward the row
        b.w = idx === 0 ? 1.6 : -1.6;
        pulse = Math.max(pulse, 0.5);
        audio.play('click', { pitch: 0.85, gain: 0.1 });
      } else {
        const age = Math.max(0, (performance.now() - lastMoveT) / 1000);
        const w0 = clamp(dragW * Math.exp(-age / 0.05), -3.6, 3.6);
        b.w = w0;
        if (Math.abs(w0) > 1.1) {
          audio.play('whoosh', { pitch: 1.15, gain: 0.07 });
          const n = api.reducedMotion ? 2 : 5;
          for (let k = 0; k < n; k++) {
            particles.spawn({
              x: b.x + rand(-r * 0.4, r * 0.4),
              y: b.y + rand(-r * 0.4, r * 0.4),
              vx: -Math.sin(b.th) * rand(-1, 1) * r * 2 + rand(-r, r),
              vy: rand(-r * 2.5, -r * 0.5),
              max: rand(0.25, 0.5),
              size: rand(1.6, 3),
              color: k % 2 === 0 ? '#ffffff' : '#d9b8ff',
              gravity: r * 2,
              drag: 0.92,
              shape: 'spark',
            });
          }
        }
      }
      syncPositions();
    };

    function update(dt: number, t: number) {
      nowT = t;
      stepPhysics(dt);
      syncPositions();
      for (let i = flashes.length - 1; i >= 0; i--) {
        flashes[i].age += dt;
        if (flashes[i].age > flashes[i].dur) flashes.splice(i, 1);
      }
      pulse = Math.max(0, pulse - dt * 2.4);
      particles.update(dt);
    }

    function drawFrame(offX: number, offY: number, c0: string, c1: string, alpha: number, knob: string) {
      ctx.save();
      ctx.translate(offX, offY);
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      const metal = ctx.createLinearGradient(0, pivotY - r, 0, baseY + r);
      metal.addColorStop(0, c0);
      metal.addColorStop(0.5, c1);
      metal.addColorStop(1, c0);
      // base bar
      ctx.strokeStyle = metal;
      ctx.lineWidth = r * 0.34;
      ctx.beginPath();
      ctx.moveTo(cx - postX - r * 0.5, baseY);
      ctx.lineTo(cx + postX + r * 0.5, baseY);
      ctx.stroke();
      // posts
      ctx.lineWidth = r * 0.26;
      for (const s of [-1, 1]) {
        const px = cx + s * postX;
        ctx.beginPath();
        ctx.moveTo(px, pivotY);
        ctx.lineTo(px, baseY);
        ctx.stroke();
      }
      // top rail
      ctx.lineWidth = r * 0.24;
      ctx.beginPath();
      ctx.moveTo(cx - postX - r * 0.32, pivotY);
      ctx.lineTo(cx + postX + r * 0.32, pivotY);
      ctx.stroke();
      // joint knobs
      ctx.fillStyle = knob;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + s * postX, pivotY, r * 0.2, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + s * (postX + r * 0.5), baseY, r * 0.2, 0, TAU);
        ctx.fill();
      }
      // rail sheen
      ctx.strokeStyle = 'rgba(255,255,255,0.42)';
      ctx.lineWidth = r * 0.05;
      ctx.beginPath();
      ctx.moveTo(cx - postX - r * 0.2, pivotY - r * 0.075);
      ctx.lineTo(cx + postX + r * 0.2, pivotY - r * 0.075);
      ctx.stroke();
      ctx.restore();
    }

    function drawBall(i: number, dark: boolean) {
      const b = balls[i];
      const x = b.x;
      const y = b.y;
      const sp = Math.abs(b.w) * L;
      if (sp > 30) {
        const k0 = clamp(sp / 900, 0, 1);
        for (let k = 3; k >= 1; k--) {
          const gth = b.th - b.w * 0.03 * k;
          const gx = pxOf(i) + L * Math.sin(gth);
          const gy = pivotY + L * Math.cos(gth);
          ctx.fillStyle = dark
            ? `rgba(200,185,255,${Math.max(0, 0.16 - k * 0.035) * (0.4 + k0)})`
            : `rgba(160,80,220,${Math.max(0, 0.14 - k * 0.03) * (0.4 + k0)})`;
          ctx.beginPath();
          ctx.arc(gx, gy, r * (0.98 - k * 0.03), 0, TAU);
          ctx.fill();
        }
      }
      const g = ctx.createRadialGradient(x - r * 0.36, y - r * 0.42, r * 0.06, x, y, r * 1.02);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.26, '#e4e8f3');
      g.addColorStop(0.6, '#9ba4bc');
      g.addColorStop(0.88, '#5a6278');
      g.addColorStop(1, '#3a4056');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      const bl = ctx.createRadialGradient(x + r * 0.16, y + r * 0.62, r * 0.04, x + r * 0.16, y + r * 0.62, r * 0.56);
      bl.addColorStop(0, hexToRgba('#c9a6ff', dark ? 0.55 : 0.42));
      bl.addColorStop(1, 'rgba(201,166,255,0)');
      ctx.fillStyle = bl;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = dark ? 'rgba(16,10,36,0.65)' : 'rgba(34,26,74,0.5)';
      ctx.lineWidth = Math.max(1, r * 0.035);
      ctx.beginPath();
      ctx.arc(x, y, r - ctx.lineWidth * 0.4, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.34, y - r * 0.4, r * 0.24, r * 0.13, -0.62, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(x - r * 0.52, y - r * 0.08, r * 0.055, 0, TAU);
      ctx.fill();
      ctx.fillStyle = dark ? '#d6daf0' : '#8d93b4';
      ctx.beginPath();
      ctx.arc(x, y - r * 0.95, r * 0.12, 0, TAU);
      ctx.fill();
      if (b.held) {
        ctx.strokeStyle = hexToRgba('#d9b8ff', 0.85);
        ctx.lineWidth = Math.max(1.5, r * 0.06);
        ctx.beginPath();
        ctx.arc(x, y, r + r * 0.14, 0, TAU);
        ctx.stroke();
      }
    }

    function draw(t: number) {
      const w = layoutW;
      const h = layoutH;
      const pal = api.palette();
      const dark = pal.dark;
      const ACC = '#af52de';

      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (dark) {
        bg.addColorStop(0, '#120c26');
        bg.addColorStop(0.55, '#1a1136');
        bg.addColorStop(1, '#211642');
      } else {
        bg.addColorStop(0, '#f6f2ff');
        bg.addColorStop(0.55, '#ece5fc');
        bg.addColorStop(1, '#e0d7f7');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const midY = (pivotY + restY) / 2;
      const glow = ctx.createRadialGradient(cx, midY, r * 0.5, cx, midY, Math.max(w, h) * 0.62);
      glow.addColorStop(0, hexToRgba(ACC, dark ? 0.3 : 0.2));
      glow.addColorStop(0.5, hexToRgba(ACC, dark ? 0.1 : 0.07));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      if (pulse > 0.01) {
        const gr = postX + r * 2;
        const pg = ctx.createRadialGradient(cx, restY, r * 0.3, cx, restY, gr);
        pg.addColorStop(0, hexToRgba(ACC, 0.26 * pulse));
        pg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pg;
        ctx.fillRect(cx - gr, restY - gr, gr * 2, gr * 2);
      }

      // table shadow
      const ty = baseY + r * 0.24;
      const sh = ctx.createRadialGradient(cx, ty, r * 0.3, cx, ty, postX * 1.5);
      sh.addColorStop(0, dark ? 'rgba(0,0,0,0.55)' : 'rgba(60,40,110,0.28)');
      sh.addColorStop(0.6, dark ? 'rgba(0,0,0,0.22)' : 'rgba(60,40,110,0.1)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx, ty, postX * 1.5, postX * 0.4, 0, 0, TAU);
      ctx.fill();
      // table glint line
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - postX * 1.3, ty + r * 0.05);
      ctx.lineTo(cx + postX * 1.3, ty + r * 0.05);
      ctx.stroke();

      const frameFront = dark ? ['#e6e9fb', '#787ea6'] : ['#9aa1c2', '#4c5378'];
      const frameBack = dark ? ['#8f95bd', '#474c72'] : ['#b3b9d4', '#7980a2'];
      drawFrame(-r * 0.2, -r * 0.46, frameBack[0], frameBack[1], 0.92, dark ? '#7c82aa' : '#8f95b8');
      drawFrame(0, 0, frameFront[0], frameFront[1], 1, dark ? '#c9cdea' : '#6b7296');

      // V strings
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(226,222,245,0.72)' : 'rgba(58,48,96,0.6)';
      ctx.lineWidth = Math.max(1, r * 0.035);
      ctx.lineCap = 'round';
      for (let i = 0; i < N_BALLS; i++) {
        const b = balls[i];
        const tx = b.x;
        const tby = b.y - r * 0.84;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(tx, tby);
        ctx.lineTo(pxOf(i) - r * 0.2, pivotY - r * 0.46);
        ctx.stroke();
        ctx.globalAlpha = 1;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(tx, tby);
          ctx.lineTo(pxOf(i) + s * r * 0.62, pivotY - r * 0.02);
          ctx.stroke();
        }
      }
      ctx.restore();

      // steel balls
      for (let i = 0; i < N_BALLS; i++) drawBall(i, dark);

      // contact flashes
      for (const f of flashes) {
        const k = clamp(f.age / f.dur, 0, 1);
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.85;
        ctx.strokeStyle = '#f3e8ff';
        ctx.lineWidth = Math.max(1.5, r * 0.07) * (1 - k * 0.6);
        ctx.beginPath();
        ctx.arc(f.x, f.y, r * (0.5 + easeOutCubic(k) * 1.5), 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = (1 - k) * 0.5;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(f.x, f.y, r * 0.28 * (1 - k), 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      particles.draw(ctx);
      ctx.globalAlpha = 1;

      // soft vignette
      const vig = ctx.createRadialGradient(cx, midY, Math.min(w, h) * 0.3, cx, midY, Math.max(w, h) * 0.74);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, dark ? 'rgba(4,0,16,0.5)' : 'rgba(60,30,120,0.14)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    api.onFrame((dt, t) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      update(dt, t);
      draw(t);
    });

    api.setScore('Clicks', 0, best > 0 ? best : undefined);
    api.hint('Drag left or right anywhere to pull an end ball — release to swing');
    api.setProgress(null);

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

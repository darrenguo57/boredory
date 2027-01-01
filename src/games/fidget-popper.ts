import type { GameApi, GameModule } from './types';
import { clamp, easeOutCubic, rand, TAU, roundRectPath, hexToRgba } from '../lib/math';
import { Particles } from '../lib/particles';

const N = 6;
const TOTAL = N * N;
const ROW_HUES = [342, 18, 44, 150, 198, 268]; // pink, coral, gold, mint, sky, violet
const ACCENT = '#ff375f';

interface Dome {
  row: number;
  col: number;
  cx: number;
  cy: number;
  hue: number;
  down: boolean;
  k: number; // 0 = convex, 1 = concave (animated)
  popT: number; // flash-ring timer
  pressT: number; // press-pulse timer
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const particles = new Particles(220);

    const domes: Dome[] = [];
    for (let row = 0; row < N; row++) {
      for (let col = 0; col < N; col++) {
        domes.push({
          row,
          col,
          cx: 0,
          cy: 0,
          hue: ROW_HUES[row] + (col - 2.5) * 1.8,
          down: false,
          k: 0,
          popT: 9,
          pressT: 9,
        });
      }
    }

    let layoutW = 0;
    let layoutH = 0;
    let topPad = 40;
    let bx = 0;
    let by = 0;
    let board = 300;
    let inset = 20;
    let pitch = 50;
    let domeR = 21;
    let timeFs = 20;

    let pressedCount = 0;
    let startedAt = 0;
    let finished = false;
    let finalElapsed = 0;
    let time = 0;
    let bestTime = storage.get<number>('fidget-popper:best', 0);

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      topPad = clamp(h * 0.095, 24, 44);
      const availH = h - topPad;
      board = Math.min(w * 0.86, availH * 0.86);
      bx = (w - board) / 2;
      by = topPad + (availH - board) / 2;
      inset = board * 0.072;
      const inner = board - inset * 2;
      pitch = inner / N;
      domeR = pitch * 0.445;
      timeFs = clamp(Math.min(w, h) * 0.048, 15, 26);
      for (const d of domes) {
        d.cx = bx + inset + (d.col + 0.5) * pitch;
        d.cy = by + inset + (d.row + 0.5) * pitch;
      }
    }

    function updateScore() {
      api.setScore('Popped', `${pressedCount} / ${TOTAL}`, bestTime > 0 ? `${bestTime.toFixed(1)}s` : undefined);
      api.setProgress(startedAt ? (finished ? 1 : pressedCount / TOTAL) : null);
    }

    function spawnPop(d: Dome) {
      const count = api.reducedMotion ? 3 : 7;
      const colors = [`hsl(${d.hue}, 100%, 80%)`, '#ffffff', `hsl(${d.hue}, 95%, 62%)`];
      particles.burst(d.cx, d.cy, {
        count,
        colors,
        speed: pitch * 2.5,
        life: 0.42,
        size: pitch * 0.075,
        gravity: 320,
        drag: 0.94,
        shape: 'circle',
      });
    }

    function spawnConfetti() {
      const colors = ['#ff375f', '#ff9f0a', '#ffd60a', '#30d158', '#64d2ff', '#bf5af2'];
      const count = api.reducedMotion ? 18 : 52;
      for (let i = 0; i < count; i++) {
        particles.spawn({
          x: bx + rand(0.05, 0.95) * board,
          y: by + rand(0, 0.35) * board,
          vx: rand(-70, 70),
          vy: rand(30, 230),
          gravity: 420,
          drag: 0.99,
          max: rand(0.9, 1.5),
          size: pitch * rand(0.08, 0.16),
          color: colors[i % colors.length],
          shape: 'square',
          rot: rand(0, TAU),
          vr: rand(-9, 9),
        });
      }
    }

    function finish() {
      finished = true;
      finalElapsed = Math.max(0, time - startedAt);
      audio.play('success');
      spawnConfetti();
      api.feel.burst('large');
      if (!bestTime || finalElapsed < bestTime) {
        bestTime = Math.round(finalElapsed * 10) / 10;
        storage.set('fidget-popper:best', bestTime);
        api.hint(`New best: ${finalElapsed.toFixed(1)}s — Restart for a fresh board`);
      } else {
        api.hint(`All 36 popped in ${finalElapsed.toFixed(1)}s — Restart for a fresh board`);
      }
      updateScore();
    }

    function pressDome(d: Dome) {
      if (finished || d.down) return;
      d.down = true;
      d.popT = 0;
      d.pressT = 0;
      pressedCount++;
      if (!startedAt) startedAt = time;
      const idx = d.row * N + d.col;
      audio.play('pop', { pitch: 0.82 + (idx / TOTAL) * 0.56 + rand(-0.035, 0.035), gain: 0.32 });
      spawnPop(d);
      updateScore();
      if (pressedCount === TOTAL && !finished) finish();
    }

    function liftDome(d: Dome) {
      if (finished || !d.down) return;
      d.down = false;
      d.popT = 0;
      d.pressT = 0;
      pressedCount--;
      audio.play('drop', { pitch: 0.8 + (d.row / N) * 0.35 + rand(-0.04, 0.04), gain: 0.14 });
      particles.burst(d.cx, d.cy, {
        count: api.reducedMotion ? 2 : 4,
        colors: [`hsl(${d.hue}, 100%, 82%)`, '#ffffff'],
        speed: pitch * 1.5,
        life: 0.3,
        size: pitch * 0.06,
        gravity: 120,
        drag: 0.92,
      });
      updateScore();
    }

    function domeAt(x: number, y: number): Dome | null {
      let best: Dome | null = null;
      let bestD = pitch * 0.62;
      for (const d of domes) {
        const dd = Math.hypot(x - d.cx, y - d.cy);
        if (dd < bestD) {
          bestD = dd;
          best = d;
        }
      }
      return best;
    }

    pointer.onDown = (p) => {
      if (finished) return;
      const d = domeAt(p.x, p.y);
      if (!d) return;
      if (d.down) liftDome(d);
      else pressDome(d);
    };

    pointer.onMove = (p) => {
      if (!p.down || finished) return;
      // sweep: interpolate so fast drags press every dome along the path (never lifts)
      const steps = Math.max(1, Math.ceil(Math.hypot(p.x - p.px, p.y - p.py) / (pitch * 0.35)));
      for (let i = 1; i <= steps; i++) {
        const x = p.px + ((p.x - p.px) * i) / steps;
        const y = p.py + ((p.y - p.py) * i) / steps;
        const d = domeAt(x, y);
        if (d && !d.down) pressDome(d);
        if (finished) break;
      }
    };

    function drawConvex(d: Dome, alpha: number) {
      const r = domeR;
      const h = d.hue;
      ctx.globalAlpha = alpha;
      // contact shadow
      ctx.fillStyle = 'rgba(40, 10, 50, 0.20)';
      ctx.beginPath();
      ctx.ellipse(d.cx + r * 0.07, d.cy + r * 0.2, r * 0.96, r * 0.84, 0, 0, TAU);
      ctx.fill();
      // glossy dome
      const g = ctx.createRadialGradient(d.cx - r * 0.32, d.cy - r * 0.36, r * 0.06, d.cx, d.cy, r * 1.04);
      g.addColorStop(0, `hsl(${h}, 100%, 94%)`);
      g.addColorStop(0.28, `hsl(${h}, 94%, 79%)`);
      g.addColorStop(0.68, `hsl(${h}, 88%, 62%)`);
      g.addColorStop(1, `hsl(${h}, 78%, 46%)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(d.cx, d.cy, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = `hsla(${h}, 70%, 34%, 0.5)`;
      ctx.lineWidth = Math.max(1, r * 0.055);
      ctx.stroke();
      // specular highlights
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(d.cx - r * 0.33, d.cy - r * 0.4, r * 0.3, r * 0.15, -0.62, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(d.cx + r * 0.2, d.cy - r * 0.5, r * 0.07, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawConcave(d: Dome, alpha: number) {
      const r = domeR;
      const h = d.hue;
      const rr = r * 0.88;
      ctx.globalAlpha = alpha;
      // socket rim (the dome has been pushed in)
      ctx.fillStyle = `hsla(${h}, 62%, 24%, 0.46)`;
      ctx.beginPath();
      ctx.arc(d.cx, d.cy, r * 1.05, 0, TAU);
      ctx.fill();
      // inner bowl lit from the bottom-right
      const g = ctx.createRadialGradient(d.cx + rr * 0.34, d.cy + rr * 0.4, rr * 0.05, d.cx, d.cy, rr * 1.06);
      g.addColorStop(0, `hsl(${h}, 84%, 68%)`);
      g.addColorStop(0.4, `hsl(${h}, 76%, 50%)`);
      g.addColorStop(0.8, `hsl(${h}, 68%, 34%)`);
      g.addColorStop(1, `hsl(${h}, 62%, 24%)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(d.cx, d.cy, rr, 0, TAU);
      ctx.fill();
      // top-left inner shadow
      const sh = ctx.createRadialGradient(d.cx - rr * 0.32, d.cy - rr * 0.36, rr * 0.05, d.cx - rr * 0.2, d.cy - rr * 0.24, rr * 1.12);
      sh.addColorStop(0, 'rgba(22, 0, 24, 0.46)');
      sh.addColorStop(0.65, 'rgba(22, 0, 24, 0.1)');
      sh.addColorStop(1, 'rgba(22, 0, 24, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(d.cx, d.cy, rr, 0, TAU);
      ctx.fill();
      // tiny pressed ring
      ctx.strokeStyle = `hsla(${h}, 72%, 18%, 0.42)`;
      ctx.lineWidth = Math.max(1.2, r * 0.085);
      ctx.beginPath();
      ctx.arc(d.cx - r * 0.03, d.cy - r * 0.04, r * 0.38, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.arc(d.cx + r * 0.025, d.cy + r * 0.03, r * 0.43, 0.1, Math.PI * 0.72);
      ctx.stroke();
      // bottom-right rim light
      ctx.strokeStyle = 'rgba(255,255,255,0.38)';
      ctx.lineWidth = Math.max(1.5, r * 0.085);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(d.cx, d.cy, rr * 0.86, Math.PI * 0.12, Math.PI * 0.62);
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.globalAlpha = 1;
    }

    function drawTray(pal: ReturnType<typeof P>) {
      // soft drop shadow
      for (let i = 3; i >= 1; i--) {
        ctx.fillStyle = `rgba(30, 10, 50, ${(pal.dark ? 0.2 : 0.07) * (4 - i) * 0.5})`;
        roundRectPath(ctx, bx - i * 2.5, by + board * 0.04 + i * 3, board + i * 5, board + i * 5, board * 0.14 + i * 3);
        ctx.fill();
      }
      // 3D bottom edge
      roundRectPath(ctx, bx, by + board * 0.032, board, board, board * 0.125);
      ctx.fillStyle = pal.dark ? '#15111f' : '#c7b6e6';
      ctx.fill();
      // tray body
      const tg = ctx.createLinearGradient(bx, by, bx + board, by + board);
      if (pal.dark) {
        tg.addColorStop(0, '#3b3449');
        tg.addColorStop(0.55, '#2b2637');
        tg.addColorStop(1, '#211d2c');
      } else {
        tg.addColorStop(0, '#ffffff');
        tg.addColorStop(0.55, '#f4eefc');
        tg.addColorStop(1, '#e6dbf8');
      }
      roundRectPath(ctx, bx, by, board, board, board * 0.125);
      ctx.fillStyle = tg;
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.09)' : 'rgba(120, 90, 170, 0.28)';
      ctx.lineWidth = Math.max(1.2, board * 0.006);
      ctx.stroke();

      // top gloss band
      ctx.save();
      roundRectPath(ctx, bx, by, board, board, board * 0.125);
      ctx.clip();
      const gloss = ctx.createLinearGradient(0, by, 0, by + board * 0.36);
      gloss.addColorStop(0, pal.dark ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.65)');
      gloss.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gloss;
      ctx.fillRect(bx, by, board, board * 0.36);
      ctx.restore();

      // recessed well where the domes sit
      roundRectPath(ctx, bx + inset * 0.72, by + inset * 0.72, board - inset * 1.44, board - inset * 1.44, board * 0.085);
      ctx.fillStyle = pal.dark ? '#1d1929' : '#f1eafd';
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(0,0,0,0.5)' : 'rgba(110, 80, 170, 0.22)';
      ctx.lineWidth = Math.max(1, board * 0.005);
      ctx.stroke();
    }

    function drawProgressBar(pal: ReturnType<typeof P>) {
      const barH = Math.max(3.5, inset * 0.34);
      const x0 = bx + inset * 0.95;
      const x1 = bx + board - inset * 0.95;
      const bw = x1 - x0;
      const y = by + board - inset * 0.52;
      roundRectPath(ctx, x0, y, bw, barH, barH / 2);
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.1)' : 'rgba(90, 50, 140, 0.12)';
      ctx.fill();
      const ratio = startedAt ? (finished ? 1 : pressedCount / TOTAL) : 0;
      if (ratio > 0) {
        const fw = Math.max(barH, bw * ratio);
        const fg = ctx.createLinearGradient(x0, 0, x1, 0);
        fg.addColorStop(0, '#ff375f');
        fg.addColorStop(0.5, '#ff9f0a');
        fg.addColorStop(1, '#30d158');
        roundRectPath(ctx, x0, y, fw, barH, barH / 2);
        ctx.fillStyle = fg;
        ctx.fill();
      }
    }

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();

      // ---------- background ----------
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (pal.dark) {
        bg.addColorStop(0, '#1a0f18');
        bg.addColorStop(1, '#120b14');
      } else {
        bg.addColorStop(0, '#fff1f5');
        bg.addColorStop(1, '#ffe4ee');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // soft accent glow behind the tray
      const glow = ctx.createRadialGradient(w / 2, h / 2, board * 0.2, w / 2, h / 2, board * 1.25);
      glow.addColorStop(0, hexToRgba(ACCENT, pal.dark ? 0.22 : 0.14));
      glow.addColorStop(1, hexToRgba(ACCENT, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // timer / status text in the top strip
      let label: string;
      let labelStrong = false;
      if (!startedAt) {
        label = 'Tap a dome to start the timer';
      } else if (finished) {
        label = `Cleared in ${finalElapsed.toFixed(1)}s!`;
        labelStrong = true;
      } else {
        label = `${Math.max(0, time - startedAt).toFixed(1)}s`;
        labelStrong = true;
      }
      ctx.save();
      ctx.font = `700 ${timeFs}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = labelStrong ? pal.text : pal.muted;
      ctx.fillText(label, w / 2, topPad * 0.52);
      ctx.restore();

      drawTray(pal);

      // hover ring (mouse only, subtle)
      const hx = pointer.hoverX;
      const hy = pointer.hoverY;
      const hovered = !finished && !pointer.isDown ? domeAt(hx, hy) : null;

      // domes
      for (const d of domes) {
        d.k = clamp(d.k + ((d.down ? 1 : -1) * dt) / 0.07, 0, 1);
        d.popT += dt;
        d.pressT += dt;
        const press = d.pressT < 0.16 ? Math.sin((d.pressT / 0.16) * Math.PI) : 0;
        const sc = 1 - press * 0.05;

        if (hovered === d) {
          ctx.save();
          ctx.globalAlpha = 0.5;
          ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.9)';
          ctx.lineWidth = Math.max(2, domeR * 0.12);
          ctx.beginPath();
          ctx.arc(d.cx, d.cy, domeR * 1.08 + Math.sin(t * 5) * domeR * 0.03, 0, TAU);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        if (press > 0) {
          ctx.translate(d.cx, d.cy);
          ctx.scale(sc, sc);
          ctx.translate(-d.cx, -d.cy);
        }
        if (d.k < 0.995) drawConvex(d, 1 - d.k);
        if (d.k > 0.005) drawConcave(d, d.k);
        ctx.restore();

        // flash ring on toggle
        if (d.popT < 0.3) {
          const q = d.popT / 0.3;
          ctx.save();
          ctx.globalAlpha = (1 - q) * 0.8;
          ctx.strokeStyle = d.down ? '#ffffff' : `hsl(${d.hue}, 100%, 88%)`;
          ctx.lineWidth = domeR * 0.14 * (1 - q) + 1;
          ctx.beginPath();
          ctx.arc(d.cx, d.cy, domeR * (0.92 + easeOutCubic(q) * 0.42), 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
      }

      drawProgressBar(pal);

      particles.update(dt);
      particles.draw(ctx);
      ctx.globalAlpha = 1;
    });

    updateScore();
    api.hint('Click a dome to pop it in — drag across the board to sweep them all down');
  },
};

export default game;

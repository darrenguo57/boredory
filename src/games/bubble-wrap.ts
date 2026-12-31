import type { GameApi, GameModule } from './types';
import { clamp, easeOutCubic, rand, randInt } from '../lib/math';

const COLS = 6;
const ROWS = 8;

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();

    interface Bubble {
      cx: number;
      cy: number;
      r: number;
      popped: boolean;
      t: number; // pop animation timer
      hue: number;
    }
    let bubbles: Bubble[] = [];
    let layoutW = 0;
    let layoutH = 0;
    let poppedCount = 0;
    let startedAt = 0;
    let elapsed = 0;
    let finished = false;
    let time = 0;
    const best = storage.get<number>('bubble-wrap:best', 0);

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      const pad = clamp(Math.min(w, h) * 0.07, 14, 44);
      const gap = clamp(Math.min(w, h) * 0.018, 6, 12);
      const cellW = (w - pad * 2 - gap * (COLS - 1)) / COLS;
      const cellH = (h - pad * 2 - gap * (ROWS - 1)) / ROWS;
      const r = Math.min(cellW, cellH) * 0.5 * 0.92;
      bubbles = [];
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          bubbles.push({
            cx: pad + cellW / 2 + col * (cellW + gap),
            cy: pad + cellH / 2 + row * (cellH + gap),
            r,
            popped: false,
            t: 0,
            hue: 190 + row * 4 + rand(-8, 8),
          });
        }
      }
      poppedCount = 0;
      finished = false;
      startedAt = 0;
      elapsed = 0;
      api.setProgress(null);
      api.setScore('Popped', `0 / ${COLS * ROWS}`, best ? `${best.toFixed(1)}s` : undefined);
    }

    function popAt(x: number, y: number) {
      for (const b of bubbles) {
        if (b.popped) continue;
        if ((x - b.cx) ** 2 + (y - b.cy) ** 2 <= (b.r * 1.12) ** 2) {
          b.popped = true;
          b.t = 0;
          poppedCount++;
          if (!startedAt) startedAt = time;
          audio.play('pop', { pitch: 0.8 + (b.cy / Math.max(1, layoutH)) * 0.7 + rand(-0.05, 0.05) });
          api.feel.haptic(5);
          api.setScore('Popped', `${poppedCount} / ${COLS * ROWS}`, best ? `${best.toFixed(1)}s` : undefined);
          if (poppedCount === bubbles.length && !finished) {
            finished = true;
            elapsed = time - startedAt;
            audio.play('success');
            if (!best || elapsed < best) {
              storage.set('bubble-wrap:best', Math.round(elapsed * 10) / 10);
              api.hint(`New best: ${elapsed.toFixed(1)}s — hit Restart for a fresh sheet`);
            } else {
              api.hint(`Cleared in ${elapsed.toFixed(1)}s — Restart for a fresh sheet`);
            }
          }
        }
      }
    }

    pointer.onDown = (p) => {
      if (finished) return;
      popAt(p.x, p.y);
    };
    pointer.onMove = (p) => {
      if (!p.down || finished) return;
      // interpolate between previous and current point so fast sweeps do not skip bubbles
      const steps = Math.max(1, Math.ceil(Math.hypot(p.x - p.px, p.y - p.py) / 8));
      for (let i = 1; i <= steps; i++) {
        popAt(p.px + ((p.x - p.px) * i) / steps, p.py + ((p.y - p.py) * i) / steps);
      }
    };

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);

      const pal = P();
      // background
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (pal.dark) {
        bg.addColorStop(0, '#0b1420');
        bg.addColorStop(1, '#101a28');
      } else {
        bg.addColorStop(0, '#eaf6ff');
        bg.addColorStop(1, '#dceefc');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      for (const b of bubbles) {
        if (b.popped) {
          b.t += dt;
          const k = clamp(b.t / 0.22, 0, 1);
          // popped dimple: small recessed ring that settles
          ctx.save();
          ctx.globalAlpha = 0.55;
          const gr = ctx.createRadialGradient(b.cx, b.cy, b.r * 0.1, b.cx, b.cy, b.r * 0.86);
          gr.addColorStop(0, pal.dark ? 'rgba(120,170,210,0.20)' : 'rgba(120,175,220,0.35)');
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.arc(b.cx, b.cy, b.r * 0.8, 0, Math.PI * 2);
          ctx.fill();
          // wrinkle ring
          ctx.strokeStyle = pal.dark ? 'rgba(160,200,235,0.28)' : 'rgba(120,160,200,0.35)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(b.cx, b.cy, b.r * (0.55 + 0.1 * (1 - k)), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          // pop flash ring
          if (k < 1) {
            ctx.save();
            ctx.globalAlpha = (1 - k) * 0.8;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.5 * (1 - k) + 0.5;
            ctx.beginPath();
            ctx.arc(b.cx, b.cy, b.r * (1 + easeOutCubic(k) * 0.35), 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          continue;
        }
        // unpopped bubble
        const g = ctx.createRadialGradient(b.cx - b.r * 0.35, b.cy - b.r * 0.4, b.r * 0.1, b.cx, b.cy, b.r);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.25, `hsla(${b.hue}, 95%, 82%, 0.95)`);
        g.addColorStop(0.75, `hsla(${b.hue}, 85%, 68%, 0.92)`);
        g.addColorStop(1, `hsla(${b.hue}, 75%, 58%, 0.95)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.cx, b.cy, b.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // specular highlight
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.ellipse(b.cx - b.r * 0.32, b.cy - b.r * 0.38, b.r * 0.22, b.r * 0.14, -0.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // idle wobble attract: subtle pulse on a random bubble when untouched
      if (!startedAt && bubbles.length) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3);
        const target = bubbles[randInt(0, bubbles.length - 1)];
        if (target && !target.popped) {
          ctx.save();
          ctx.globalAlpha = 0.35 * pulse;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(target.cx, target.cy, target.r + 4 + pulse * 3, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    });

    api.hint('Click or drag over the bubbles — sound on!');
  },
};

export default game;

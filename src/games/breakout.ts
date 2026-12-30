import type { GameApi, GameModule } from './types';
import { clamp, easeOutCubic, hexToRgba, lerp, rand, roundRectPath, seeded, TAU } from '../lib/math';
import { Particles } from '../lib/particles';

const COLS = 9;
const ROWS = 5;
const ROW_COLORS = ['#ff5a6e', '#ff9f0a', '#ffd60a', '#30d158', '#32ade6'];
const ROW_DARK = ['#b81f3a', '#b86200', '#b38a00', '#157a36', '#0b6aa6'];
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

interface Brick {
  c: number;
  r: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'hp1' | 'hp2' | 'steel';
  hp: number;
  alive: boolean;
  flash: number;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  stuck: boolean;
}

interface Power {
  x: number;
  y: number;
  vy: number;
  type: 'wide' | 'multi' | 'slow';
  t: number;
}

interface FloatTxt {
  x: number;
  y: number;
  txt: string;
  col: string;
  t: number;
  max: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;

    let w = 0;
    let h = 0;
    let paddleY = 0;
    let paddleH = 10;
    let paddleW = 120;
    let basePaddleW = 120;
    let paddleX = 0;
    let paddleVx = 0;
    let targetX = 0;
    let ballR = 8;
    let marginX = 0;
    let brickW = 90;
    let brickH = 22;
    let brickGap = 3;
    let bricksTop = 70;
    let cols = COLS;
    let rows = ROWS;

    let bricks: Brick[] = [];
    let balls: Ball[] = [];
    let powers: Power[] = [];
    let floats: FloatTxt[] = [];
    let level = 1;
    let score = 0;
    let lives = 3;
    let state: 'serve' | 'play' | 'clear' | 'over' = 'serve';
    let serveT = 0.45;
    let serveDir = 1;
    let clearT = 0;
    let overT = 0;
    let wideT = 0;
    let slowT = 0;
    let destructible = 1;
    let clearedCount = 0;
    let lastScore = -1;
    let best = storage.get<number>('breakout:best', 0);
    let shake = 0;
    let time = 0;
    let stars: { x: number; y: number; r: number; ph: number }[] = [];
    const parts = new Particles(420);

    /* ------------------------------- layout ------------------------------- */
    function applyLayout(nw: number, nh: number) {
      const oldW = w;
      const oldH = h;
      w = nw;
      h = nh;
      paddleH = clamp(h * 0.028, 8, 16);
      paddleY = h * 0.88;
      basePaddleW = clamp(w * 0.16, 54, 152);
      ballR = clamp(Math.min(w, h) * 0.018, 4.5, 10);
      marginX = w * 0.045;
      brickW = (w - marginX * 2) / cols;
      brickH = clamp(h * 0.045, 12, 34);
      brickGap = clamp(brickW * 0.055, 2, 4.5);
      bricksTop = clamp(h * 0.14, 66, h * 0.3);
      stars = [];
      const sr = seeded(777);
      for (let i = 0; i < 26; i++) stars.push({ x: sr(), y: sr() * 0.8, r: 0.6 + sr() * 1.2, ph: sr() * 6.3 });
      if (oldW > 0 && oldH > 0) {
        paddleX = (paddleX / oldW) * w;
        targetX = (targetX / oldW) * w;
        for (const b of balls) {
          b.x = (b.x / oldW) * w;
          b.y = (b.y / oldH) * h;
        }
        for (const p of powers) {
          p.x = (p.x / oldW) * w;
          p.y = (p.y / oldH) * h;
        }
      } else {
        paddleX = w / 2;
        targetX = w / 2;
      }
      for (const b of bricks) {
        b.x = marginX + b.c * brickW;
        b.y = bricksTop + b.r * brickH;
        b.w = brickW;
        b.h = brickH;
      }
    }

    function targetWidth() {
      return wideT > 0 ? basePaddleW * 1.6 : basePaddleW;
    }

    function baseSpeed() {
      const s = Math.max(0.55 * h, 0.42 * w) * Math.min(1.45, 1 + 0.06 * (level - 1));
      return s;
    }

    function targetSpeed() {
      return baseSpeed() * (slowT > 0 ? 0.74 : 1);
    }

    function updateHud(force = false) {
      if (force || score !== lastScore) {
        lastScore = score;
        api.setScore('Score', score, best > 0 ? best : undefined);
      }
      api.setProgress(destructible > 0 ? clamp(clearedCount / destructible, 0, 1) : 0);
    }

    /* ------------------------------- setup -------------------------------- */
    function buildBricks(lv: number) {
      bricks = [];
      const rnd = seeded(lv * 977 + 13);
      destructible = 0;
      clearedCount = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          let kind: Brick['kind'] = 'hp1';
          const mid = (cols - 1) / 2;
          const center = 1 - Math.abs(c - mid) / mid;
          if (lv === 1) {
            if (r === 0 && c >= 2 && c <= 6) kind = 'hp2';
            else if (r === 1 && (c === 3 || c === 5)) kind = 'hp2';
          } else {
            const p = rnd();
            if (p < 0.2 + 0.05 * Math.min(4, lv) + center * 0.12) kind = 'hp2';
            // steel blocks only on the edges / center so levels stay clearable
            if (lv >= 2) {
              if (lv === 2 && r === 2 && (c === 0 || c === cols - 1)) kind = 'steel';
              else if (lv >= 3 && r === 1 && c >= 2 && c <= 4 && (c === 3 || lv % 2 === 0)) kind = 'steel';
              else if (lv >= 4 && r === 3 && (c === 0 || c === cols - 1)) kind = 'steel';
            }
          }
          const hp = kind === 'hp2' ? 2 : 1;
          if (kind !== 'steel') destructible++;
          bricks.push({ c, r, x: 0, y: 0, w: 0, h: 0, kind, hp, alive: true, flash: 0 });
        }
      }
    }

    function startServe(delay: number) {
      state = 'serve';
      serveT = delay;
      balls = [
        {
          x: paddleX,
          y: paddleY - paddleH / 2 - ballR,
          vx: 0,
          vy: 0,
          r: ballR,
          stuck: true,
        },
      ];
      powers = [];
      wideT = 0;
      slowT = 0;
    }

    function startLevel(lv: number) {
      level = lv;
      buildBricks(lv);
      applyLayout(w || api.stage.width, h || api.stage.height);
      startServe(0.45);
      updateHud(true);
    }

    function resetRun() {
      score = 0;
      lives = 3;
      level = 1;
      floats = [];
      parts.clear();
      shake = 0;
      overT = 0;
      clearT = 0;
      serveDir = 1;
      applyLayout(api.stage.width, api.stage.height);
      startLevel(1);
    }

    function launchStuck() {
      let launched = false;
      const sp = targetSpeed();
      for (const b of balls) {
        if (!b.stuck) continue;
        b.stuck = false;
        const ang = (-60 * Math.PI) / 180;
        b.vx = Math.cos(ang) * sp * serveDir;
        b.vy = Math.sin(ang) * sp;
        launched = true;
      }
      if (launched) {
        serveDir *= -1;
        state = 'play';
        audio.play('boing', { pitch: 1.25, gain: 0.24 });
      }
    }

    /* ------------------------------- effects ------------------------------ */
    function addFloat(x: number, y: number, txt: string, col: string, max = 0.9) {
      floats.push({ x, y, txt, col, t: 0, max });
    }

    function brickColor(b: Brick) {
      if (b.kind === 'steel') return ['#c3ccd8', '#828d9d', '#4a5462'];
      return [ROW_COLORS[b.r % ROW_COLORS.length], ROW_DARK[b.r % ROW_DARK.length], '#ffffff'];
    }

    function breakBrick(b: Brick) {
      b.alive = false;
      const cols3 = brickColor(b);
      parts.burst(b.x + b.w / 2, b.y + b.h / 2, {
        count: 12,
        colors: [cols3[0], cols3[1], cols3[2]],
        speed: Math.max(140, h * 0.42),
        life: 0.65,
        size: Math.max(3, brickH * 0.24),
        gravity: h * 1.5,
        drag: 0.985,
        shape: 'square',
      });
      const pts = 10 * (rows - b.r) * (b.kind === 'hp2' ? 2 : 1);
      score += pts;
      clearedCount++;
      audio.play('pop', { pitch: 0.8 + (rows - b.r) * 0.08, gain: 0.26 });
      audio.play('tick', { pitch: 0.9 + (1 - b.r / rows) * 0.7, gain: 0.14 });
      if (Math.random() < 0.15) spawnPower(b.x + b.w / 2, b.y + b.h / 2);
      checkClear();
    }

    function spawnPower(x: number, y: number) {
      const roll = Math.random();
      const type: Power['type'] = roll < 0.38 ? 'wide' : roll < 0.72 ? 'multi' : 'slow';
      powers.push({ x, y, vy: Math.max(120, h * 0.3), type, t: 0 });
    }

    function checkClear() {
      for (const b of bricks) if (b.alive && b.kind !== 'steel') return;
      if (state === 'clear' || state === 'over') return;
      state = 'clear';
      clearT = 0;
      score += 500;
      if (score > best) {
        best = score;
        storage.set('breakout:best', best);
      }
      audio.play('success');
      api.hint('Level clear! Next wall is faster…');
      updateHud(true);
    }

    function applyPower(p: Power) {
      if (p.type === 'wide') {
        wideT = 12;
        audio.play('chime', { pitch: 0.95 });
        addFloat(paddleX, paddleY - paddleH * 2.6, 'WIDE PADDLE', '#7bf08e', 1.1);
      } else if (p.type === 'multi') {
        const src = balls.find((b) => !b.stuck) ?? balls[0];
        if (src) {
          const sp = Math.max(targetSpeed(), Math.hypot(src.vx, src.vy) || targetSpeed());
          const base = Math.atan2(src.vy, src.vx);
          const extra = Math.min(2, 7 - balls.length);
          for (let i = 0; i < extra; i++) {
            const a = base + (i === 0 ? 0.42 : -0.42);
            balls.push({ x: src.x, y: src.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: src.r, stuck: false });
          }
        }
        audio.play('bell', { pitch: 1.15 });
        addFloat(paddleX, paddleY - paddleH * 2.6, 'MULTI BALL', '#64d2ff', 1.1);
      } else {
        if (slowT <= 0) {
          for (const b of balls) {
            b.vx *= 0.74;
            b.vy *= 0.74;
          }
        }
        slowT = 9;
        audio.play('chime', { pitch: 0.7 });
        addFloat(paddleX, paddleY - paddleH * 2.6, 'SLOW BALL', '#d0a6ff', 1.1);
      }
      updateHud();
    }

    function loseLife() {
      lives--;
      if (lives <= 0) {
        state = 'over';
        overT = 0;
        if (score > best) {
          best = score;
          storage.set('breakout:best', best);
        }
        audio.play('error');
        api.hint('Game over — tap or press Space to play again');
        updateHud(true);
      } else {
        audio.play('error', { pitch: 1.2, gain: 0.14 });
        wideT = Math.min(wideT, 0);
        startServe(0.85);
        updateHud();
      }
    }

    /* ------------------------------- physics ------------------------------ */
    function hitBrick(b: Brick, ball: Ball, nx: number, ny: number) {
      b.flash = 1;
      if (b.kind === 'steel') {
        audio.play('tick', { pitch: 0.7, gain: 0.2 });
        parts.burst(ball.x, ball.y, { count: 4, colors: ['#dfe6ef', '#ffffff'], speed: 120, life: 0.3, size: 2.6, gravity: 200 });
        return;
      }
      b.hp -= 1;
      if (b.hp <= 0) {
        breakBrick(b);
      } else {
        audio.play('tick', { pitch: 0.9 + (rows - b.r) * 0.08, gain: 0.22 });
        parts.burst(ball.x - nx * ball.r, ball.y - ny * ball.r, {
          count: 6,
          colors: ['#ffffff', ROW_COLORS[b.r % ROW_COLORS.length]],
          speed: 130,
          life: 0.35,
          size: 2.8,
          gravity: 300,
        });
        addFloat(b.x + b.w / 2, b.y + b.h, 'crack!', '#ffffff', 0.5);
      }
    }

    function stepBall(ball: Ball, sdt: number) {
      const prevX = ball.x;
      const prevY = ball.y;
      ball.x += ball.vx * sdt;
      ball.y += ball.vy * sdt;
      const r = ball.r;
      // walls
      if (ball.x - r < 0) {
        ball.x = r;
        ball.vx = Math.abs(ball.vx);
        audio.play('tick', { pitch: 1.5, gain: 0.08 });
      } else if (ball.x + r > w) {
        ball.x = w - r;
        ball.vx = -Math.abs(ball.vx);
        audio.play('tick', { pitch: 1.5, gain: 0.08 });
      }
      if (ball.y - r < 0) {
        ball.y = r;
        ball.vy = Math.abs(ball.vy);
        audio.play('tick', { pitch: 1.7, gain: 0.08 });
      }
      // bricks
      for (const b of bricks) {
        if (!b.alive) continue;
        if (ball.x + r < b.x || ball.x - r > b.x + b.w || ball.y + r < b.y || ball.y - r > b.y + b.h) continue;
        const cx = clamp(ball.x, b.x, b.x + b.w);
        const cy = clamp(ball.y, b.y, b.y + b.h);
        const ddx = ball.x - cx;
        const ddy = ball.y - cy;
        if (ddx * ddx + ddy * ddy > r * r) continue;
        let nx = 0;
        let ny = 0;
        if (prevY + r <= b.y + 0.5) ny = -1;
        else if (prevY - r >= b.y + b.h - 0.5) ny = 1;
        else if (prevX + r <= b.x + 0.5) nx = -1;
        else if (prevX - r >= b.x + b.w - 0.5) nx = 1;
        else {
          const ox = r + b.w / 2 - Math.abs(ball.x - (b.x + b.w / 2));
          const oy = r + b.h / 2 - Math.abs(ball.y - (b.y + b.h / 2));
          if (ox < oy) nx = ball.x < b.x + b.w / 2 ? -1 : 1;
          else ny = ball.y < b.y + b.h / 2 ? -1 : 1;
        }
        if (nx !== 0 && ball.vx * nx < 0) {
          ball.vx = -ball.vx;
          ball.x = nx < 0 ? b.x - r : b.x + b.w + r;
          hitBrick(b, ball, nx, 0);
        } else if (ny !== 0 && ball.vy * ny < 0) {
          ball.vy = -ball.vy;
          ball.y = ny < 0 ? b.y - r : b.y + b.h + r;
          hitBrick(b, ball, 0, ny);
        } else {
          // already moving away: just separate
          if (nx !== 0) ball.x = nx < 0 ? b.x - r : b.x + b.w + r;
          else if (ny !== 0) ball.y = ny < 0 ? b.y - r : b.y + b.h + r;
        }
        break;
      }
      // paddle
      const top = paddleY - paddleH / 2;
      if (ball.vy > 0 && ball.y + r >= top && ball.y - r < paddleY + paddleH / 2 && Math.abs(ball.x - paddleX) <= paddleW / 2 + r) {
        const rel = clamp((ball.x - paddleX) / (paddleW / 2), -1, 1);
        let ang = rel * 1.05;
        if (Math.abs(ang) < 0.16) ang = rel >= 0 ? 0.16 : -0.16;
        const sp = targetSpeed();
        ball.vx = Math.sin(ang) * sp + paddleVx * 0.1;
        ball.vy = -Math.cos(ang) * sp;
        ball.y = top - r;
        audio.play('boing', { pitch: 0.95 + Math.abs(rel) * 0.3, gain: 0.26 });
        parts.burst(ball.x, top, { count: 5, colors: ['#64d2ff', '#ffffff', '#0a84ff'], speed: 130, spread: Math.PI * 0.9, angle: -Math.PI / 2, life: 0.35, size: 2.8, gravity: 260 });
      }
      // bottom out
      if (ball.y - r > h + 4) ball.r = -1; // mark for removal
    }

    function step(dt: number) {
      time += dt;
      shake = Math.max(0, shake - dt * 3.4);
      parts.update(dt);
      for (let i = floats.length - 1; i >= 0; i--) {
        const f = floats[i];
        f.t += dt;
        f.y -= h * 0.09 * dt;
        if (f.t >= f.max) floats.splice(i, 1);
      }
      for (const b of bricks) if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 7);

      // paddle follows pointer
      const prevPaddle = paddleX;
      paddleW = lerp(paddleW, targetWidth(), 1 - Math.exp(-10 * dt));
      const wantX = clamp(targetX, paddleW / 2, w - paddleW / 2);
      paddleX = lerp(paddleX, wantX, 1 - Math.exp(-26 * dt));
      paddleVx = dt > 0 ? (paddleX - prevPaddle) / dt : 0;

      if (state === 'clear') {
        clearT += dt;
        if (clearT > 1.6) startLevel(level + 1);
        return;
      }
      if (state === 'over') {
        overT += dt;
        return;
      }
      // power-up timers
      if (wideT > 0) wideT = Math.max(0, wideT - dt);
      if (slowT > 0) {
        slowT = Math.max(0, slowT - dt);
        if (slowT === 0) {
          for (const b of balls) {
            b.vx /= 0.74;
            b.vy /= 0.74;
          }
        }
      }
      // falling capsules
      for (let i = powers.length - 1; i >= 0; i--) {
        const p = powers[i];
        p.t += dt;
        p.y += p.vy * dt;
        const top = paddleY - paddleH / 2;
        if (p.y + 10 >= top - 2 && p.y - 10 <= paddleY + paddleH / 2 && Math.abs(p.x - paddleX) <= paddleW / 2 + 14) {
          applyPower(p);
          parts.burst(p.x, p.y, { count: 10, colors: ['#ffffff', '#7bf08e', '#64d2ff', '#d0a6ff'], speed: 160, life: 0.45, size: 3, gravity: 200 });
          powers.splice(i, 1);
          continue;
        }
        if (p.y - 12 > h) powers.splice(i, 1);
      }

      if (state === 'serve') {
        serveT -= dt;
        for (const b of balls) {
          b.x = paddleX;
          b.y = paddleY - paddleH / 2 - b.r;
        }
        if (serveT <= 0) launchStuck();
        return;
      }

      // play
      const n = clamp(Math.ceil(dt / 0.005), 2, 8);
      const sdt = dt / n;
      for (let s = 0; s < n; s++) {
        for (const b of balls) if (b.r > 0) stepBall(b, sdt);
      }
      // remove lost balls
      let lost = false;
      for (let i = balls.length - 1; i >= 0; i--) {
        if (balls[i].r < 0) {
          balls.splice(i, 1);
          lost = true;
        }
      }
      if (lost && balls.length === 0) {
        audio.play('drop', { pitch: 0.6, gain: 0.22 });
        if (state === 'play') loseLife();
      }
    }

    /* --------------------------------- input ------------------------------ */
    pointer.onHover = (x) => {
      targetX = x;
    };
    pointer.onDown = (p) => {
      targetX = p.x;
      if (state === 'over') {
        if (overT > 0.45) resetRun();
      } else if (state === 'serve' && serveT < 0.42) {
        launchStuck();
      }
    };
    pointer.onMove = (p) => {
      targetX = p.x;
    };
    pointer.onUp = (p) => {
      targetX = p.x;
    };

    /* --------------------------------- draw ------------------------------- */
    function drawBrick(b: Brick) {
      const gap = brickGap;
      const x = b.x + gap / 2;
      const y = b.y + gap / 2;
      const bw = b.w - gap;
      const bh = b.h - gap;
      const rad = Math.min(bw, bh) * 0.22;
      if (b.kind === 'steel') {
        const g = ctx.createLinearGradient(x, y, x, y + bh);
        g.addColorStop(0, '#d5dde8');
        g.addColorStop(0.45, '#8e99a9');
        g.addColorStop(1, '#4a5462');
        roundRectPath(ctx, x, y, bw, bh, rad);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = '#2a323d';
        ctx.lineWidth = Math.max(1.2, brickH * 0.06);
        ctx.stroke();
        // rivets
        ctx.fillStyle = '#39424e';
        const rr = Math.max(1.2, bh * 0.1);
        const inset = Math.min(bw, bh) * 0.24;
        ctx.beginPath();
        ctx.arc(x + inset, y + inset, rr, 0, TAU);
        ctx.arc(x + bw - inset, y + inset, rr, 0, TAU);
        ctx.arc(x + inset, y + bh - inset, rr, 0, TAU);
        ctx.arc(x + bw - inset, y + bh - inset, rr, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillRect(x + bw * 0.18, y + bh * 0.16, bw * 0.64, Math.max(1.2, bh * 0.09));
      } else {
        const col = ROW_COLORS[b.r % ROW_COLORS.length];
        const dark = ROW_DARK[b.r % ROW_DARK.length];
        const g = ctx.createLinearGradient(x, y, x, y + bh);
        g.addColorStop(0, hexToRgba('#ffffff', 0.55));
        g.addColorStop(0.28, col);
        g.addColorStop(1, dark);
        roundRectPath(ctx, x, y, bw, bh, rad);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = hexToRgba('#000000', 0.35);
        ctx.lineWidth = Math.max(1, brickH * 0.05);
        ctx.stroke();
        // glossy top
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        roundRectPath(ctx, x + bw * 0.08, y + bh * 0.1, bw * 0.84, bh * 0.2, bh * 0.1);
        ctx.fill();
        if (b.kind === 'hp2') {
          // silver frame + gem mark
          roundRectPath(ctx, x + bh * 0.12, y + bh * 0.12, bw - bh * 0.24, bh - bh * 0.24, rad * 0.7);
          ctx.strokeStyle = b.hp > 1 ? 'rgba(238,244,252,0.95)' : 'rgba(238,244,252,0.4)';
          ctx.lineWidth = Math.max(1.4, brickH * 0.085);
          ctx.stroke();
          const cxm = x + bw / 2;
          const cym = y + bh / 2;
          const s = bh * 0.17;
          ctx.fillStyle = b.hp > 1 ? '#ffffff' : 'rgba(255,255,255,0.45)';
          ctx.beginPath();
          ctx.moveTo(cxm, cym - s);
          ctx.lineTo(cxm + s * 1.2, cym);
          ctx.lineTo(cxm, cym + s);
          ctx.lineTo(cxm - s * 1.2, cym);
          ctx.closePath();
          ctx.fill();
          if (b.hp <= 1) {
            ctx.strokeStyle = 'rgba(20,20,30,0.65)';
            ctx.lineWidth = Math.max(1, brickH * 0.06);
            ctx.beginPath();
            ctx.moveTo(x + bw * 0.3, y + 1);
            ctx.lineTo(x + bw * 0.42, y + bh * 0.55);
            ctx.lineTo(x + bw * 0.34, y + bh - 1);
            ctx.moveTo(x + bw * 0.68, y + 1);
            ctx.lineTo(x + bw * 0.6, y + bh * 0.5);
            ctx.stroke();
          }
        }
      }
      if (b.flash > 0.02) {
        roundRectPath(ctx, x, y, bw, bh, rad);
        ctx.fillStyle = `rgba(255,255,255,${b.flash * 0.75})`;
        ctx.fill();
      }
    }

    function drawPaddle() {
      const x = paddleX - paddleW / 2;
      const y = paddleY - paddleH / 2;
      const r = paddleH / 2;
      // glow
      const gg = ctx.createLinearGradient(0, y - paddleH * 1.4, 0, y + paddleH);
      gg.addColorStop(0, 'rgba(10,132,255,0)');
      gg.addColorStop(1, wideT > 0 ? 'rgba(48,209,88,0.28)' : 'rgba(10,132,255,0.28)');
      ctx.fillStyle = gg;
      ctx.fillRect(x - paddleH, y - paddleH * 1.4, paddleW + paddleH * 2, paddleH * 2.4);
      const g = ctx.createLinearGradient(0, y, 0, y + paddleH);
      g.addColorStop(0, '#f2f6fb');
      g.addColorStop(0.5, '#c2d0e2');
      g.addColorStop(1, '#7d8fa8');
      roundRectPath(ctx, x, y, paddleW, paddleH, r);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(12,22,38,0.7)';
      ctx.lineWidth = Math.max(1, paddleH * 0.12);
      ctx.stroke();
      // accent stripe
      ctx.fillStyle = wideT > 0 ? '#30d158' : '#0a84ff';
      roundRectPath(ctx, x + paddleW * 0.12, y + paddleH * 0.52, paddleW * 0.76, paddleH * 0.28, paddleH * 0.14);
      ctx.fill();
      // end caps
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(x + paddleH * 0.75, y + paddleH * 0.42, paddleH * 0.16, 0, TAU);
      ctx.arc(x + paddleW - paddleH * 0.75, y + paddleH * 0.42, paddleH * 0.16, 0, TAU);
      ctx.fill();
    }

    function drawBall(x: number, y: number, r: number) {
      const gl = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.6);
      gl.addColorStop(0, 'rgba(120,210,255,0.35)');
      gl.addColorStop(1, 'rgba(120,210,255,0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(x, y, r * 2.6, 0, TAU);
      ctx.fill();
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.15);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.45, '#bfe8ff');
      g.addColorStop(1, '#3fa4f0');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,70,130,0.8)';
      ctx.lineWidth = Math.max(1, r * 0.16);
      ctx.stroke();
    }

    function drawPower(p: Power) {
      const cw = clamp(w * 0.055, 38, 58);
      const ch = clamp(h * 0.03, 15, 22);
      const col = p.type === 'wide' ? '#30d158' : p.type === 'multi' ? '#0a84ff' : '#a45cff';
      const dark = p.type === 'wide' ? '#127a33' : p.type === 'multi' ? '#08428c' : '#5b2a9e';
      const x = p.x - cw / 2;
      const y = p.y - ch / 2;
      // trail glow
      ctx.fillStyle = hexToRgba(col, 0.22);
      roundRectPath(ctx, x - 3, y - 3, cw + 6, ch + 6, ch * 0.6);
      ctx.fill();
      const g = ctx.createLinearGradient(0, y, 0, y + ch);
      g.addColorStop(0, hexToRgba('#ffffff', 0.85));
      g.addColorStop(0.3, col);
      g.addColorStop(1, dark);
      roundRectPath(ctx, x, y, cw, ch, ch / 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // icon
      const cx = p.x;
      const cy = p.y + 0.5;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.8, ch * 0.13);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const s = ch * 0.28;
      if (p.type === 'wide') {
        ctx.beginPath();
        ctx.moveTo(cx - s, cy);
        ctx.lineTo(cx + s, cy);
        ctx.moveTo(cx - s, cy);
        ctx.lineTo(cx - s + s * 0.7, cy - s * 0.6);
        ctx.lineTo(cx - s + s * 0.7, cy + s * 0.6);
        ctx.closePath();
        ctx.moveTo(cx + s, cy);
        ctx.lineTo(cx + s - s * 0.7, cy - s * 0.6);
        ctx.lineTo(cx + s - s * 0.7, cy + s * 0.6);
        ctx.closePath();
        ctx.fill();
      } else if (p.type === 'multi') {
        ctx.beginPath();
        ctx.arc(cx - s * 0.9, cy, s * 0.42, 0, TAU);
        ctx.arc(cx, cy, s * 0.42, 0, TAU);
        ctx.arc(cx + s * 0.9, cy, s * 0.42, 0, TAU);
        ctx.fill();
      } else {
        // clock-ish: circle with a slow hand
        ctx.beginPath();
        ctx.arc(cx, cy, s * 0.85, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.45);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + s * 0.5, cy + s * 0.2);
        ctx.stroke();
      }
    }

    function drawHud() {
      const ph = clamp(h * 0.075, 24, 34);
      const pad = clamp(h * 0.035, 9, 14);
      const fs = Math.round(ph * 0.44);
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${fs}px ${FONT}`;
      const txt = `LEVEL ${level}`;
      const pw = ctx.measureText(txt).width + ph * 0.9;
      const px = (w - pw) / 2;
      roundRectPath(ctx, px, pad, pw, ph, ph / 2);
      ctx.fillStyle = 'rgba(10,16,34,0.62)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(100,210,255,0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#e8f4ff';
      ctx.textAlign = 'center';
      ctx.fillText(txt, w / 2, pad + ph / 2 + 1);

      // lives as mini balls, top right
      const lr = clamp(h * 0.016, 5, 8.5);
      for (let i = 0; i < 3; i++) {
        const lx = w - pad - lr - i * (lr * 2.7);
        const ly = pad + ph * 0.5;
        ctx.beginPath();
        ctx.arc(lx, ly, lr, 0, TAU);
        if (i < lives) {
          const g = ctx.createRadialGradient(lx - lr * 0.3, ly - lr * 0.35, lr * 0.1, lx, ly, lr);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.5, '#ff8a80');
          g.addColorStop(1, '#d92b22');
          ctx.fillStyle = g;
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
      // active power-up chips under the lives
      let cy = pad + ph + 6;
      ctx.textAlign = 'center';
      const chipFs = Math.round(clamp(h * 0.032, 10, 14));
      ctx.font = `800 ${chipFs}px ${FONT}`;
      const chips: { t: string; c: string }[] = [];
      if (wideT > 0) chips.push({ t: `WIDE ${Math.ceil(wideT)}s`, c: '#30d158' });
      if (slowT > 0) chips.push({ t: `SLOW ${Math.ceil(slowT)}s`, c: '#a45cff' });
      for (const ch of chips) {
        const cw = ctx.measureText(ch.t).width + chipFs * 1.3;
        const cx = w - pad - cw;
        roundRectPath(ctx, cx, cy, cw, chipFs * 1.7, chipFs * 0.85);
        ctx.fillStyle = hexToRgba(ch.c, 0.9);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillText(ch.t, cx + cw / 2, cy + chipFs * 0.88);
        cy += chipFs * 2;
      }
    }

    function drawOverlay() {
      if (state !== 'clear' && state !== 'over') return;
      const k = state === 'clear' ? clamp(clearT / 0.2, 0, 1) : easeOutCubic(clamp(overT / 0.3, 0, 1));
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgba(4,8,20,0.55)';
      ctx.fillRect(0, 0, w, h);
      const bw = Math.min(w * 0.78, 430);
      const bh = Math.min(h * 0.36, 150);
      const bx = (w - bw) / 2;
      const by = (h - bh) / 2;
      roundRectPath(ctx, bx, by, bw, bh, Math.min(20, bh * 0.16));
      ctx.fillStyle = 'rgba(12,18,40,0.94)';
      ctx.fill();
      ctx.strokeStyle = state === 'clear' ? 'rgba(48,209,88,0.85)' : 'rgba(255,90,79,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(clamp(bh * 0.28, 16, 32))}px ${FONT}`;
      ctx.fillStyle = state === 'clear' ? '#7bf08e' : '#ff7a6e';
      ctx.fillText(state === 'clear' ? `Level ${level} clear!` : 'Game over', w / 2, by + bh * 0.33);
      ctx.font = `700 ${Math.round(clamp(bh * 0.19, 12, 20))}px ${FONT}`;
      ctx.fillStyle = '#e6ebf5';
      if (state === 'clear') {
        ctx.fillText(`Score ${score}  ·  +500 bonus`, w / 2, by + bh * 0.62);
      } else {
        ctx.fillText(`Score ${score}${score >= best && best > 0 ? '  ·  Best!' : ''}`, w / 2, by + bh * 0.6);
      }
      ctx.font = `600 ${Math.round(clamp(bh * 0.14, 10, 15))}px ${FONT}`;
      ctx.fillStyle = `rgba(255,255,255,${0.62 + 0.38 * Math.sin(time * 5)})`;
      ctx.fillText(state === 'clear' ? 'Next wall incoming…' : 'Tap or press Space to restart', w / 2, by + bh * 0.82);
      ctx.restore();
    }

    function draw(t: number) {
      // background
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#070d20');
      bg.addColorStop(0.55, '#0f1a3c');
      bg.addColorStop(1, '#0a1128');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // soft accent glow at the top and bottom
      const tg = ctx.createLinearGradient(0, 0, 0, h * 0.5);
      tg.addColorStop(0, 'rgba(10,132,255,0.22)');
      tg.addColorStop(1, 'rgba(10,132,255,0)');
      ctx.fillStyle = tg;
      ctx.fillRect(0, 0, w, h * 0.5);
      const bgGlow = ctx.createLinearGradient(0, h * 0.7, 0, h);
      bgGlow.addColorStop(0, 'rgba(100,210,255,0)');
      bgGlow.addColorStop(1, 'rgba(100,210,255,0.12)');
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, h * 0.7, w, h * 0.3);
      // stars
      for (const s of stars) {
        ctx.globalAlpha = 0.25 + 0.35 * Math.sin(t * 1.4 + s.ph);
        ctx.fillStyle = '#d8ecff';
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // side rails
      ctx.fillStyle = 'rgba(100,210,255,0.22)';
      ctx.fillRect(0, 0, 3, h);
      ctx.fillRect(w - 3, 0, 3, h);
      // brick wall backdrop frame
      ctx.strokeStyle = 'rgba(120,200,255,0.1)';
      ctx.lineWidth = 1;
      roundRectPath(ctx, marginX - 6, bricksTop - 6, w - marginX * 2 + 12, rows * brickH + 12, 10);
      ctx.stroke();

      ctx.save();
      if (shake > 0.01 && !api.reducedMotion) {
        const m = shake * shake * 5;
        ctx.translate(Math.sin(t * 61) * m, Math.cos(t * 47) * m);
      }
      for (const b of bricks) if (b.alive) drawBrick(b);
      for (const p of powers) drawPower(p);
      // serve hint: ball sits on the paddle, show a tiny aim arrow
      drawPaddle();
      parts.draw(ctx);
      for (const b of balls) {
        if (b.r > 0) drawBall(b.x, b.y, b.r);
      }
      ctx.restore();

      // floating texts
      for (const f of floats) {
        const k = 1 - f.t / f.max;
        ctx.save();
        ctx.globalAlpha = clamp(k * 1.7, 0, 1);
        ctx.font = `800 ${Math.round(clamp(h * 0.036, 13, 20))}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(6,10,24,0.85)';
        ctx.strokeText(f.txt, f.x, f.y);
        ctx.fillStyle = f.col;
        ctx.fillText(f.txt, f.x, f.y);
        ctx.restore();
      }

      drawHud();
      drawOverlay();
    }

    /* -------------------------------- frame ------------------------------- */
    api.onFrame((dt, t) => {
      const nw = api.stage.width;
      const nh = api.stage.height;
      if (nw !== w || nh !== h) applyLayout(nw, nh);
      if (keys.consume('Space', 'Enter')) {
        if (state === 'over') {
          if (overT > 0.45) resetRun();
        } else if (state === 'serve') {
          launchStuck();
        }
      }
      step(dt);
      draw(t);
    });

    resetRun();
    api.hint('Move your mouse or drag to slide the paddle — keep the ball in play');

    return {
      destroy() {
        parts.clear();
        floats = [];
        bricks = [];
        balls = [];
        powers = [];
      },
    };
  },
};

export default game;

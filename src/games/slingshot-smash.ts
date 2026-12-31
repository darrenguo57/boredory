import type { GameApi, GameModule } from './types';
import { clamp, easeOutCubic, rand, roundRectPath, seeded, TAU } from '../lib/math';
import { Particles } from '../lib/particles';

type BlockKind = 'wood' | 'stone' | 'ice';

interface LevelDef {
  balls: number;
  /** [column, row from ground, kind] */
  boxes: [number, number, BlockKind][];
  /** [column (fractional ok), row of bricks underneath] */
  pigs: [number, number][];
}

const LEVELS: LevelDef[] = [
  {
    balls: 4,
    boxes: [
      [0, 0, 'wood'], [1, 0, 'wood'], [2, 0, 'wood'], [3, 0, 'wood'],
      [0, 1, 'wood'], [2, 1, 'ice'], [3, 1, 'wood'],
      [0, 2, 'wood'], [1, 2, 'wood'], [2, 2, 'wood'], [3, 2, 'wood'],
    ],
    pigs: [
      [1, 1],
      [1.5, 3],
    ],
  },
  {
    balls: 4,
    boxes: [
      [0, 0, 'wood'], [1, 0, 'stone'], [2, 0, 'stone'], [3, 0, 'wood'],
      [0, 1, 'wood'], [2, 1, 'wood'], [3, 1, 'wood'],
      [0, 2, 'stone'], [1, 2, 'wood'], [2, 2, 'wood'], [3, 2, 'stone'],
      [0, 3, 'ice'], [3, 3, 'ice'],
    ],
    pigs: [
      [1, 1],
      [1.5, 3],
      [4, 0],
    ],
  },
  {
    balls: 5,
    boxes: [
      [0, 0, 'wood'], [1, 0, 'wood'], [2, 0, 'wood'], [3, 0, 'wood'],
      [0, 1, 'ice'], [1, 1, 'stone'], [2, 1, 'stone'], [3, 1, 'ice'],
      [1, 2, 'wood'], [2, 2, 'wood'],
      [0, 3, 'wood'], [1, 3, 'wood'], [2, 3, 'wood'], [3, 3, 'wood'],
      [1, 4, 'ice'], [2, 4, 'ice'],
    ],
    pigs: [
      [0, 2],
      [1.5, 4],
      [3, 2],
    ],
  },
];

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  mass: number;
  hp: number;
  kind: BlockKind;
  alive: boolean;
  flash: number;
  seed: number;
  rot: number;
  vr: number;
}

interface Pig {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alive: boolean;
  popT: number;
  seed: number;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  active: boolean;
}

interface FloatTxt {
  x: number;
  y: number;
  txt: string;
  col: string;
  t: number;
  max: number;
}

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const G_N = 3.9;
const SPEED_N = 1.55;

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;

    let w = 0;
    let h = 0;
    let groundY = 0;
    let unit = 1;
    let brickW = 50;
    let brickH = 22;
    let ballR = 14;
    let pigR = 18;
    let restX = 0;
    let restY = 0;
    let x0 = 0;
    let clouds: { x: number; y: number; s: number; sp: number }[] = [];

    let level = 0;
    let state: 'aim' | 'fly' | 'clear' | 'fail' = 'aim';
    let boxes: Box[] = [];
    let pigs: Pig[] = [];
    let ball: Ball = { x: 0, y: 0, vx: 0, vy: 0, r: 14, active: false };
    let ballsLeft = 4;
    let ballsTotal = 4;
    let pigsTotal = 2;
    let aiming = false;
    let pullX = 0;
    let pullY = 0;
    let clearT = 0;
    let failT = 0;
    let settleT = 0;
    let shake = 0;
    let flash = 0;
    let time = 0;
    let score = 0;
    let levelStartScore = 0;
    let bestScore = storage.get<number>('slingshot-smash:best', 0);
    let floats: FloatTxt[] = [];
    const parts = new Particles(420);
    let groundDust: { x: number; y: number; r: number; a: number }[] = [];

    /* ------------------------------- layout ------------------------------- */
    function applyLayout(nw: number, nh: number) {
      w = nw;
      h = nh;
      groundY = h * 0.78;
      unit = clamp(Math.min(w, h) / 496, 0.62, 1.5);
      brickW = w * 0.052;
      brickH = Math.min(w, h) * 0.045;
      ballR = Math.min(w, h) * 0.028;
      pigR = Math.min(w, h) * 0.036;
      x0 = w * 0.635;
      restX = w * 0.2;
      restY = h * 0.68;
      ball.r = ballR;
      clouds = [];
      const rnd = seeded(91);
      for (let i = 0; i < 4; i++) clouds.push({ x: rnd(), y: 0.08 + rnd() * 0.24, s: 0.6 + rnd() * 0.7, sp: 0.006 + rnd() * 0.008 });
      groundDust = [];
      const rnd2 = seeded(55);
      for (let i = 0; i < 26; i++) {
        groundDust.push({ x: rnd2(), y: groundY + 0.008 * h + rnd2() * (h - groundY - 0.02 * h), r: (0.7 + rnd2() * 1.6) * unit, a: 0.08 + rnd2() * 0.12 });
      }
    }

    function colX(c: number) {
      return x0 + (c + 0.5) * brickW;
    }

    function alivePigs() {
      let n = 0;
      for (const p of pigs) if (p.alive) n++;
      return n;
    }

    function updateHud() {
      api.setScore('Level', `${level + 1}/${LEVELS.length}`, bestScore > 0 ? bestScore : undefined);
      api.setProgress((pigsTotal - alivePigs()) / Math.max(1, pigsTotal));
    }

    function updateScoreValue() {
      api.setScore('Level', `${level + 1}/${LEVELS.length} · ${score}`, bestScore > 0 ? bestScore : undefined);
    }

    function setupLevel(idx: number) {
      level = idx;
      applyLayout(api.stage.width, api.stage.height);
      const def = LEVELS[idx % LEVELS.length];
      boxes = def.boxes.map(([c, r, kind], i) => {
        const stone = kind === 'stone';
        const ice = kind === 'ice';
        return {
          x: colX(c),
          y: groundY - (r + 0.5) * brickH,
          w: brickW,
          h: brickH,
          vx: 0,
          vy: 0,
          mass: stone ? 2.2 : ice ? 0.7 : 1,
          hp: stone ? 2 : 1,
          kind,
          alive: true,
          flash: 0,
          seed: i * 53 + 11,
          rot: 0,
          vr: 0,
        };
      });
      pigs = def.pigs.map(([c, r], i) => ({
        x: colX(c),
        y: groundY - r * brickH - pigR - 0.5,
        r: pigR,
        vx: 0,
        vy: 0,
        alive: true,
        popT: 0,
        seed: i * 37 + 5,
      }));
      ballsTotal = def.balls;
      ballsLeft = def.balls;
      pigsTotal = pigs.length;
      ball.active = false;
      ball.vx = 0;
      ball.vy = 0;
      state = 'aim';
      aiming = false;
      pullX = 0;
      pullY = 0;
      clearT = 0;
      failT = 0;
      settleT = 0;
      shake = 0;
      flash = 0;
      floats = [];
      parts.clear();
      levelStartScore = score;
      updateHud();
      updateScoreValue();
    }

    function restartRun() {
      score = 0;
      levelStartScore = 0;
      setupLevel(0);
    }

    /* ------------------------------- actions ------------------------------ */
    function maxPull() {
      return 0.21 * Math.min(w, h);
    }

    function setPull(px: number, py: number) {
      let dx = px - restX;
      let dy = py - restY;
      const len = Math.hypot(dx, dy);
      const mp = maxPull();
      if (len > mp) {
        dx = (dx / len) * mp;
        dy = (dy / len) * mp;
      }
      pullX = dx;
      pullY = dy;
    }

    function launchVel(): { vx: number; vy: number } | null {
      const len = Math.hypot(pullX, pullY);
      if (len < 0.05 * Math.min(w, h)) return null;
      const power = clamp(len / maxPull(), 0.3, 1);
      const nx = -pullX / w;
      const ny = -pullY / h;
      const ang = clamp(Math.atan2(ny, nx), -1.3, 1.3);
      return { vx: SPEED_N * power * Math.cos(ang) * w, vy: SPEED_N * power * Math.sin(ang) * h };
    }

    function addFloat(x: number, y: number, txt: string, col: string, max = 1) {
      floats.push({ x, y, txt, col, t: 0, max });
    }

    function dust(x: number, y: number, n: number, cols: string[] = ['#e8d5b5', '#c9b08a', '#ffffff']) {
      parts.burst(x, y, { count: n, colors: cols, speed: 120 * unit, life: 0.45, size: 3.4 * unit, gravity: 160, spread: Math.PI * 0.9, angle: -Math.PI / 2 });
    }

    function breakBox(b: Box) {
      if (!b.alive) return;
      b.alive = false;
      score += 50;
      const cols =
        b.kind === 'wood'
          ? ['#c98a4b', '#a86a35', '#e0b07a', '#7d4c22']
          : b.kind === 'stone'
            ? ['#b8bfca', '#8a919d', '#e2e6ec', '#6b7280']
            : ['#bfeaff', '#7fd4ff', '#ffffff', '#4fb8ff'];
      parts.burst(b.x, b.y, { count: 14, colors: cols, speed: 240 * unit, life: 0.8, size: 6 * unit, gravity: 1100, drag: 0.985, shape: 'square' });
      audio.play(b.kind === 'ice' ? 'shatter' : 'crack', { pitch: b.kind === 'stone' ? 0.7 : 1.0 + Math.random() * 0.25, gain: 0.28 });
      addFloat(b.x, b.y - brickH * 0.4, '+50', '#ffffff', 0.6);
      updateScoreValue();
    }

    function hitBox(b: Box, impN: number) {
      if (!b.alive) return;
      if (b.kind === 'stone') {
        if (impN <= 0.5) return;
        b.flash = 1;
        b.hp -= 1;
        if (b.hp <= 0) breakBox(b);
        else {
          audio.play('crack', { pitch: 0.75, gain: 0.2 });
          parts.burst(b.x, b.y, { count: 4, colors: ['#c3c9d3', '#8a919d'], speed: 120 * unit, life: 0.5, size: 4 * unit, gravity: 900, shape: 'square' });
        }
        return;
      }
      const thr = b.kind === 'ice' ? 0.34 : 0.42;
      if (impN < thr) return;
      b.flash = 1;
      b.hp -= impN > thr * 2.6 ? 2 : 1;
      if (b.hp <= 0) breakBox(b);
      else audio.play('tick', { pitch: 1.1, gain: 0.16 });
    }

    function popPig(p: Pig) {
      if (!p.alive) return;
      p.alive = false;
      p.popT = 0;
      score += 500;
      audio.play('pop', { pitch: 0.9 + Math.random() * 0.15, gain: 0.4 });
      audio.play('shatter', { pitch: 1.25, gain: 0.12 });
      parts.burst(p.x, p.y, { count: 20, colors: ['#8ee05a', '#5cc93a', '#d8ffb8', '#ffffff', '#2f8f22'], speed: 260 * unit, life: 0.75, size: 5 * unit, gravity: 760, drag: 0.98 });
      addFloat(p.x, p.y - p.r * 1.2, '+500', '#b6ff7a', 1.0);
      shake = Math.max(shake, 0.6);
      api.feel.hitStop(0.06);
      api.feel.haptic(18);
      updateScoreValue();
      if (alivePigs() === 0 && state !== 'clear') clearLevel();
    }

    function clearLevel() {
      if (state === 'clear') return;
      state = 'clear';
      clearT = 0;
      aiming = false;
      score += 1000;
      if (score > bestScore) {
        bestScore = score;
        storage.set('slingshot-smash:best', bestScore);
      }
      audio.play('success');
      if (!api.reducedMotion) {
        for (let i = 0; i < 4; i++) {
          parts.burst(rand(0.3, 0.8) * w, rand(0.2, 0.5) * h, {
            count: 14,
            colors: ['#ffd60a', '#ff453a', '#30d158', '#64d2ff', '#ffffff'],
            speed: 260 * unit,
            life: 0.9,
            size: 4.5 * unit,
            gravity: 420,
            shape: 'square',
          });
        }
      }
      api.hint(`Level ${level + 1} cleared! Next tower incoming…`);
      updateHud();
      updateScoreValue();
    }

    function failLevel() {
      if (state !== 'fail') {
        state = 'fail';
        failT = 0;
        aiming = false;
        if (score > bestScore) {
          bestScore = score;
          storage.set('slingshot-smash:best', bestScore);
        }
        audio.play('error');
        api.hint('Out of balls — tap anywhere to retry this tower');
        updateHud();
        updateScoreValue();
      }
    }

    /* ------------------------------- physics ------------------------------ */
    function collideBoxPair(a: Box, b: Box) {
      const dx = b.x - a.x;
      const ox = (a.w + b.w) / 2 - Math.abs(dx);
      if (ox <= 0) return;
      const dy = b.y - a.y;
      const oy = (a.h + b.h) / 2 - Math.abs(dy);
      if (oy <= 0) return;
      const ma = a.mass;
      const mb = b.mass;
      const tot = ma + mb;
      if (ox < oy) {
        const s = dx >= 0 ? 1 : -1;
        a.x -= s * ox * (mb / tot);
        b.x += s * ox * (ma / tot);
        const vn = (b.vx - a.vx) * s;
        if (vn < 0) {
          const j = (-1.03 * vn) / (1 / ma + 1 / mb);
          a.vx -= (j * s) / ma;
          b.vx += (j * s) / mb;
          const impN = -vn / h;
          if (impN > 0.55) {
            a.flash = 1;
            b.flash = 1;
            hitBox(a, impN * 0.85);
            hitBox(b, impN * 0.85);
          }
        }
      } else {
        const s = dy >= 0 ? 1 : -1;
        a.y -= s * oy * (mb / tot);
        b.y += s * oy * (ma / tot);
        const vn = (b.vy - a.vy) * s;
        if (vn < 0) {
          const j = (-1.03 * vn) / (1 / ma + 1 / mb);
          a.vy -= (j * s) / ma;
          b.vy += (j * s) / mb;
          const rvx = b.vx - a.vx;
          const f = 0.22;
          a.vx += rvx * f * (mb / tot);
          b.vx -= rvx * f * (ma / tot);
          const impN = -vn / h;
          if (impN > 0.55) {
            a.flash = 1;
            b.flash = 1;
            hitBox(a, impN * 0.85);
            hitBox(b, impN * 0.85);
          }
        }
      }
    }

    function collidePigBox(p: Pig, b: Box) {
      const cx = clamp(p.x, b.x - b.w / 2, b.x + b.w / 2);
      const cy = clamp(p.y, b.y - b.h / 2, b.y + b.h / 2);
      let dx = p.x - cx;
      let dy = p.y - cy;
      let d = Math.hypot(dx, dy);
      if (d >= p.r) return;
      if (d < 0.001) {
        dx = p.x - b.x;
        dy = p.y - b.y;
        d = Math.hypot(dx, dy) || 1;
      }
      const nx = dx / d;
      const ny = dy / d;
      const pen = p.r - d;
      p.x += nx * pen;
      p.y += ny * pen;
      const vn = (p.vx - b.vx) * nx + (p.vy - b.vy) * ny;
      if (vn < 0) {
        const e = 0.15;
        p.vx -= (1 + e) * vn * nx;
        p.vy -= (1 + e) * vn * ny;
        const impN = -vn / h;
        if (impN > 0.5) popPig(p);
      }
    }

    function collideBallBox(b: Box) {
      if (!b.alive || !ball.active) return;
      const cx = clamp(ball.x, b.x - b.w / 2, b.x + b.w / 2);
      const cy = clamp(ball.y, b.y - b.h / 2, b.y + b.h / 2);
      let dx = ball.x - cx;
      let dy = ball.y - cy;
      let d = Math.hypot(dx, dy);
      if (d >= ball.r) return;
      if (d < 0.001) {
        const bx = ball.x - b.x;
        const by = ball.y - b.y;
        const oxx = b.w / 2 - Math.abs(bx);
        const oyy = b.h / 2 - Math.abs(by);
        if (oxx < oyy) {
          dx = bx >= 0 ? 1 : -1;
          dy = 0;
          ball.x = b.x + dx * (b.w / 2 + ball.r);
        } else {
          dy = by >= 0 ? 1 : -1;
          dx = 0;
          ball.y = b.y + dy * (b.h / 2 + ball.r);
        }
        d = 1;
      } else {
        const nx0 = dx / d;
        const ny0 = dy / d;
        const pen = ball.r - d;
        ball.x += nx0 * pen;
        ball.y += ny0 * pen;
      }
      const nx = dx / d;
      const ny = dy / d;
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn >= 0) return;
      const e = 0.34;
      ball.vx -= (1 + e) * vn * nx;
      ball.vy -= (1 + e) * vn * ny;
      const impN = -vn / h;
      const push = (-vn) * 0.78 / (b.mass + 0.6);
      b.vx += nx * push;
      b.vy += ny * push * 0.6;
      b.flash = 1;
      hitBox(b, impN);
      if (impN > 0.3) {
        audio.play('tick', { pitch: 0.9 + Math.min(0.6, impN * 0.25), gain: 0.2 });
        parts.burst(cx, cy, { count: 5, colors: ['#fff3c4', '#ffffff'], speed: 150 * unit, life: 0.35, size: 3 * unit, gravity: 300 });
      }
      if (impN > 0.7) {
        shake = Math.max(shake, 0.45);
        audio.play('thud', { pitch: 1.1, gain: 0.16 });
      }
    }

    function collideBallPig(p: Pig) {
      if (!p.alive || !ball.active) return;
      const dx = p.x - ball.x;
      const dy = p.y - ball.y;
      const d = Math.hypot(dx, dy);
      const min = p.r + ball.r;
      if (d >= min || d < 0.001) return;
      const nx = dx / d;
      const ny = dy / d;
      const pen = min - d;
      ball.x -= nx * pen;
      ball.y -= ny * pen;
      const vn = ball.vx * nx + ball.vy * ny;
      const sp = Math.hypot(ball.vx, ball.vy);
      if (vn > 0) {
        ball.vx -= 1.3 * vn * nx;
        ball.vy -= 1.3 * vn * ny;
      }
      if (sp / h > 0.12) popPig(p);
    }

    function subStep(sdt: number) {
      const G = G_N * h;
      // ball
      if (ball.active) {
        ball.vy += G * sdt;
        ball.x += ball.vx * sdt;
        ball.y += ball.vy * sdt;
        if (ball.x < ball.r) {
          ball.x = ball.r;
          ball.vx = Math.abs(ball.vx) * 0.55;
        }
        if (ball.x > w - ball.r) {
          ball.x = w - ball.r;
          ball.vx = -Math.abs(ball.vx) * 0.55;
        }
        if (ball.y < ball.r) {
          ball.y = ball.r;
          ball.vy = Math.abs(ball.vy) * 0.4;
        }
        if (ball.y > groundY - ball.r) {
          ball.y = groundY - ball.r;
          if (ball.vy > 0.3 * h) {
            audio.play('thud', { pitch: 1.25 + Math.random() * 0.2, gain: 0.12 });
            dust(ball.x, groundY, 5);
          }
          if (ball.vy > 0) ball.vy = -ball.vy * 0.48;
          ball.vx *= 0.985;
          if (Math.abs(ball.vy) < 0.1 * h) {
            ball.vy = 0;
            ball.vx *= 0.985;
          }
        }
      }
      // integrate boxes
      for (const b of boxes) {
        if (!b.alive) continue;
        b.vy += G * sdt;
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;
        b.rot += b.vr * sdt;
      }
      // integrate pigs
      for (const p of pigs) {
        if (!p.alive) continue;
        p.vy += G * sdt;
        p.x += p.vx * sdt;
        p.y += p.vy * sdt;
      }
      // resolve
      for (let it = 0; it < 2; it++) {
        // ground + walls for boxes
        for (const b of boxes) {
          if (!b.alive) continue;
          const bot = b.y + b.h / 2;
          if (bot > groundY) {
            b.y = groundY - b.h / 2;
            if (b.vy > 0) {
              const impN = b.vy / h;
              if (impN > 0.95) hitBox(b, impN * 0.8);
              b.vy = impN > 0.6 ? -b.vy * 0.14 : 0;
              b.vx *= 0.84;
            }
            if (Math.abs(b.vx) < 0.035 * h) b.vx = 0;
          }
          if (b.x - b.w / 2 < 0) {
            b.x = b.w / 2;
            b.vx = Math.abs(b.vx) * 0.2;
          }
          if (b.x + b.w / 2 > w) {
            b.x = w - b.w / 2;
            b.vx = -Math.abs(b.vx) * 0.2;
          }
        }
        // box vs box
        for (let i = 0; i < boxes.length; i++) {
          const a = boxes[i];
          if (!a.alive) continue;
          for (let j = i + 1; j < boxes.length; j++) {
            const b = boxes[j];
            if (!b.alive) continue;
            collideBoxPair(a, b);
          }
        }
        // ball vs boxes
        if (ball.active) {
          for (const b of boxes) collideBallBox(b);
        }
        // pigs
        for (const p of pigs) {
          if (!p.alive) continue;
          if (p.y + p.r > groundY) {
            p.y = groundY - p.r;
            if (p.vy > 0) {
              const impN = p.vy / h;
              if (impN > 1.0) popPig(p);
              if (p.alive) {
                p.vy = impN > 0.35 ? -p.vy * 0.3 : 0;
                p.vx *= 0.8;
              }
            }
            if (Math.abs(p.vx) < 0.03 * h) p.vx = 0;
          }
          if (p.x - p.r < 0) {
            p.x = p.r;
            p.vx = Math.abs(p.vx) * 0.3;
          }
          if (p.x + p.r > w) {
            p.x = w - p.r;
            p.vx = -Math.abs(p.vx) * 0.3;
          }
          if (!p.alive) continue;
          for (const b of boxes) {
            if (!b.alive) continue;
            collidePigBox(p, b);
            if (!p.alive) break;
          }
          if (p.alive && ball.active) collideBallPig(p);
          if (p.alive) {
            for (const q of pigs) {
              if (q === p || !q.alive) continue;
              const dx = q.x - p.x;
              const dy = q.y - p.y;
              const d = Math.hypot(dx, dy);
              const min = p.r + q.r;
              if (d > 0.001 && d < min) {
                const k = ((min - d) / d) * 0.5;
                p.x -= dx * k;
                p.y -= dy * k;
                q.x += dx * k;
                q.y += dy * k;
              }
            }
          }
        }
      }
    }

    function physics(dt: number) {
      const n = clamp(Math.ceil(dt / 0.005), 1, 10);
      const sdt = dt / n;
      for (let s = 0; s < n; s++) subStep(sdt);
      for (const b of boxes) if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 7);
      for (const p of pigs) if (!p.alive && p.popT < 1) p.popT = Math.min(1, p.popT + dt * 4);
    }

    /* -------------------------------- update ------------------------------ */
    function step(dt: number) {
      time += dt;
      shake = Math.max(0, shake - dt * 3.6);
      flash = Math.max(0, flash - dt * 3);
      parts.update(dt);
      for (let i = floats.length - 1; i >= 0; i--) {
        const f = floats[i];
        f.t += dt;
        f.y -= 44 * unit * dt;
        if (f.t >= f.max) floats.splice(i, 1);
      }
      if (state === 'clear') {
        clearT += dt;
        physics(dt);
        if (clearT > 1.7) setupLevel(level + 1);
        return;
      }
      if (state === 'fail') {
        failT += dt;
        physics(dt);
        return;
      }
      if (state === 'aim') {
        settleT = 0;
        return;
      }
      // flying
      physics(dt);
      if (ball.active) {
        const sp = Math.hypot(ball.vx, ball.vy);
        if (sp < 0.1 * h) settleT += dt;
        else settleT = 0;
        if (ball.x < -w * 0.2 || ball.x > w * 1.2 || ball.y > h * 1.2 || settleT > 0.45) {
          ball.active = false;
          settleT = 0;
        }
      } else {
        settleT += dt;
        if (settleT > 0.7) {
          settleT = 0;
          if (alivePigs() === 0) clearLevel();
          else if (ballsLeft > 0) {
            state = 'aim';
            pullX = 0;
            pullY = 0;
          } else failLevel();
        }
      }
    }

    /* --------------------------------- input ------------------------------ */
    pointer.onDown = (p) => {
      if (state === 'clear') return;
      if (state === 'fail') {
        if (failT > 0.4) {
          score = levelStartScore;
          setupLevel(level);
        }
        return;
      }
      if (state === 'aim' && p.x < w * 0.46) {
        aiming = true;
        setPull(p.x, p.y);
      }
    };
    pointer.onMove = (p) => {
      if (!aiming || !p.down) return;
      setPull(p.x, p.y);
    };
    pointer.onUp = (p) => {
      if (!aiming) return;
      aiming = false;
      setPull(p.x, p.y);
      const v = launchVel();
      if (!v || state !== 'aim') {
        pullX = 0;
        pullY = 0;
        return;
      }
      ball.x = restX + pullX;
      ball.y = restY + pullY;
      ball.vx = v.vx;
      ball.vy = v.vy;
      ball.active = true;
      ballsLeft--;
      state = 'fly';
      settleT = 0;
      pullX = 0;
      pullY = 0;
      audio.play('whoosh', { pitch: 1.1, gain: 0.34 });
      audio.play('boing', { pitch: 1.15, gain: 0.22 });
      dust(ball.x, ball.y + ballR, 6, ['#ffe9c4', '#ffffff']);
      updateScoreValue();
    };

    /* --------------------------------- draw ------------------------------- */
    function drawSky(t: number) {
      const pal = api.palette();
      const g = ctx.createLinearGradient(0, 0, 0, groundY);
      if (pal.dark) {
        g.addColorStop(0, '#0c1a36');
        g.addColorStop(0.55, '#25386a');
        g.addColorStop(1, '#7a4a6c');
      } else {
        g.addColorStop(0, '#5fb8ff');
        g.addColorStop(0.55, '#a8dcff');
        g.addColorStop(1, '#ffe8c2');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // sun / moon
      const sx = w * 0.86;
      const sy = h * 0.16;
      const sr = Math.min(w, h) * 0.075;
      const sg = ctx.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 2.6);
      if (pal.dark) {
        sg.addColorStop(0, 'rgba(240,240,255,0.95)');
        sg.addColorStop(0.32, 'rgba(200,215,255,0.35)');
        sg.addColorStop(1, 'rgba(200,215,255,0)');
      } else {
        sg.addColorStop(0, 'rgba(255,246,200,1)');
        sg.addColorStop(0.3, 'rgba(255,225,120,0.6)');
        sg.addColorStop(1, 'rgba(255,225,120,0)');
      }
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 2.6, 0, TAU);
      ctx.fill();
      // clouds
      for (const c of clouds) {
        const cx = (((c.x + t * c.sp) % 1.16) + 1.16) % 1.16 - 0.08;
        const px = cx * w;
        const py = c.y * h;
        const s = c.s * Math.min(w, h) * 0.055;
        ctx.fillStyle = pal.dark ? 'rgba(190,205,240,0.2)' : 'rgba(255,255,255,0.82)';
        ctx.beginPath();
        ctx.arc(px, py, s, 0, TAU);
        ctx.arc(px + s * 0.9, py + s * 0.15, s * 0.78, 0, TAU);
        ctx.arc(px - s * 0.9, py + s * 0.22, s * 0.66, 0, TAU);
        ctx.arc(px + s * 0.1, py - s * 0.42, s * 0.68, 0, TAU);
        ctx.fill();
      }
      // far hills
      const hill = (base: number, amp: number, color: string, ph: number) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, groundY + 2);
        for (let x = 0; x <= w; x += w / 12) {
          ctx.lineTo(x, base - Math.sin((x / w) * Math.PI * 2 + ph) * amp - Math.sin((x / w) * Math.PI * 4.3 + ph * 2) * amp * 0.4);
        }
        ctx.lineTo(w, groundY + 2);
        ctx.closePath();
        ctx.fill();
      };
      if (pal.dark) {
        hill(groundY - h * 0.05, h * 0.05, '#1d2c55', 0.6);
        hill(groundY - h * 0.02, h * 0.035, '#162342', 2.1);
      } else {
        hill(groundY - h * 0.05, h * 0.05, '#9be09a', 0.6);
        hill(groundY - h * 0.02, h * 0.035, '#6fce78', 2.1);
      }
    }

    function drawGround() {
      const g = ctx.createLinearGradient(0, groundY, 0, h);
      g.addColorStop(0, '#8b5a30');
      g.addColorStop(0.45, '#6a4020');
      g.addColorStop(1, '#3d2412');
      ctx.fillStyle = g;
      ctx.fillRect(0, groundY, w, h - groundY);
      // grass band
      const gg = ctx.createLinearGradient(0, groundY - 2, 0, groundY + 0.035 * h);
      gg.addColorStop(0, '#9be86a');
      gg.addColorStop(0.5, '#5cc44a');
      gg.addColorStop(1, '#3b8f35');
      ctx.fillStyle = gg;
      ctx.fillRect(0, groundY - 2, w, 0.035 * h + 2);
      // soil speckles
      ctx.fillStyle = '#ffe0b0';
      for (const d of groundDust) {
        ctx.globalAlpha = d.a;
        ctx.beginPath();
        ctx.arc(d.x * w, d.y, d.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawBox(b: Box) {
      const x = b.x - b.w / 2;
      const y = b.y - b.h / 2;
      const r = Math.min(b.w, b.h) * 0.22;
      let c0 = '#d99a5b';
      let c1 = '#a86a35';
      let c2 = '#7d4c22';
      if (b.kind === 'stone') {
        c0 = '#c9cfd8';
        c1 = '#8a919d';
        c2 = '#5b6270';
      } else if (b.kind === 'ice') {
        c0 = '#e8fbff';
        c1 = '#7fd4ff';
        c2 = '#3da9ee';
      }
      const g = ctx.createLinearGradient(x, y, x + b.w * 0.4, y + b.h);
      g.addColorStop(0, c0);
      g.addColorStop(0.55, c1);
      g.addColorStop(1, c2);
      roundRectPath(ctx, x, y, b.w, b.h, r);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = b.kind === 'ice' ? 'rgba(255,255,255,0.85)' : 'rgba(30,18,8,0.5)';
      ctx.lineWidth = Math.max(1.2, unit * 1.4);
      ctx.stroke();
      // detail
      ctx.save();
      roundRectPath(ctx, x, y, b.w, b.h, r);
      ctx.clip();
      if (b.kind === 'wood') {
        ctx.strokeStyle = 'rgba(90,52,20,0.45)';
        ctx.lineWidth = Math.max(1, unit);
        ctx.beginPath();
        ctx.moveTo(x + b.w * 0.12, y + b.h * 0.36);
        ctx.lineTo(x + b.w * 0.88, y + b.h * 0.36);
        ctx.moveTo(x + b.w * 0.2, y + b.h * 0.68);
        ctx.lineTo(x + b.w * 0.8, y + b.h * 0.68);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,230,190,0.35)';
        ctx.fillRect(x, y + b.h * 0.1, b.w, b.h * 0.12);
      } else if (b.kind === 'stone') {
        ctx.fillStyle = 'rgba(60,68,80,0.35)';
        const s = b.seed;
        ctx.beginPath();
        ctx.arc(x + b.w * (0.25 + ((s % 5) / 10)), y + b.h * 0.42, b.h * 0.1, 0, TAU);
        ctx.arc(x + b.w * 0.68, y + b.h * 0.62, b.h * 0.13, 0, TAU);
        ctx.arc(x + b.w * 0.45, y + b.h * 0.24, b.h * 0.08, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(x, y + b.h * 0.08, b.w, b.h * 0.12);
        if (b.hp < 2) {
          ctx.strokeStyle = 'rgba(40,46,56,0.8)';
          ctx.lineWidth = Math.max(1.4, unit * 1.6);
          ctx.beginPath();
          ctx.moveTo(x + b.w * 0.3, y);
          ctx.lineTo(x + b.w * 0.42, y + b.h * 0.45);
          ctx.lineTo(x + b.w * 0.34, y + b.h * 0.7);
          ctx.lineTo(x + b.w * 0.5, y + b.h);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = Math.max(1.2, unit * 1.8);
        ctx.beginPath();
        ctx.moveTo(x + b.w * 0.18, y + b.h);
        ctx.lineTo(x + b.w * 0.5, y + b.h * 0.1);
        ctx.moveTo(x + b.w * 0.4, y + b.h);
        ctx.lineTo(x + b.w * 0.72, y + b.h * 0.1);
        ctx.stroke();
      }
      ctx.restore();
      if (b.flash > 0.02) {
        roundRectPath(ctx, x, y, b.w, b.h, r);
        ctx.fillStyle = `rgba(255,255,255,${b.flash * 0.6})`;
        ctx.fill();
      }
    }

    function drawPig(p: Pig, t: number) {
      if (!p.alive) {
        // pop ring
        if (p.popT < 1) {
          const k = easeOutCubic(p.popT);
          ctx.save();
          ctx.globalAlpha = (1 - k) * 0.8;
          ctx.strokeStyle = '#b6ff7a';
          ctx.lineWidth = 3 * (1 - k) + 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (1 + k * 0.8), 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
        return;
      }
      const r = p.r;
      // feet
      ctx.fillStyle = '#3f9a2c';
      ctx.beginPath();
      ctx.ellipse(p.x - r * 0.38, p.y + r * 0.86, r * 0.24, r * 0.16, 0, 0, TAU);
      ctx.ellipse(p.x + r * 0.38, p.y + r * 0.86, r * 0.24, r * 0.16, 0, 0, TAU);
      ctx.fill();
      // ears
      ctx.fillStyle = '#4fb334';
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.76, p.y - r * 0.52);
      ctx.lineTo(p.x - r * 0.34, p.y - r * 0.92);
      ctx.lineTo(p.x - r * 0.24, p.y - r * 0.5);
      ctx.closePath();
      ctx.moveTo(p.x + r * 0.76, p.y - r * 0.52);
      ctx.lineTo(p.x + r * 0.34, p.y - r * 0.92);
      ctx.lineTo(p.x + r * 0.24, p.y - r * 0.5);
      ctx.closePath();
      ctx.fill();
      // body
      const g = ctx.createRadialGradient(p.x - r * 0.34, p.y - r * 0.38, r * 0.1, p.x, p.y, r * 1.1);
      g.addColorStop(0, '#c8f79a');
      g.addColorStop(0.45, '#7ddc52');
      g.addColorStop(1, '#3d9e2a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#256b1a';
      ctx.lineWidth = Math.max(1.4, r * 0.1);
      ctx.stroke();
      // snout
      ctx.fillStyle = '#a9ef7c';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + r * 0.26, r * 0.42, r * 0.3, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(37,107,26,0.6)';
      ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.stroke();
      ctx.fillStyle = '#2f7d1f';
      ctx.beginPath();
      ctx.ellipse(p.x - r * 0.16, p.y + r * 0.27, r * 0.08, r * 0.11, 0, 0, TAU);
      ctx.ellipse(p.x + r * 0.16, p.y + r * 0.27, r * 0.08, r * 0.11, 0, 0, TAU);
      ctx.fill();
      // eyes
      const blink = Math.sin(t * 1.4 + p.seed) > 0.97;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(p.x - r * 0.34, p.y - r * 0.24, r * 0.2, blink ? r * 0.04 : r * 0.22, 0, 0, TAU);
      ctx.ellipse(p.x + r * 0.34, p.y - r * 0.24, r * 0.2, blink ? r * 0.04 : r * 0.22, 0, 0, TAU);
      ctx.fill();
      if (!blink) {
        ctx.fillStyle = '#182410';
        ctx.beginPath();
        ctx.arc(p.x - r * 0.3, p.y - r * 0.22, r * 0.1, 0, TAU);
        ctx.arc(p.x + r * 0.38, p.y - r * 0.22, r * 0.1, 0, TAU);
        ctx.fill();
      }
      // brows
      ctx.strokeStyle = '#1f5c15';
      ctx.lineWidth = Math.max(1.4, r * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.54, p.y - r * 0.56);
      ctx.lineTo(p.x - r * 0.16, p.y - r * 0.44);
      ctx.moveTo(p.x + r * 0.54, p.y - r * 0.56);
      ctx.lineTo(p.x + r * 0.16, p.y - r * 0.44);
      ctx.stroke();
    }

    function drawBall(x: number, y: number, r: number) {
      const g = ctx.createRadialGradient(x - r * 0.36, y - r * 0.4, r * 0.1, x, y, r * 1.15);
      g.addColorStop(0, '#ffb3a6');
      g.addColorStop(0.4, '#ff5a4a');
      g.addColorStop(1, '#b81f16');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#7c120c';
      ctx.lineWidth = Math.max(1.3, r * 0.12);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.34, y - r * 0.38, r * 0.26, r * 0.16, -0.6, 0, TAU);
      ctx.fill();
    }

    function drawSlingshotAndBall(t: number) {
      const sx = restX;
      const crotchY = restY + h * 0.035;
      const tipY = restY - h * 0.055;
      const dxTip = Math.max(10, 0.03 * Math.min(w, h) + 5 * unit);
      const lx = sx - dxTip;
      const rx = sx + dxTip;
      const woodW = Math.max(7, 0.03 * Math.min(w, h));
      // shadow on the grass
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.ellipse(sx, groundY + 3, woodW * 1.5, woodW * 0.4, 0, 0, TAU);
      ctx.fill();
      // trunk + prongs
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#8a5a2e';
      ctx.lineWidth = woodW;
      ctx.beginPath();
      ctx.moveTo(sx, groundY);
      ctx.lineTo(sx, crotchY);
      ctx.moveTo(sx, crotchY);
      ctx.lineTo(lx, tipY);
      ctx.moveTo(sx, crotchY);
      ctx.lineTo(rx, tipY);
      ctx.stroke();
      ctx.strokeStyle = '#b57a41';
      ctx.lineWidth = woodW * 0.45;
      ctx.beginPath();
      ctx.moveTo(sx - woodW * 0.16, groundY - 2);
      ctx.lineTo(sx - woodW * 0.16, crotchY);
      ctx.moveTo(sx - woodW * 0.1, crotchY);
      ctx.lineTo(lx - woodW * 0.14, tipY + woodW * 0.5);
      ctx.stroke();

      const pouchX = restX + pullX;
      const pouchY = restY + pullY + (state === 'aim' && !aiming ? Math.sin(t * 2.2) * 1.2 : 0);
      const showBall = state === 'aim';
      const bandW = Math.max(3.5, 0.014 * Math.min(w, h));

      // back band (left prong)
      ctx.strokeStyle = '#5a2f22';
      ctx.lineWidth = bandW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lx, tipY);
      ctx.lineTo(pouchX, pouchY);
      ctx.stroke();

      if (showBall) {
        // trajectory preview
        if (aiming) {
          const v = launchVel();
          if (v) {
            const ds = 0.05;
            let px = pouchX;
            let py = pouchY;
            let vx = v.vx;
            let vy = v.vy;
            const G = G_N * h;
            const alpha = clamp(Math.hypot(pullX, pullY) / maxPull(), 0.25, 1);
            for (let i = 0; i < 26; i++) {
              px += vx * ds;
              py += vy * ds;
              vy += G * ds;
              if (py > groundY - ballR || px > w + 10 || px < -10) break;
              const k = 1 - i / 28;
              ctx.fillStyle = `rgba(255,255,255,${(0.25 + 0.6 * alpha) * k})`;
              ctx.beginPath();
              ctx.arc(px, py, Math.max(1.6, ballR * 0.26 * (0.5 + 0.5 * k)), 0, TAU);
              ctx.fill();
              if (i % 2 === 1) i++;
            }
          }
        }
        drawBall(pouchX, pouchY, ballR);
        // pouch wrap
        ctx.save();
        ctx.translate(pouchX, pouchY);
        const ang = Math.atan2(pullY, pullX);
        ctx.rotate(ang);
        ctx.fillStyle = '#6b3a26';
        roundRectPath(ctx, -ballR * 0.2, -ballR * 0.95, ballR * 0.95, ballR * 1.9, ballR * 0.4);
        ctx.fill();
        ctx.restore();
      }

      // front band (right prong)
      ctx.strokeStyle = '#7a4230';
      ctx.lineWidth = bandW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx, tipY);
      ctx.lineTo(pouchX, pouchY);
      ctx.stroke();
      // leather wraps on prongs
      ctx.fillStyle = '#4a2418';
      ctx.beginPath();
      ctx.arc(lx, tipY, bandW * 0.85, 0, TAU);
      ctx.arc(rx, tipY, bandW * 0.85, 0, TAU);
      ctx.fill();

      // balls left dots on the grass
      const dotR = Math.max(3.2, ballR * 0.42);
      const dotGap = dotR * 2.7;
      for (let i = 0; i < ballsLeft; i++) {
        const bx = sx + dxTip + woodW * 1.6 + i * dotGap;
        const by = groundY - dotR * 0.65;
        const g = ctx.createRadialGradient(bx - dotR * 0.3, by - dotR * 0.35, dotR * 0.1, bx, by, dotR);
        g.addColorStop(0, '#ffb3a6');
        g.addColorStop(1, '#d92b22');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, dotR, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(80,10,6,0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    function drawTrail() {
      // simple glowing trail behind the ball while flying
      if (state !== 'fly' || !ball.active) return;
      const sp = Math.hypot(ball.vx, ball.vy);
      if (sp < 0.3 * h) return;
      const ux = ball.vx / sp;
      const uy = ball.vy / sp;
      for (let i = 1; i <= 5; i++) {
        const k = i / 6;
        ctx.fillStyle = `rgba(255,120,100,${0.26 * (1 - k)})`;
        ctx.beginPath();
        ctx.arc(ball.x - ux * ballR * 2.4 * i * 0.7, ball.y - uy * ballR * 2.4 * i * 0.7, ballR * (1 - k * 0.7), 0, TAU);
        ctx.fill();
      }
    }

    function drawHud() {
      const ph = clamp(h * 0.075, 24, 34);
      const pad = clamp(h * 0.035, 10, 16);
      const fs = Math.round(ph * 0.44);
      ctx.font = `800 ${fs}px ${FONT}`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      const txt = `TOWER ${level + 1}/${LEVELS.length}`;
      const pw = ctx.measureText(txt).width + ph * 0.9;
      const px = w - pad - pw;
      roundRectPath(ctx, px, pad, pw, ph, ph / 2);
      ctx.fillStyle = 'rgba(12,14,26,0.62)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(txt, px + pw / 2, pad + ph / 2 + 1);
    }

    function drawOverlay() {
      if (state === 'aim' || state === 'fly') return;
      const k = state === 'clear' ? clamp(clearT / 0.22, 0, 1) : easeOutCubic(clamp(failT / 0.3, 0, 1));
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgba(5,8,18,0.46)';
      ctx.fillRect(0, 0, w, h);
      const bw = Math.min(w * 0.78, 430);
      const bh = Math.min(h * 0.34, 140);
      const bx = (w - bw) / 2;
      const by = (h - bh) / 2;
      roundRectPath(ctx, bx, by, bw, bh, Math.min(20, bh * 0.16));
      ctx.fillStyle = 'rgba(16,20,38,0.94)';
      ctx.fill();
      ctx.strokeStyle = state === 'clear' ? 'rgba(48,209,88,0.85)' : 'rgba(255,90,79,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const f1 = Math.round(clamp(bh * 0.3, 16, 34));
      const f2 = Math.round(clamp(bh * 0.17, 11, 17));
      ctx.font = `800 ${f1}px ${FONT}`;
      ctx.fillStyle = state === 'clear' ? '#7bf08e' : '#ff7a6e';
      ctx.fillText(state === 'clear' ? 'Cleared!' : 'Out of balls!', w / 2, by + bh * 0.36);
      ctx.font = `600 ${f2}px ${FONT}`;
      if (state === 'clear') {
        ctx.fillStyle = '#e6ebf5';
        ctx.fillText(`Score ${score} · next tower is tougher…`, w / 2, by + bh * 0.7);
      } else {
        ctx.fillStyle = '#e6ebf5';
        ctx.fillText(`Score ${score} · ${alivePigs()} target${alivePigs() === 1 ? '' : 's'} left`, w / 2, by + bh * 0.62);
        ctx.fillStyle = `rgba(255,255,255,${0.65 + 0.35 * Math.sin(time * 5)})`;
        ctx.fillText('Tap anywhere to retry', w / 2, by + bh * 0.83);
      }
      ctx.restore();
    }

    function draw(dt: number, t: number) {
      void dt;
      ctx.save();
      if (shake > 0.01 && !api.reducedMotion) {
        const m = shake * shake * 6 * unit;
        ctx.translate(Math.sin(t * 67) * m, Math.cos(t * 53) * m);
      }
      drawSky(t);
      drawGround();
      // tower
      for (const b of boxes) if (b.alive) drawBox(b);
      for (const p of pigs) drawPig(p, t);
      // particles behind the slingshot
      parts.draw(ctx);
      // slingshot & ball (in front of ground, beside tower)
      drawSlingshotAndBall(t);
      drawTrail();
      if (state === 'fly' && ball.active) drawBall(ball.x, ball.y, ball.r);
      // floating texts
      for (const f of floats) {
        const k = 1 - f.t / f.max;
        ctx.save();
        ctx.globalAlpha = clamp(k * 1.8, 0, 1);
        const pop = 1 + 0.35 * (1 - clamp(f.t / 0.16, 0, 1));
        ctx.font = `800 ${Math.round(clamp(19 * unit, 13, 24) * pop)}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(10,16,30,0.8)';
        ctx.strokeText(f.txt, f.x, f.y);
        ctx.fillStyle = f.col;
        ctx.fillText(f.txt, f.x, f.y);
        ctx.restore();
      }
      if (flash > 0.01) {
        ctx.fillStyle = `rgba(255,240,200,${flash * 0.3})`;
        ctx.fillRect(-20, -20, w + 40, h + 40);
      }
      ctx.restore();

      drawHud();
      drawOverlay();
    }

    /* -------------------------------- frame ------------------------------- */
    api.onFrame((dt, t) => {
      const nw = api.stage.width;
      const nh = api.stage.height;
      if (nw !== w || nh !== h) {
        if (boxes.length > 0) setupLevel(level);
        else applyLayout(nw, nh);
      }
      step(dt);
      draw(dt, t);
    });

    restartRun();
    api.hint('Drag back from the left side near the slingshot, then release to launch');

    return {
      destroy() {
        parts.clear();
        floats = [];
        boxes = [];
        pigs = [];
      },
    };
  },
};

export default game;

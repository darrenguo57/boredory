import type { GameApi, GameModule } from './types';
import { clamp, easeOutCubic, fmtTime, rand, roundRectPath, seeded, TAU } from '../lib/math';
import { Particles } from '../lib/particles';
import { closestOnSegment } from '../lib/physics';

type Kind = 'gold-s' | 'gold-m' | 'gold-l' | 'gold-xl' | 'rock-s' | 'rock-l' | 'diamond' | 'bag' | 'tnt';

interface KindDef {
  r: number;
  wt: number;
  val: number;
}

const DEFS: Record<Kind, KindDef> = {
  'gold-s': { r: 15, wt: 1.15, val: 50 },
  'gold-m': { r: 24, wt: 1.6, val: 100 },
  'gold-l': { r: 34, wt: 2.4, val: 250 },
  'gold-xl': { r: 44, wt: 3.3, val: 500 },
  'rock-s': { r: 24, wt: 2.9, val: 11 },
  'rock-l': { r: 38, wt: 4.6, val: 20 },
  diamond: { r: 18, wt: 0.85, val: 600 },
  bag: { r: 24, wt: 1.35, val: 0 },
  tnt: { r: 21, wt: 1.0, val: 0 },
};

interface LevelDef {
  time: number;
  quota: number;
  /** [kind, normalized x in well, normalized y in well] */
  objs: [Kind, number, number][];
}

const LEVELS: LevelDef[] = [
  {
    time: 55,
    quota: 450,
    objs: [
      ['gold-m', 0.5, 0.56],
      ['gold-s', 0.63, 0.46],
      ['gold-s', 0.37, 0.46],
      ['gold-l', 0.77, 0.55],
      ['gold-l', 0.23, 0.55],
      ['rock-s', 0.9, 0.33],
      ['rock-s', 0.1, 0.33],
      ['diamond', 0.67, 0.86],
      ['diamond', 0.33, 0.86],
      ['bag', 0.5, 0.92],
      ['rock-l', 0.84, 0.8],
      ['rock-l', 0.16, 0.8],
    ],
  },
  {
    time: 55,
    quota: 800,
    objs: [
      ['gold-m', 0.5, 0.52],
      ['tnt', 0.34, 0.36],
      ['tnt', 0.66, 0.36],
      ['gold-l', 0.2, 0.52],
      ['gold-l', 0.8, 0.52],
      ['diamond', 0.5, 0.72],
      ['rock-l', 0.32, 0.7],
      ['rock-l', 0.68, 0.7],
      ['rock-s', 0.1, 0.34],
      ['rock-s', 0.9, 0.34],
      ['gold-xl', 0.5, 0.9],
      ['bag', 0.16, 0.88],
      ['bag', 0.84, 0.88],
    ],
  },
  {
    time: 50,
    quota: 1400,
    objs: [
      ['diamond', 0.5, 0.44],
      ['rock-s', 0.28, 0.32],
      ['rock-s', 0.72, 0.32],
      ['tnt', 0.5, 0.62],
      ['gold-l', 0.5, 0.8],
      ['diamond', 0.26, 0.72],
      ['diamond', 0.74, 0.72],
      ['rock-l', 0.12, 0.56],
      ['rock-l', 0.88, 0.56],
      ['gold-m', 0.36, 0.92],
      ['gold-m', 0.64, 0.92],
      ['bag', 0.5, 0.97],
    ],
  },
];

interface Obj {
  kind: Kind;
  nx: number;
  ny: number;
  x: number;
  y: number;
  r: number;
  wt: number;
  val: number;
  alive: boolean;
  grabbed: boolean;
  pts: number[];
  seed: number;
}

interface FloatTxt {
  x: number;
  y: number;
  txt: string;
  col: string;
  t: number;
  max: number;
}

const MAX_ANGLE = 1.19; // ~68deg from vertical
const OUT_SPEED = 720;
const EMPTY_REEL = 840;
const REEL_SPEED = 780;
const DWELL = 0.55;
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function makePts(seedN: number): number[] {
  const rnd = seeded(seedN * 7919 + 17);
  const arr: number[] = [];
  for (let i = 0; i < 9; i++) arr.push(0.82 + rnd() * 0.26);
  return arr;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;

    let w = 0;
    let h = 0;
    let groundY = 0;
    let pivotX = 0;
    let pivotY = 0;
    let wellTop = 0;
    let wellBottom = 0;
    let wellL = 0;
    let wellR = 0;
    let unit = 1;
    let hookR = 15;
    let restLen = 16;
    let maxLen = 0;
    let pebbles: { x: number; y: number; r: number; a: number }[] = [];
    let stars: { x: number; y: number; r: number; ph: number }[] = [];

    let level = 0;
    let score = 0;
    let quota = 450;
    let timeLeft = 55;
    let totalTime = 55;
    let swingSpeed = 1.42;
    let objs: Obj[] = [];
    let state: 'play' | 'clear' | 'fail' = 'play';
    let hookMode: 'aim' | 'out' | 'reel' = 'aim';
    let angle = 0;
    let swingT = -DWELL;
    let hookLen = 0;
    let hookAngle = 0;
    let dirX = 0;
    let dirY = 1;
    let tipX = 0;
    let tipY = 0;
    let carried: Obj | null = null;
    let clearT = 0;
    let failT = 0;
    let drumRot = 0;
    let shake = 0;
    let flash = 0;
    let time = 0;
    let best = storage.get<number>('gold-miner:best', 0);
    let floats: FloatTxt[] = [];
    const parts = new Particles(380);

    /* ------------------------------- layout ------------------------------- */
    function applyLayout(nw: number, nh: number) {
      w = nw;
      h = nh;
      groundY = h * 0.165;
      pivotX = w * 0.5;
      pivotY = groundY;
      wellTop = groundY + h * 0.04;
      wellBottom = h * 0.94;
      wellL = w * 0.09;
      wellR = w * 0.91;
      unit = clamp(Math.min(w, h) / 496, 0.62, 1.4);
      hookR = 15 * unit;
      restLen = hookR * 2.6;
      maxLen = (h - pivotY) * 1.4;

      pebbles = [];
      const rnd = seeded(1337);
      for (let i = 0; i < 46; i++) {
        pebbles.push({
          x: rnd() * w,
          y: groundY + 10 + rnd() * (h - groundY - 12),
          r: (0.8 + rnd() * 2.6) * unit,
          a: 0.04 + rnd() * 0.08,
        });
      }
      stars = [];
      const rnd2 = seeded(4242);
      for (let i = 0; i < 16; i++) {
        stars.push({ x: rnd2() * w, y: 4 + rnd2() * Math.max(6, groundY * 0.72), r: (0.7 + rnd2() * 1.1) * unit, ph: rnd2() * TAU });
      }

      for (const o of objs) {
        if (!o.alive) continue;
        const r = DEFS[o.kind].r * unit;
        o.r = r;
        if (o.grabbed) continue;
        o.x = clamp(wellL + o.nx * (wellR - wellL), r + 4, w - r - 4);
        o.y = clamp(wellTop + o.ny * (wellBottom - wellTop), wellTop + r * 0.3, h - r - 6);
      }
      if (hookMode === 'aim') {
        dirX = Math.sin(angle);
        dirY = Math.cos(angle);
        hookLen = restLen;
        tipX = pivotX + dirX * hookLen;
        tipY = pivotY + dirY * hookLen;
      }
    }

    function updateHud() {
      api.setScore('Gold', `${score} / ${quota}`, best > 0 ? `Lv ${best}` : undefined);
      api.setProgress(clamp(score / Math.max(1, quota), 0, 1));
    }

    function setupLevel(idx: number) {
      level = idx;
      const def = LEVELS[idx % LEVELS.length];
      const cycle = Math.floor(idx / LEVELS.length);
      quota = Math.round((def.quota * (1 + cycle * 0.25)) / 50) * 50;
      totalTime = def.time;
      timeLeft = def.time;
      swingSpeed = 1.42 * (1 + Math.min(0.45, cycle * 0.1));
      score = 0;
      carried = null;
      floats = [];
      parts.clear();
      shake = 0;
      flash = 0;
      clearT = 0;
      failT = 0;
      objs = def.objs.map(([kind, nx, ny], i) => ({
        kind,
        nx,
        ny,
        x: 0,
        y: 0,
        r: DEFS[kind].r,
        wt: DEFS[kind].wt,
        val: DEFS[kind].val,
        alive: true,
        grabbed: false,
        pts: makePts(i + cycle * 17),
        seed: i * 131 + 7 + cycle * 53,
      }));
      state = 'play';
      hookMode = 'aim';
      swingT = -DWELL;
      angle = 0;
      hookLen = 0;
      applyLayout(api.stage.width, api.stage.height);
      updateHud();
    }

    /* ------------------------------- actions ------------------------------ */
    function addFloat(x: number, y: number, txt: string, col: string, max: number) {
      floats.push({ x, y, txt, col, t: 0, max });
    }

    function finishLevel() {
      if (state !== 'play') return;
      if (score >= quota) {
        state = 'clear';
        clearT = 0;
        audio.play('success');
        if (level + 1 > best) {
          best = level + 1;
          storage.set('gold-miner:best', best);
        }
        const cols = ['#ffd60a', '#ffe680', '#64d2ff', '#ffffff', '#ff9f0a'];
        for (let i = 0; i < (api.reducedMotion ? 2 : 5); i++) {
          parts.burst(pivotX + rand(-0.12, 0.12) * w, groundY + rand(0.02, 0.1) * h, {
            count: 14,
            colors: cols,
            speed: 260 * unit,
            life: 0.9,
            size: 4.5 * unit,
            gravity: 420,
            shape: 'square',
          });
        }
        api.hint(`Level ${level + 1} cleared — next mine coming up!`);
        updateHud();
      } else {
        state = 'fail';
        failT = 0;
        audio.play('error');
        api.hint('Out of time — tap or press Space to retry this level');
        updateHud();
      }
    }

    function launch() {
      if (state !== 'play' || hookMode !== 'aim' || timeLeft <= 0) return;
      // aim assist: gently snap to the closest object inside a narrow cone so drops feel rewarding
      let bestObj: Obj | null = null;
      let bestD = 0.3;
      for (const o of objs) {
        if (!o.alive) continue;
        const dx = o.x - pivotX;
        const dy = o.y - pivotY;
        if (dy <= 8) continue;
        const oa = Math.atan2(dx, dy);
        const d = Math.abs(oa - angle);
        if (d < bestD && Math.hypot(dx, dy) < maxLen * 0.78 + o.r) {
          bestD = d;
          bestObj = o;
        }
      }
      hookAngle = bestObj ? Math.atan2(bestObj.x - pivotX, bestObj.y - pivotY) : angle;
      dirX = Math.sin(hookAngle);
      dirY = Math.cos(hookAngle);
      hookLen = restLen;
      tipX = pivotX + dirX * hookLen;
      tipY = pivotY + dirY * hookLen;
      hookMode = 'out';
      carried = null;
      audio.play('whoosh', { pitch: 1.0 + Math.abs(angle) * 0.2, gain: 0.32 });
      audio.play('click', { pitch: 1.5, gain: 0.12 });
    }

    function detonate(o: Obj) {
      o.alive = false;
      o.grabbed = false;
      const R = 118 * unit;
      audio.play('thud', { pitch: 0.78, gain: 0.5 });
      audio.play('error', { gain: 0.14 });
      audio.play('crack', { pitch: 0.7, gain: 0.2 });
      parts.burst(o.x, o.y, { count: 26, colors: ['#ff9f0a', '#ff453a', '#ffd60a', '#ff6b35'], speed: 280 * unit, life: 0.7, size: 5 * unit, gravity: 480, drag: 0.96 });
      parts.burst(o.x, o.y, { count: 12, colors: ['#5a5f66', '#9aa1ad'], speed: 170 * unit, life: 0.9, size: 6 * unit, gravity: 600 });
      for (const t2 of objs) {
        if (!t2.alive || t2 === o) continue;
        if (Math.hypot(t2.x - o.x, t2.y - o.y) < R + t2.r) {
          t2.alive = false;
          parts.burst(t2.x, t2.y, { count: 10, colors: ['#ffd60a', '#c98a2e', '#e5e7eb'], speed: 210 * unit, life: 0.6, size: 4 * unit, gravity: 520 });
        }
      }
      const pen = Math.min(score, 100);
      score -= pen;
      addFloat(o.x, o.y - 0.05 * h, pen > 0 ? `-${pen}` : 'BOOM!', '#ff5a4f', 1.15);
      shake = 1;
      flash = 1;
      api.feel.hitStop(0.08);
      api.feel.haptic(22);
      updateHud();
    }

    function collect() {
      const o = carried;
      if (!o) return;
      carried = null;
      o.alive = false;
      o.grabbed = false;
      let v = o.val;
      let col = '#ffe066';
      if (o.kind === 'bag') {
        const roll = Math.random();
        v = roll < 0.2 ? 20 : roll < 0.45 ? 60 : roll < 0.68 ? 120 : roll < 0.85 ? 250 : roll < 0.96 ? 400 : 600;
        col = v >= 400 ? '#64d2ff' : '#ffd60a';
      }
      score += v;
      addFloat(pivotX + rand(-0.06, 0.06) * w, pivotY + 0.075 * h, `+${v}`, col, 1.15);
      const heavy = o.wt >= 2.8;
      if (o.kind === 'diamond') {
        audio.play('bell', { pitch: 1.15 });
        audio.play('chime', { pitch: 1.3, gain: 0.12 });
      } else if (heavy) {
        audio.play('thud', { pitch: 0.95 });
      } else {
        audio.play('chime', { pitch: o.kind === 'gold-xl' ? 0.8 : o.kind === 'gold-l' ? 0.9 : o.kind === 'gold-m' ? 1.0 : 1.15 });
      }
      audio.play('pop', { pitch: 0.95, gain: 0.14 });
      parts.burst(pivotX, pivotY + 14 * unit, {
        count: o.kind === 'diamond' ? 26 : 18,
        colors: [col, '#ffffff', '#ffd60a', '#ffb300'],
        speed: 220 * unit,
        spread: Math.PI * 1.25,
        angle: Math.PI / 2,
        life: 0.7,
        size: 4.4 * unit,
        gravity: 340,
      });
      shake = Math.max(shake, heavy ? 0.5 : 0.2);
      updateHud();
      if (score >= quota && state === 'play') finishLevel();
    }

    /* -------------------------------- update ------------------------------ */
    function step(dt: number) {
      time += dt;
      shake = Math.max(0, shake - dt * 3.4);
      flash = Math.max(0, flash - dt * 3);
      parts.update(dt);
      for (let i = floats.length - 1; i >= 0; i--) {
        const f = floats[i];
        f.t += dt;
        f.y -= 46 * unit * dt;
        if (f.t >= f.max) floats.splice(i, 1);
      }

      if (state === 'play') {
        timeLeft = Math.max(0, timeLeft - dt);
        if (hookMode === 'aim') {
          if (timeLeft <= 0) {
            finishLevel();
          } else {
            swingT += dt;
            angle = swingT <= 0 ? 0 : MAX_ANGLE * Math.sin(swingT * swingSpeed);
            hookAngle = angle;
            dirX = Math.sin(angle);
            dirY = Math.cos(angle);
            hookLen = restLen;
            tipX = pivotX + dirX * hookLen;
            tipY = pivotY + dirY * hookLen;
          }
        } else if (hookMode === 'out') {
          const pvx = tipX;
          const pvy = tipY;
          hookLen += OUT_SPEED * unit * dt;
          tipX = pivotX + dirX * hookLen;
          tipY = pivotY + dirY * hookLen;
          drumRot += OUT_SPEED * unit * dt * 0.06;
          let got: Obj | null = null;
          let gotT = 2;
          for (const o of objs) {
            if (!o.alive || o.grabbed) continue;
            const c = closestOnSegment(o.x, o.y, pvx, pvy, tipX, tipY);
            if (c.d < o.r + hookR * 0.55 && c.t < gotT) {
              gotT = c.t;
              got = o;
            }
          }
          if (got) {
            if (got.kind === 'tnt') {
              detonate(got);
              shake = 1;
              hookMode = 'reel';
            } else {
              carried = got;
              got.grabbed = true;
              hookMode = 'reel';
              const heavy = got.wt >= 2.8;
              audio.play(heavy ? 'thud' : 'pop', { pitch: heavy ? 0.8 : 1.25, gain: 0.3 });
              if (heavy) audio.play('drop', { pitch: 0.6, gain: 0.2 });
              parts.burst(got.x, got.y, {
                count: 8,
                colors: got.kind === 'diamond' ? ['#d6f6ff', '#64d2ff'] : ['#ffe680', '#ffd60a', '#c98a2e'],
                speed: 130 * unit,
                life: 0.45,
                size: 3 * unit,
                gravity: 180,
              });
              shake = Math.max(shake, heavy ? 0.32 : 0.14);
            }
          } else if (tipY >= wellBottom + 8 * unit || tipX <= 3 || tipX >= w - 3 || hookLen > maxLen) {
            hookMode = 'reel';
            audio.play('tick', { pitch: 0.7, gain: 0.1 });
          }
        } else {
          // reeling in
          const sp = carried ? (REEL_SPEED * unit) / carried.wt : EMPTY_REEL * unit;
          hookLen -= sp * dt;
          drumRot -= sp * dt * 0.06;
          if (hookLen <= restLen) {
            hookLen = restLen;
            tipX = pivotX + dirX * hookLen;
            tipY = pivotY + dirY * hookLen;
            if (carried) collect();
            if (state === 'play') {
              hookMode = 'aim';
              swingT = 0;
              angle = 0;
              hookAngle = 0;
              dirX = 0;
              dirY = 1;
              hookLen = restLen;
              tipX = pivotX + dirX * hookLen;
              tipY = pivotY + dirY * hookLen;
            }
          } else {
            tipX = pivotX + dirX * hookLen;
            tipY = pivotY + dirY * hookLen;
            if (carried) {
              carried.x = tipX;
              carried.y = tipY + carried.r * 0.62;
            }
          }
        }
      } else if (state === 'clear') {
        clearT += dt;
        if (clearT > 1.7) setupLevel(level + 1);
      } else {
        failT += dt;
      }
    }

    /* -------------------------------- input ------------------------------- */
    pointer.onDown = () => {
      if (state === 'play') launch();
      else if (state === 'fail' && failT > 0.35) setupLevel(level);
    };

    /* --------------------------------- draw ------------------------------- */
    function blob(cx: number, cy: number, r: number, pts: number[], rot = 0) {
      ctx.beginPath();
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * TAU;
        const rr = r * pts[i];
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }

    function sparkle(x: number, y: number, s: number, a: number) {
      if (a <= 0.02) return;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, s * 0.16);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - s, y);
      ctx.lineTo(x + s, y);
      ctx.moveTo(x, y - s);
      ctx.lineTo(x, y + s);
      ctx.moveTo(x - s * 0.45, y - s * 0.45);
      ctx.lineTo(x + s * 0.45, y + s * 0.45);
      ctx.moveTo(x + s * 0.45, y - s * 0.45);
      ctx.lineTo(x - s * 0.45, y + s * 0.45);
      ctx.stroke();
      ctx.restore();
    }

    function drawGold(o: Obj, t: number) {
      const r = o.r;
      const g = ctx.createRadialGradient(o.x - r * 0.35, o.y - r * 0.4, r * 0.08, o.x, o.y, r * 1.2);
      g.addColorStop(0, '#fff8c9');
      g.addColorStop(0.42, '#ffd60a');
      g.addColorStop(1, '#a85c00');
      blob(o.x, o.y, r, o.pts, o.seed);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#7a4300';
      ctx.lineWidth = Math.max(1.4, r * 0.09);
      ctx.stroke();
      // facets
      ctx.save();
      blob(o.x, o.y, r, o.pts, o.seed);
      ctx.clip();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#fffbe0';
      ctx.lineWidth = Math.max(1, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(o.x - r * 0.5, o.y - r * 0.1);
      ctx.lineTo(o.x - r * 0.1, o.y - r * 0.55);
      ctx.lineTo(o.x + r * 0.3, o.y - r * 0.3);
      ctx.lineTo(o.x + r * 0.1, o.y + r * 0.35);
      ctx.stroke();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.ellipse(o.x - r * 0.3, o.y - r * 0.36, r * 0.3, r * 0.16, -0.6, 0, TAU);
      ctx.fill();
      ctx.restore();
      const sp = 0.5 + 0.5 * Math.sin(t * 2.6 + o.seed);
      sparkle(o.x - r * 0.3, o.y - r * 0.34, r * (0.28 + 0.16 * sp), 0.35 + 0.55 * sp);
    }

    function drawRock(o: Obj) {
      const r = o.r;
      const g = ctx.createRadialGradient(o.x - r * 0.32, o.y - r * 0.38, r * 0.08, o.x, o.y, r * 1.15);
      g.addColorStop(0, '#d7dce4');
      g.addColorStop(0.5, '#8d95a3');
      g.addColorStop(1, '#4a5160');
      blob(o.x, o.y, r, o.pts, o.seed);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#2c323d';
      ctx.lineWidth = Math.max(1.4, r * 0.09);
      ctx.stroke();
      ctx.save();
      blob(o.x, o.y, r, o.pts, o.seed);
      ctx.clip();
      ctx.strokeStyle = 'rgba(30,36,46,0.45)';
      ctx.lineWidth = Math.max(1, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(o.x - r * 0.4, o.y - r * 0.05);
      ctx.lineTo(o.x - r * 0.05, o.y + r * 0.15);
      ctx.lineTo(o.x + r * 0.15, o.y + r * 0.55);
      ctx.moveTo(o.x + r * 0.05, o.y + r * 0.12);
      ctx.lineTo(o.x + r * 0.45, o.y - r * 0.2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.ellipse(o.x - r * 0.28, o.y - r * 0.36, r * 0.26, r * 0.13, -0.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawDiamond(o: Obj, t: number) {
      const r = o.r;
      const g = ctx.createLinearGradient(o.x - r * 0.6, o.y - r * 0.6, o.x + r * 0.6, o.y + r * 0.8);
      g.addColorStop(0, '#eaffff');
      g.addColorStop(0.4, '#5fd8ff');
      g.addColorStop(0.75, '#0a84ff');
      g.addColorStop(1, '#1c4fd6');
      ctx.beginPath();
      ctx.moveTo(o.x - r * 0.56, o.y - r * 0.3);
      ctx.lineTo(o.x - r * 0.26, o.y - r * 0.64);
      ctx.lineTo(o.x + r * 0.26, o.y - r * 0.64);
      ctx.lineTo(o.x + r * 0.56, o.y - r * 0.3);
      ctx.lineTo(o.x, o.y + r * 0.78);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#d9fbff';
      ctx.lineWidth = Math.max(1.3, r * 0.09);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.beginPath();
      ctx.moveTo(o.x - r * 0.56, o.y - r * 0.3);
      ctx.lineTo(o.x + r * 0.56, o.y - r * 0.3);
      ctx.moveTo(o.x - r * 0.26, o.y - r * 0.64);
      ctx.lineTo(o.x - r * 0.16, o.y - r * 0.3);
      ctx.lineTo(o.x, o.y + r * 0.78);
      ctx.moveTo(o.x + r * 0.26, o.y - r * 0.64);
      ctx.lineTo(o.x + r * 0.16, o.y - r * 0.3);
      ctx.stroke();
      const sp = 0.5 + 0.5 * Math.sin(t * 3.4 + o.seed);
      sparkle(o.x + r * 0.22, o.y - r * 0.42, r * (0.3 + 0.22 * sp), 0.4 + 0.6 * sp);
    }

    function drawBag(o: Obj) {
      const r = o.r;
      const g = ctx.createLinearGradient(o.x - r, o.y - r, o.x + r, o.y + r);
      g.addColorStop(0, '#e0a866');
      g.addColorStop(0.55, '#b0743a');
      g.addColorStop(1, '#6f4520');
      ctx.beginPath();
      ctx.moveTo(o.x - r * 0.28, o.y - r * 0.52);
      ctx.quadraticCurveTo(o.x - r * 1.02, o.y - r * 0.2, o.x - r * 0.84, o.y + r * 0.52);
      ctx.quadraticCurveTo(o.x - r * 0.5, o.y + r * 0.98, o.x, o.y + r * 0.92);
      ctx.quadraticCurveTo(o.x + r * 0.5, o.y + r * 0.98, o.x + r * 0.84, o.y + r * 0.52);
      ctx.quadraticCurveTo(o.x + r * 1.02, o.y - r * 0.2, o.x + r * 0.28, o.y - r * 0.52);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#4c2c11';
      ctx.lineWidth = Math.max(1.4, r * 0.09);
      ctx.stroke();
      // tied neck
      ctx.fillStyle = '#8a5a2b';
      roundRectPath(ctx, o.x - r * 0.34, o.y - r * 0.78, r * 0.68, r * 0.34, r * 0.14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe9c2';
      ctx.font = `900 ${Math.round(r * 0.95)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', o.x, o.y + r * 0.16);
    }

    function drawTnt(o: Obj, t: number) {
      const r = o.r;
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(o.seed * 0.7);
      const bw = r * 1.5;
      const bh = r * 1.7;
      const g = ctx.createLinearGradient(-bw / 2, -bh / 2, bw / 2, bh / 2);
      g.addColorStop(0, '#ff5a4f');
      g.addColorStop(0.5, '#d92b22');
      g.addColorStop(1, '#8e1710');
      roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, r * 0.16);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#4d0c08';
      ctx.lineWidth = Math.max(1.3, r * 0.09);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,226,180,0.92)';
      roundRectPath(ctx, -bw * 0.34, -bh * 0.2, bw * 0.68, bh * 0.4, r * 0.08);
      ctx.fill();
      ctx.fillStyle = '#7a110b';
      ctx.font = `900 ${Math.round(r * 0.56)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('TNT', 0, r * 0.04);
      // fuse
      ctx.strokeStyle = '#3a2a1a';
      ctx.lineWidth = Math.max(1.6, r * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -bh / 2);
      ctx.quadraticCurveTo(r * 0.3, -bh * 0.72, r * 0.12, -bh * 0.86);
      ctx.stroke();
      const fl = 0.6 + 0.4 * Math.sin(t * 16 + o.seed);
      ctx.fillStyle = '#ffd60a';
      ctx.beginPath();
      ctx.arc(r * 0.12, -bh * 0.86, r * (0.16 + 0.06 * fl), 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff8a1f';
      ctx.beginPath();
      ctx.arc(r * 0.12, -bh * 0.86, r * (0.09 + 0.04 * fl), 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawObj(o: Obj, t: number) {
      if (o.kind.startsWith('gold')) drawGold(o, t);
      else if (o.kind.startsWith('rock')) drawRock(o);
      else if (o.kind === 'diamond') drawDiamond(o, t);
      else if (o.kind === 'bag') drawBag(o);
      else drawTnt(o, t);
    }

    function drawClaw(x: number, y: number, ang: number, closed: boolean) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-ang);
      const R = hookR;
      const open = closed ? 0.1 : 0.55;
      ctx.strokeStyle = '#d5dce6';
      ctx.lineWidth = Math.max(2.2, R * 0.3);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-R * 0.34, -R * 0.5);
      ctx.quadraticCurveTo(-R * (0.62 + open), R * 0.25, -R * (0.2 + open * 0.55), R * 0.98);
      ctx.moveTo(R * 0.34, -R * 0.5);
      ctx.quadraticCurveTo(R * (0.62 + open), R * 0.25, R * (0.2 + open * 0.55), R * 0.98);
      ctx.stroke();
      ctx.strokeStyle = '#aeb8c6';
      ctx.lineWidth = Math.max(1.8, R * 0.22);
      ctx.beginPath();
      ctx.moveTo(0, -R * 0.5);
      ctx.lineTo(0, R * 0.55);
      ctx.stroke();
      ctx.fillStyle = '#8a94a6';
      roundRectPath(ctx, -R * 0.58, -R * 0.8, R * 1.16, R * 0.52, R * 0.16);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      roundRectPath(ctx, -R * 0.42, -R * 0.74, R * 0.84, R * 0.16, R * 0.08);
      ctx.fill();
      ctx.restore();
    }

    function drawMiner(t: number) {
      const s = h * 0.15;
      const baseY = groundY - 1;
      const bob = Math.sin(t * 1.8) * s * 0.015;
      const look = hookMode === 'aim' ? Math.sin(angle) : dirX;
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(pivotX, baseY, s * 0.42, s * 0.08, 0, 0, TAU);
      ctx.fill();
      // legs
      ctx.fillStyle = '#3b2a1c';
      roundRectPath(ctx, pivotX - s * 0.17, baseY - s * 0.2, s * 0.13, s * 0.2, s * 0.05);
      ctx.fill();
      roundRectPath(ctx, pivotX + s * 0.04, baseY - s * 0.2, s * 0.13, s * 0.2, s * 0.05);
      ctx.fill();
      // torso (overalls)
      ctx.fillStyle = '#3d72ad';
      roundRectPath(ctx, pivotX - s * 0.21, baseY - s * 0.56 + bob, s * 0.42, s * 0.4, s * 0.12);
      ctx.fill();
      // strap + pocket
      ctx.strokeStyle = '#2c5788';
      ctx.lineWidth = Math.max(1.5, s * 0.035);
      ctx.beginPath();
      ctx.moveTo(pivotX - s * 0.12, baseY - s * 0.55 + bob);
      ctx.lineTo(pivotX - s * 0.08, baseY - s * 0.38 + bob);
      ctx.moveTo(pivotX + s * 0.12, baseY - s * 0.55 + bob);
      ctx.lineTo(pivotX + s * 0.08, baseY - s * 0.38 + bob);
      ctx.stroke();
      // head
      const hx = pivotX;
      const hy = baseY - s * 0.7 + bob;
      const hr = s * 0.2;
      ctx.fillStyle = '#f3c69f';
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, TAU);
      ctx.fill();
      // beard / mustache
      ctx.fillStyle = '#e9e2d4';
      ctx.beginPath();
      ctx.ellipse(hx, hy + hr * 0.55, hr * 0.82, hr * 0.5, 0, 0, Math.PI);
      ctx.fill();
      // eyes
      ctx.fillStyle = '#2b2118';
      const ex = clamp(look, -1, 1) * hr * 0.22;
      ctx.beginPath();
      ctx.arc(hx - hr * 0.36 + ex, hy - hr * 0.02, Math.max(1.4, hr * 0.15), 0, TAU);
      ctx.arc(hx + hr * 0.36 + ex, hy - hr * 0.02, Math.max(1.4, hr * 0.15), 0, TAU);
      ctx.fill();
      // helmet
      ctx.fillStyle = '#ffc61a';
      ctx.beginPath();
      ctx.arc(hx, hy - hr * 0.2, hr * 1.16, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = '#e0a400';
      roundRectPath(ctx, hx - hr * 1.38, hy - hr * 0.34, hr * 2.76, hr * 0.34, hr * 0.16);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.ellipse(hx - hr * 0.5, hy - hr * 0.82, hr * 0.4, hr * 0.16, -0.5, 0, TAU);
      ctx.fill();
      // lamp
      ctx.fillStyle = '#fff7cf';
      ctx.beginPath();
      ctx.arc(hx + ex * 0.6, hy - hr * 0.62, hr * 0.24, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#a97e00';
      ctx.lineWidth = Math.max(1, s * 0.025);
      ctx.stroke();
      // winch drum at the ground line
      const dw = s * 0.62;
      const dh = s * 0.2;
      const dy = baseY - dh * 0.92 + bob * 0.5;
      const dg = ctx.createLinearGradient(0, dy, 0, dy + dh);
      dg.addColorStop(0, '#5d6779');
      dg.addColorStop(1, '#2a303c');
      roundRectPath(ctx, pivotX - dw / 2, dy, dw, dh, dh * 0.45);
      ctx.fillStyle = dg;
      ctx.fill();
      ctx.strokeStyle = '#1b2029';
      ctx.lineWidth = Math.max(1, s * 0.025);
      ctx.stroke();
      // rotating wheel
      ctx.save();
      ctx.translate(pivotX, dy + dh * 0.5);
      ctx.rotate(drumRot);
      ctx.fillStyle = '#ffd60a';
      ctx.beginPath();
      ctx.arc(0, 0, dh * 0.34, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#5a4400';
      ctx.lineWidth = Math.max(1, dh * 0.14);
      ctx.beginPath();
      ctx.moveTo(-dh * 0.3, 0);
      ctx.lineTo(dh * 0.3, 0);
      ctx.moveTo(0, -dh * 0.3);
      ctx.lineTo(0, dh * 0.3);
      ctx.stroke();
      ctx.restore();
      // rope guide notch
      ctx.fillStyle = '#ffd60a';
      ctx.beginPath();
      ctx.arc(pivotX, baseY + 1, Math.max(2.2, hookR * 0.24), 0, TAU);
      ctx.fill();
    }

    function pill(x: number, y: number, pw: number, ph: number, strokeCol = 'rgba(255,255,255,0.16)') {
      roundRectPath(ctx, x, y, pw, ph, ph / 2);
      ctx.fillStyle = 'rgba(11,14,26,0.66)';
      ctx.fill();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    function drawHud(t: number) {
      const ph = clamp(h * 0.075, 24, 34);
      const pad = clamp(h * 0.035, 10, 16);
      const fs = Math.round(ph * 0.46);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const low = timeLeft < 10 && state === 'play';
      const pulse = 0.5 + 0.5 * Math.sin(t * 9);
      // timer
      ctx.font = `800 ${fs}px ${FONT}`;
      const tt = fmtTime(Math.ceil(timeLeft));
      const tw = ph * 2.15;
      const tx = w - pad - tw;
      pill(tx, pad, tw, ph, low ? `rgba(255,90,79,${0.55 + 0.45 * pulse})` : 'rgba(255,255,255,0.16)');
      // clock icon
      const cx = tx + ph * 0.52;
      const cy = pad + ph / 2;
      ctx.strokeStyle = low ? '#ff6b5e' : '#ffd60a';
      ctx.lineWidth = Math.max(1.6, ph * 0.075);
      ctx.beginPath();
      ctx.arc(cx, cy, ph * 0.22, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - ph * 0.12);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + ph * 0.1, cy + ph * 0.05);
      ctx.stroke();
      ctx.fillStyle = low ? '#ff8d82' : '#ffffff';
      ctx.fillText(tt, cx + ph * 0.36, cy + 1);
      // level pill
      const lv = `LV ${level + 1}`;
      const lw = ctx.measureText(lv).width + ph * 1.1;
      const lx = tx - lw - 8;
      pill(lx, pad, lw, ph, 'rgba(255,214,10,0.4)');
      ctx.fillStyle = '#ffd60a';
      ctx.textAlign = 'center';
      ctx.fillText(lv, lx + lw / 2, pad + ph / 2 + 1);
      // quota pill (score / quota)
      const sc = `${score}/${quota}`;
      const sw = ctx.measureText(sc).width + ph * 1.1;
      const sx = lx - sw - 8;
      if (sx > 8) {
        pill(sx, pad, sw, ph, 'rgba(255,255,255,0.2)');
        ctx.fillStyle = score >= quota ? '#7bf08e' : '#fff3c4';
        ctx.fillText(sc, sx + sw / 2, pad + ph / 2 + 1);
      }
    }

    function drawOverlay() {
      if (state === 'play') return;
      const k = state === 'clear' ? clamp(clearT / 0.25, 0, 1) : easeOutCubic(clamp(failT / 0.3, 0, 1));
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgba(5,7,16,0.5)';
      ctx.fillRect(0, 0, w, h);
      const bw = Math.min(w * 0.78, 430);
      const bh = Math.min(h * 0.34, 140);
      const bx = (w - bw) / 2;
      const by = (h - bh) / 2;
      roundRectPath(ctx, bx, by, bw, bh, Math.min(20, bh * 0.16));
      ctx.fillStyle = 'rgba(16,20,38,0.94)';
      ctx.fill();
      ctx.strokeStyle = state === 'clear' ? 'rgba(255,214,10,0.8)' : 'rgba(255,90,79,0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = state === 'clear' ? '#ffd60a' : '#ff7a6e';
      const f1 = Math.round(clamp(bh * 0.3, 16, 34));
      ctx.font = `800 ${f1}px ${FONT}`;
      ctx.fillText(state === 'clear' ? `Level ${level + 1} complete!` : 'Out of time!', w / 2, by + bh * 0.36);
      const f2 = Math.round(clamp(bh * 0.17, 11, 17));
      ctx.font = `600 ${f2}px ${FONT}`;
      ctx.fillStyle = '#e6ebf5';
      if (state === 'clear') {
        ctx.fillText(`${score} gold  ·  next mine is deeper…`, w / 2, by + bh * 0.68);
      } else {
        ctx.fillText(`${score} / ${quota} gold`, w / 2, by + bh * 0.62);
        ctx.fillStyle = `rgba(255,255,255,${0.65 + 0.35 * Math.sin(time * 5)})`;
        ctx.fillText('Tap or press Space to retry', w / 2, by + bh * 0.82);
      }
      ctx.restore();
    }

    function draw(dt: number, t: number) {
      void dt;
      ctx.save();
      if (shake > 0.01 && !api.reducedMotion) {
        const m = shake * shake * 7 * unit;
        ctx.translate(Math.sin(t * 71) * m, Math.cos(t * 57) * m);
      }

      // ---- night sky band above the surface
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, '#111831');
      sky.addColorStop(0.6, '#33224c');
      sky.addColorStop(1, '#7d3f53');
      ctx.fillStyle = sky;
      ctx.fillRect(-20, -20, w + 40, groundY + 24);
      for (const s of stars) {
        const a = 0.3 + 0.45 * Math.sin(t * 1.6 + s.ph);
        if (a <= 0.05) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fff3d6';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const glowR = Math.max(w * 0.24, h * 0.34);
      const glow = ctx.createRadialGradient(pivotX, groundY - h * 0.03, 2, pivotX, groundY - h * 0.03, glowR);
      glow.addColorStop(0, 'rgba(255,190,90,0.36)');
      glow.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-20, -20, w + 40, groundY + 24);

      // ---- underground earth
      const earth = ctx.createLinearGradient(0, groundY, 0, h);
      earth.addColorStop(0, '#8f5a29');
      earth.addColorStop(0.3, '#70411d');
      earth.addColorStop(0.7, '#4a2814');
      earth.addColorStop(1, '#2a160c');
      ctx.fillStyle = earth;
      ctx.fillRect(-20, groundY, w + 40, h - groundY + 20);
      // strata
      ctx.fillStyle = 'rgba(24,11,5,0.18)';
      for (let i = 1; i <= 3; i++) {
        const y0 = groundY + ((h - groundY) * i) / 4;
        ctx.beginPath();
        ctx.moveTo(0, y0);
        for (let x = 0; x <= w; x += w / 8) ctx.lineTo(x, y0 + Math.sin(x * 0.012 + i * 2.1) * h * 0.014);
        ctx.lineTo(w, y0 + h * 0.06);
        ctx.lineTo(0, y0 + h * 0.06);
        ctx.closePath();
        ctx.fill();
      }
      // pebbles
      ctx.fillStyle = '#ffe2b8';
      for (const p of pebbles) {
        ctx.globalAlpha = p.a;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // faint light cone under the winch
      const cone = ctx.createLinearGradient(0, groundY, 0, wellBottom);
      cone.addColorStop(0, 'rgba(255,214,10,0.10)');
      cone.addColorStop(1, 'rgba(255,214,10,0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(pivotX - w * 0.05, groundY);
      ctx.lineTo(pivotX + w * 0.05, groundY);
      ctx.lineTo(pivotX + w * 0.34, wellBottom);
      ctx.lineTo(pivotX - w * 0.34, wellBottom);
      ctx.closePath();
      ctx.fill();

      // ---- objects on the ground (not carried)
      for (const o of objs) {
        if (!o.alive || o.grabbed) continue;
        drawObj(o, t);
      }

      // ---- rope + carried object + claw
      ctx.strokeStyle = '#f0e0b0';
      ctx.lineWidth = Math.max(2, 2.6 * unit);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,80,30,0.5)';
      ctx.lineWidth = Math.max(1, 1 * unit);
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      if (carried) drawObj(carried, t);
      drawClaw(tipX, tipY, hookAngle, !!carried);

      // ---- surface line
      const surf = ctx.createLinearGradient(0, groundY - 4, 0, groundY + 9);
      surf.addColorStop(0, '#ffd166');
      surf.addColorStop(0.5, '#b9781f');
      surf.addColorStop(1, '#6b3d14');
      ctx.fillStyle = surf;
      ctx.fillRect(-20, groundY - 4, w + 40, 12);

      // ---- miner + winch
      drawMiner(t);

      // ---- particles
      parts.draw(ctx);

      // ---- floating texts
      for (const f of floats) {
        const k = 1 - f.t / f.max;
        ctx.save();
        ctx.globalAlpha = clamp(k * 1.6, 0, 1);
        const pop = 1 + 0.35 * (1 - clamp(f.t / 0.16, 0, 1));
        ctx.font = `800 ${Math.round(clamp(19 * unit, 14, 24) * pop)}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20,10,4,0.85)';
        ctx.strokeText(f.txt, f.x, f.y);
        ctx.fillStyle = f.col;
        ctx.fillText(f.txt, f.x, f.y);
        ctx.restore();
      }

      if (flash > 0.01) {
        ctx.fillStyle = `rgba(255,200,120,${flash * 0.35})`;
        ctx.fillRect(-20, -20, w + 40, h + 40);
      }
      ctx.restore();

      drawHud(t);
      drawOverlay();
    }

    /* ------------------------------- frame loop --------------------------- */
    api.onFrame((dt, t) => {
      const nw = api.stage.width;
      const nh = api.stage.height;
      if (nw !== w || nh !== h) applyLayout(nw, nh);
      if (keys.consume('Space', 'Enter')) {
        if (state === 'play') launch();
        else if (state === 'fail' && failT > 0.35) setupLevel(level);
      }
      step(dt);
      draw(dt, t);
    });

    setupLevel(0);
    api.hint('Click, tap or press Space when the claw swings toward gold');

    return {
      destroy() {
        parts.clear();
        floats = [];
        objs = [];
      },
    };
  },
};

export default game;

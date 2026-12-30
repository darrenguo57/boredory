import type { GameApi, GameModule } from './types';
import { clamp, easeOutBack, easeOutCubic, hexToRgba, lerp, pick, rand, randInt, roundRectPath } from '../lib/math';
import { Particles } from '../lib/particles';

const COLS = 22;
const ROWS = 14;
const EMPTY = 0;
const DIRT = 1;
const STONE = 2;
const WATER = 3;
const PIPE = 4;
const TICK = 0.06;
const DIG_R = 1.05;
const SPAWN_EVERY = 0.36;
const MAX_WATER = 46;

interface LevelDef {
  name: string;
  goal: number;
  spouts: number[];
  rows: string[];
}

const FULL = '#'.repeat(22);
const POOL = 'S~~~~S' + '.'.repeat(16);

const LEVELS: LevelDef[] = [
  {
    // 1 — a straight, forgiving channel with a pre-cut trickle under the tap
    name: 'First Drip',
    goal: 12,
    spouts: [2],
    rows: [
      POOL,
      POOL,
      '####.' + '#'.repeat(17),
      '####.' + '#'.repeat(17),
      '####.' + '#'.repeat(17),
      FULL,
      FULL,
      FULL,
      FULL,
      FULL,
      FULL,
      FULL,
      FULL,
      '#'.repeat(15) + 'PP' + '#'.repeat(5),
    ],
  },
  {
    // 2 — stone shelves force an S-shaped route: right, down, left, down
    name: 'Zigzag',
    goal: 16,
    spouts: [2],
    rows: [
      POOL,
      POOL,
      FULL,
      FULL,
      'S'.repeat(14) + '#'.repeat(8),
      FULL,
      FULL,
      FULL,
      '#'.repeat(8) + 'S'.repeat(14),
      FULL,
      FULL,
      FULL,
      FULL,
      '##PP' + '#'.repeat(18),
    ],
  },
  {
    // 3 — boulders scattered through the soil
    name: 'Stone Garden',
    goal: 18,
    spouts: [2],
    rows: [
      POOL,
      POOL,
      FULL,
      FULL,
      '#'.repeat(9) + 'SS' + '#'.repeat(11),
      '#'.repeat(9) + 'SS' + '#'.repeat(11),
      '#'.repeat(14) + 'SS' + '#'.repeat(6),
      '#'.repeat(14) + 'SS' + '#'.repeat(6),
      '#'.repeat(5) + 'SS' + '#'.repeat(15),
      '#'.repeat(5) + 'SS' + '#'.repeat(15),
      '#'.repeat(10) + 'SS' + '#'.repeat(10),
      FULL,
      FULL,
      '#'.repeat(17) + 'PP' + '#'.repeat(3),
    ],
  },
  {
    // 4 — two taps, one central pipe and a stone pillar between them
    name: 'Twin Pools',
    goal: 20,
    spouts: [2, 19],
    rows: [
      'S~~~~S' + '.'.repeat(10) + 'S~~~~S',
      'S~~~~S' + '.'.repeat(10) + 'S~~~~S',
      FULL,
      FULL,
      FULL,
      '#'.repeat(10) + 'SS' + '#'.repeat(10),
      '#'.repeat(10) + 'SS' + '#'.repeat(10),
      '#'.repeat(10) + 'SS' + '#'.repeat(10),
      '#'.repeat(10) + 'SS' + '#'.repeat(10),
      '#'.repeat(10) + 'SS' + '#'.repeat(10),
      FULL,
      FULL,
      FULL,
      '#'.repeat(10) + 'PP' + '#'.repeat(10),
    ],
  },
  {
    // 5 — a stepped stone funnel narrows to a two-cell neck above the pipe
    name: 'Funnel Falls',
    goal: 22,
    spouts: [2],
    rows: [
      POOL,
      POOL,
      FULL,
      FULL,
      '#'.repeat(5) + 'S' + '#'.repeat(10) + 'S' + '#'.repeat(5),
      '#'.repeat(6) + 'S' + '#'.repeat(8) + 'S' + '#'.repeat(6),
      '#'.repeat(7) + 'S' + '#'.repeat(6) + 'S' + '#'.repeat(7),
      '#'.repeat(8) + 'S' + '#'.repeat(4) + 'S' + '#'.repeat(8),
      'S'.repeat(10) + '##' + 'S'.repeat(10),
      FULL,
      FULL,
      FULL,
      FULL,
      '#'.repeat(10) + 'PP' + '#'.repeat(10),
    ],
  },
  {
    // 6 — stone comb on top, a long shelf below, pipe tucked in the bottom-left
    name: 'Deep Well',
    goal: 24,
    spouts: [2],
    rows: [
      POOL,
      POOL,
      FULL,
      FULL,
      '####S###S###S###S#####',
      '####S###S###S###S#####',
      '####S###S###S###S#####',
      FULL,
      FULL,
      'S'.repeat(16) + '#'.repeat(6),
      FULL,
      FULL,
      FULL,
      '#PP' + '#'.repeat(19),
    ],
  },
];

const DIRT_TOP = ['#b57d48', '#a8713e', '#9d683a'];
const DIRT_MID = ['#9a6538', '#8f5c33', '#85542e'];
const DIRT_LOW = ['#81502c', '#774828', '#6d4124'];
const DIRT_DEEP = ['#6a3f23', '#5f381f', '#55321c'];
const DIRT_BITS = ['#a0673a', '#8a562f', '#c08a55', '#6f4626'];
const SPLASH = ['#8fd8ff', '#0a84ff', '#ffffff', '#c7ecff'];
const CONFETTI = ['#0a84ff', '#64d2ff', '#ffd23f', '#ff7ab6', '#7cf29a', '#ffffff'];
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage, keys } = api;
    const particles = new Particles(420);

    // ---------- state ----------
    let levelIdx = clamp(Math.round(storage.get<number>('dig-water:level', 0)) || 0, 0, LEVELS.length - 1);
    let def: LevelDef = LEVELS[levelIdx];
    let grid = new Uint8Array(0);
    let rowsN = 0;
    let topPad = 0;
    let goal = def.goal;
    let collected = 0;
    let nextIdx = 0;
    let phase: 'play' | 'clear' = 'play';
    let clearT = 0;
    let tickAcc = 0;
    let tickN = 0;
    let spawnAcc = 0;
    let duckPop = 0;
    let shake = 0;
    let time = 0;
    let lastDigSfx = -1;
    let lastStoneSfx = -1;
    let lastCollectSfx = -1;
    let lastTickSfx = -1;
    let drops: { x: number; t: number }[] = [];
    let pipeMinC = 15;
    let pipeMaxC = 16;
    let pipeRow = ROWS - 1;
    let pipeExt: { c: number; r: number }[] = [];

    // layout
    let layoutW = 0;
    let layoutH = 0;
    let cell = 30;
    let gridX = 0;
    let gridY = 0;
    let gridW = COLS * 30;
    let gridH = ROWS * 30;
    let topStrip = 40;
    let resetRect = { x: 0, y: 0, w: 70, h: 28 };
    let hoverX = -1;
    let hoverY = -1;

    function hash2(c: number, r: number, s = 0): number {
      let n = (c * 374761393 + r * 668265263 + s * 144665) | 0;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      n ^= n >>> 16;
      return (n >>> 0) / 4294967296;
    }

    function resizeGrid(newRows: number, newTop: number) {
      if (newRows === rowsN && newTop === topPad && grid.length === COLS * newRows) return;
      const next = new Uint8Array(COLS * newRows);
      if (grid.length > 0 && grid.length === COLS * rowsN) {
        for (let r = 0; r < ROWS; r++) {
          const src = (topPad + r) * COLS;
          const dst = (newTop + r) * COLS;
          if (src + COLS <= grid.length) next.set(grid.subarray(src, src + COLS), dst);
        }
      }
      // bedrock padding below the playfield
      for (let r = newTop + ROWS; r < newRows; r++) {
        for (let c = 0; c < COLS; c++) next[r * COLS + c] = STONE;
      }
      grid = next;
      rowsN = newRows;
      topPad = newTop;
    }

    function carvePipe() {
      pipeExt = [];
      for (let c = pipeMinC; c <= pipeMaxC; c++) {
        for (let k = 1; k <= 3; k++) {
          const r = pipeRow + k;
          if (r >= rowsN) break;
          grid[r * COLS + c] = EMPTY;
          pipeExt.push({ c, r });
        }
      }
    }

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      topStrip = Math.round(clamp(h * 0.09, 30, 50));
      const botStrip = Math.round(clamp(h * 0.022, 6, 16));
      const padX = clamp(w * 0.018, 6, 18);
      const padY = clamp(h * 0.014, 4, 12);
      const availW = w - padX * 2;
      const availH = h - topStrip - botStrip - padY * 2;
      const cellByW = availW / COLS;
      const fit = Math.floor(availH / cellByW);
      let newRows: number;
      let newTop: number;
      if (fit < ROWS) {
        cell = Math.floor(availH / ROWS);
        newRows = ROWS;
        newTop = 0;
      } else {
        cell = Math.floor(cellByW);
        const extra = Math.min(fit - ROWS, 16);
        newTop = Math.round(extra * 0.45);
        newRows = ROWS + extra;
      }
      cell = Math.max(6, cell);
      resizeGrid(newRows, newTop);
      gridW = cell * COLS;
      gridH = cell * rowsN;
      gridX = Math.round((w - gridW) / 2);
      gridY = Math.round(topStrip + padY + (availH - gridH) / 2);
      const ch = Math.round(clamp(topStrip * 0.68, 20, 32));
      const cw = Math.round(ch * 2.75);
      resetRect = { x: Math.round(w - padX - cw), y: Math.round((topStrip - ch) / 2), w: cw, h: ch };
      carvePipe();
    }

    function loadLevel(idx: number) {
      levelIdx = idx;
      def = LEVELS[idx];
      goal = def.goal;
      collected = 0;
      phase = 'play';
      clearT = 0;
      tickAcc = 0;
      tickN = 0;
      spawnAcc = 0;
      duckPop = 0;
      shake = 0;
      drops = [];
      particles.clear();
      grid.fill(EMPTY);
      // bedrock padding below the playfield
      for (let r = topPad + ROWS; r < rowsN; r++) {
        for (let c = 0; c < COLS; c++) grid[r * COLS + c] = STONE;
      }
      pipeMinC = COLS;
      pipeMaxC = 0;
      pipeRow = ROWS - 1;
      for (let r = 0; r < ROWS; r++) {
        const row = def.rows[r] ?? '';
        for (let c = 0; c < COLS; c++) {
          const ch = row[c] ?? '.';
          const v = ch === '#' ? DIRT : ch === 'S' ? STONE : ch === '~' ? WATER : ch === 'P' ? PIPE : EMPTY;
          grid[(topPad + r) * COLS + c] = v;
          if (v === PIPE) {
            pipeMinC = Math.min(pipeMinC, c);
            pipeMaxC = Math.max(pipeMaxC, c);
            pipeRow = r;
          }
        }
      }
      if (pipeMinC > pipeMaxC) {
        pipeMinC = 15;
        pipeMaxC = 16;
      }
      carvePipe();
      storage.set('dig-water:level', idx);
      api.setScore('Water', `${collected} / ${goal}`);
      api.setProgress(0);
      api.hint('Drag to dig a channel for the water');
    }

    // ---------- digging ----------
    function spawnDirt(c: number, r: number) {
      const count = api.reducedMotion ? 2 : randInt(4, 6);
      particles.burst(gridX + (c + 0.5) * cell, gridY + (r + 0.5) * cell, {
        count,
        colors: DIRT_BITS,
        speed: cell * 4.2,
        spread: Math.PI * 1.5,
        angle: -Math.PI / 2,
        life: 0.55,
        size: Math.max(2, cell * 0.13),
        gravity: cell * 26,
        drag: 0.985,
        shape: 'square',
      });
    }

    function digAt(px: number, py: number) {
      if (phase !== 'play') return;
      if (px < gridX || px > gridX + gridW || py < gridY || py > gridY + gridH) return;
      const gx = (px - gridX) / cell;
      const gy = (py - gridY) / cell;
      const c0 = Math.max(0, Math.floor(gx - DIG_R));
      const c1 = Math.min(COLS - 1, Math.floor(gx + DIG_R));
      const r0 = Math.max(topPad, Math.floor(gy - DIG_R));
      const r1 = Math.min(topPad + ROWS - 1, Math.floor(gy + DIG_R));
      let dug = 0;
      let stoneHit = false;
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const dx = c + 0.5 - gx;
          const dy = r + 0.5 - gy;
          if (dx * dx + dy * dy > DIG_R * DIG_R) continue;
          const i = r * COLS + c;
          const v = grid[i];
          if (v === DIRT) {
            grid[i] = EMPTY;
            dug++;
            spawnDirt(c, r);
          } else if (v === STONE) {
            stoneHit = true;
          }
        }
      }
      if (dug > 0) {
        if (time - lastDigSfx > 0.065) {
          lastDigSfx = time;
          audio.play('thud', { pitch: rand(0.9, 1.25) + Math.min(dug, 6) * 0.035, gain: 0.13 });
          audio.noise({ freq: rand(1100, 2000), dur: 0.05, gain: 0.07, q: 1.3 });
        }
        if (!api.reducedMotion) shake = Math.min(1.6, shake + dug * 0.09);
      } else if (stoneHit && time - lastStoneSfx > 0.14) {
        lastStoneSfx = time;
        audio.play('click', { pitch: 0.55, gain: 0.09 });
        if (!api.reducedMotion) shake = Math.min(1.6, shake + 0.12);
      }
    }

    // ---------- water simulation ----------
    function collectAt(c: number, r: number): boolean {
      collected++;
      duckPop = 1;
      particles.burst(gridX + (c + 0.5) * cell, gridY + (r + 0.5) * cell, {
        count: api.reducedMotion ? 3 : 7,
        colors: SPLASH,
        speed: cell * 5,
        spread: Math.PI * 1.3,
        angle: -Math.PI / 2,
        life: 0.5,
        size: Math.max(1.5, cell * 0.1),
        gravity: cell * 14,
        drag: 0.98,
      });
      if (time - lastCollectSfx > 0.045) {
        lastCollectSfx = time;
        audio.play('drop', { pitch: 1 + (collected % 7) * 0.055, gain: 0.16 });
      }
      api.setScore('Water', `${collected} / ${goal}`);
      api.setProgress(clamp(collected / goal, 0, 1));
      if (collected >= goal) {
        clearLevel();
        return true;
      }
      return false;
    }

    function clearLevel() {
      if (phase !== 'play') return;
      phase = 'clear';
      clearT = 0;
      nextIdx = (levelIdx + 1) % LEVELS.length;
      storage.set('dig-water:level', nextIdx);
      audio.play('success');
      audio.play('chime', { pitch: 1.18, gain: 0.22 });
      const cx = gridX + gridW * 0.5;
      const cy = gridY + gridH * 0.38;
      const n = api.reducedMotion ? 16 : 64;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI * (0.15 + Math.random() * 0.7);
        const sp = cell * rand(6, 14);
        particles.spawn({
          x: cx + rand(-gridW * 0.22, gridW * 0.22),
          y: cy + rand(-cell, cell),
          vx: Math.cos(a) * sp * rand(0.4, 1),
          vy: Math.sin(a) * sp,
          gravity: cell * 22,
          drag: 0.985,
          max: rand(1.1, 2.2),
          size: Math.max(2, cell * rand(0.1, 0.22)),
          color: pick(CONFETTI),
          shape: 'square',
          rot: rand(0, 6.28),
          vr: rand(-12, 12),
        });
      }
    }

    function stepWater() {
      const bias = tickN % 2 === 0 ? 1 : -1;
      tickN++;
      let fell = false;
      // bottom-up so a cell never moves twice; columns walked against the bias so sideways trains advance once
      for (let r = rowsN - 1; r >= 0; r--) {
        for (let k = 0; k < COLS; k++) {
          const c = bias > 0 ? COLS - 1 - k : k;
          const i = r * COLS + c;
          if (grid[i] !== WATER) continue;
          if (r + 1 >= rowsN) continue;
          const b = i + COLS;
          const below = grid[b];
          if (below === PIPE) {
            grid[i] = EMPTY;
            if (collectAt(c, r + 1)) return;
            continue;
          }
          if (below === EMPTY) {
            grid[b] = WATER;
            grid[i] = EMPTY;
            fell = true;
            continue;
          }
          // 1) slide diagonally down (or straight into the pipe mouth beside it)
          let moved = false;
          for (let s = 0; s < 2 && !moved; s++) {
            const d = s === 0 ? bias : -bias;
            const nc = c + d;
            if (nc < 0 || nc >= COLS) continue;
            const side = r * COLS + nc;
            if (grid[side] !== EMPTY) continue;
            const diag = (r + 1) * COLS + nc;
            const dv = grid[diag];
            if (dv === EMPTY) {
              grid[diag] = WATER;
              grid[i] = EMPTY;
              moved = true;
            } else if (dv === PIPE) {
              grid[i] = EMPTY;
              if (collectAt(nc, r + 1)) return;
              moved = true;
            }
          }
          if (moved) continue;
          // 2) resting on other water: step aside only where it can tumble down on the next tick
          if (below === WATER) {
            let stepped = false;
            for (let s = 0; s < 2 && !stepped; s++) {
              const d = s === 0 ? bias : -bias;
              const nc = c + d;
              const nc2 = c + 2 * d;
              if (nc < 0 || nc >= COLS || nc2 < 0 || nc2 >= COLS) continue;
              if (grid[r * COLS + nc] !== EMPTY) continue;
              const dv = grid[(r + 1) * COLS + nc2];
              if (dv === EMPTY || dv === PIPE) {
                grid[r * COLS + nc] = WATER;
                grid[i] = EMPTY;
                stepped = true;
              }
            }
            if (stepped) continue;
          }
          // 3) on solid ground (or a stalled pile): walk along this row to the nearest drop
          let bestD = 0;
          let bestK = COLS + 1;
          for (let s = 0; s < 2; s++) {
            const d = s === 0 ? bias : -bias;
            for (let k2 = 1; k2 < COLS; k2++) {
              const nc = c + d * k2;
              if (nc < 0 || nc >= COLS) break;
              if (grid[r * COLS + nc] !== EMPTY) break;
              const dv = grid[(r + 1) * COLS + nc];
              if (dv === EMPTY || dv === PIPE) {
                if (k2 < bestK) {
                  bestK = k2;
                  bestD = d;
                }
                break;
              }
            }
          }
          if (bestD !== 0) {
            grid[r * COLS + c + bestD] = WATER;
            grid[i] = EMPTY;
          }
        }
      }
      if (fell && time - lastTickSfx > 0.11) {
        lastTickSfx = time;
        audio.play('tick', { pitch: rand(0.8, 1.15), gain: 0.035 });
      }
    }

    function spawnFromSpouts() {
      let total = 0;
      for (let i = 0; i < grid.length; i++) if (grid[i] === WATER) total++;
      if (total >= MAX_WATER) return;
      for (const sc of def.spouts) {
        const i = topPad * COLS + sc;
        if (grid[i] === EMPTY) {
          grid[i] = WATER;
          drops.push({ x: gridX + (sc + 0.5) * cell, t: 0 });
          audio.play('drop', { pitch: rand(1.35, 1.6), gain: 0.05 });
          break;
        }
      }
    }

    // ---------- input ----------
    const inReset = (x: number, y: number) =>
      x >= resetRect.x && x <= resetRect.x + resetRect.w && y >= resetRect.y && y <= resetRect.y + resetRect.h;

    function resetLevel() {
      audio.play('click', { pitch: 1.05, gain: 0.14 });
      loadLevel(levelIdx);
    }

    pointer.onDown = (p) => {
      hoverX = p.x;
      hoverY = p.y;
      if (inReset(p.x, p.y)) {
        resetLevel();
        return;
      }
      if (phase === 'play') digAt(p.x, p.y);
    };
    pointer.onMove = (p) => {
      hoverX = p.x;
      hoverY = p.y;
      if (!p.down || phase !== 'play') return;
      if (inReset(p.x, p.y)) return;
      const span = Math.hypot(p.x - p.px, p.y - p.py);
      if (span < 0.5) return;
      const stepPx = Math.max(1.5, cell * 0.3);
      const n = Math.max(1, Math.ceil(span / stepPx));
      for (let i = 1; i <= n; i++) digAt(p.px + ((p.x - p.px) * i) / n, p.py + ((p.y - p.py) * i) / n);
    };
    pointer.onHover = (x, y) => {
      hoverX = x;
      hoverY = y;
    };

    // ---------- drawing: terrain & water ----------
    function drawDirtCell(c: number, r: number) {
      const cx = gridX + c * cell;
      const cy = gridY + r * cell;
      const lr = r - topPad;
      const band = lr < 3 ? DIRT_TOP : lr < 6 ? DIRT_MID : lr < 10 ? DIRT_LOW : DIRT_DEEP;
      const h1 = hash2(c, r, 1);
      ctx.fillStyle = band[Math.min(2, (h1 * 3) | 0)];
      ctx.fillRect(cx, cy, cell + 0.6, cell + 0.6);
      const h2 = hash2(c, r, 2);
      if (h2 > 0.55) {
        ctx.fillStyle = h2 > 0.8 ? 'rgba(255,225,180,0.08)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(cx, cy, cell + 0.6, cell + 0.6);
      }
      const h3 = hash2(c, r, 3);
      if (h3 > 0.7) {
        const px = cx + cell * (0.25 + hash2(c, r, 4) * 0.5);
        const py = cy + cell * (0.28 + hash2(c, r, 5) * 0.44);
        const rot = hash2(c, r, 6) * 3;
        ctx.fillStyle = 'rgba(35,18,6,0.24)';
        ctx.beginPath();
        ctx.ellipse(px, py, cell * 0.15, cell * 0.1, rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,228,190,0.18)';
        ctx.beginPath();
        ctx.ellipse(px - cell * 0.035, py - cell * 0.035, cell * 0.08, cell * 0.045, rot, 0, Math.PI * 2);
        ctx.fill();
      }
      if (r > 0) {
        const above = grid[(r - 1) * COLS + c];
        if (above !== DIRT && above !== STONE && above !== PIPE) {
          const hl = Math.max(1.5, cell * 0.09);
          ctx.fillStyle = 'rgba(255,224,175,0.3)';
          ctx.fillRect(cx, cy, cell + 0.6, hl);
          ctx.fillStyle = 'rgba(0,0,0,0.13)';
          ctx.fillRect(cx, cy + hl, cell + 0.6, Math.max(1, cell * 0.05));
        }
      }
    }

    function drawStoneCell(c: number, r: number, bedrock: boolean) {
      const cx = gridX + c * cell;
      const cy = gridY + r * cell;
      const h1 = hash2(c, r, 21);
      if (bedrock) {
        ctx.fillStyle = h1 > 0.5 ? '#2a323d' : '#232b35';
        ctx.fillRect(cx, cy, cell + 0.6, cell + 0.6);
        ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fillRect(cx, cy, cell + 0.6, Math.max(1, cell * 0.06));
        if (h1 > 0.68) {
          ctx.strokeStyle = 'rgba(140,160,185,0.16)';
          ctx.lineWidth = Math.max(1, cell * 0.04);
          ctx.beginPath();
          ctx.moveTo(cx + cell * 0.2, cy + cell * 0.62);
          ctx.lineTo(cx + cell * 0.45, cy + cell * 0.36);
          ctx.lineTo(cx + cell * 0.72, cy + cell * 0.56);
          ctx.stroke();
        }
        return;
      }
      const inset = Math.max(1, cell * 0.055);
      roundRectPath(ctx, cx + inset, cy + inset, cell - inset * 2, cell - inset * 2, Math.max(2, cell * 0.2));
      ctx.fillStyle = h1 > 0.5 ? '#8f99aa' : '#828d9e';
      ctx.fill();
      ctx.strokeStyle = 'rgba(28,36,50,0.55)';
      ctx.lineWidth = Math.max(1, cell * 0.05);
      ctx.stroke();
      // top bevel
      roundRectPath(ctx, cx + cell * 0.17, cy + cell * 0.12, cell * 0.66, cell * 0.16, cell * 0.08);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fill();
      // cracks
      const hc = hash2(c, r, 22);
      if (hc > 0.3) {
        ctx.strokeStyle = 'rgba(26,34,46,0.5)';
        ctx.lineWidth = Math.max(1, cell * 0.05);
        ctx.beginPath();
        ctx.moveTo(cx + cell * (0.2 + hc * 0.22), cy + cell * (0.26 + hash2(c, r, 23) * 0.18));
        ctx.lineTo(cx + cell * (0.46 + hash2(c, r, 24) * 0.16), cy + cell * (0.5 + hash2(c, r, 25) * 0.1));
        ctx.lineTo(cx + cell * (0.6 + hash2(c, r, 26) * 0.24), cy + cell * (0.72 + hash2(c, r, 27) * 0.14));
        ctx.stroke();
      }
    }

    function drawPipeCell(c: number, r: number) {
      const cx = gridX + c * cell;
      const cy = gridY + r * cell;
      ctx.fillStyle = '#0a1017';
      ctx.fillRect(cx, cy, cell + 0.6, cell + 0.6);
      ctx.fillStyle = 'rgba(10,132,255,0.26)';
      ctx.fillRect(cx, cy, cell + 0.6, cell + 0.6);
      const lip = Math.max(2.5, cell * 0.17);
      if (c === 0 || grid[r * COLS + c - 1] !== PIPE) {
        ctx.fillStyle = '#b4bfcd';
        roundRectPath(ctx, cx - lip * 0.25, cy - lip * 0.3, lip, cell + lip * 0.6, lip * 0.4);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(cx + lip * 0.15, cy, Math.max(1, lip * 0.2), cell);
      }
      if (c === COLS - 1 || grid[r * COLS + c + 1] !== PIPE) {
        ctx.fillStyle = '#8b97a7';
        roundRectPath(ctx, cx + cell - lip * 0.75, cy - lip * 0.3, lip, cell + lip * 0.6, lip * 0.4);
        ctx.fill();
      }
      if (r === 0 || grid[(r - 1) * COLS + c] !== PIPE) {
        ctx.fillStyle = '#ccd4de';
        roundRectPath(ctx, cx - lip * 0.1, cy - lip * 0.55, cell + lip * 0.2, lip, lip * 0.45);
        ctx.fill();
        ctx.fillStyle = 'rgba(32,44,60,0.4)';
        ctx.fillRect(cx, cy + lip * 0.15, cell, Math.max(1, lip * 0.3));
      }
    }

    function drawPipeExtCell(c: number, r: number, first: boolean) {
      const cx = gridX + c * cell;
      const cy = gridY + r * cell;
      ctx.fillStyle = '#0a1017';
      ctx.fillRect(cx, cy, cell + 0.6, cell + 0.6);
      ctx.fillStyle = 'rgba(10,132,255,0.2)';
      ctx.fillRect(cx, cy, cell + 0.6, cell + 0.6);
      const lip = Math.max(2.5, cell * 0.17);
      ctx.fillStyle = '#8b97a7';
      roundRectPath(ctx, cx - lip * 0.25, cy, lip, cell + 0.6, lip * 0.3);
      ctx.fill();
      roundRectPath(ctx, cx + cell - lip * 0.75, cy, lip, cell + 0.6, lip * 0.3);
      ctx.fill();
      if (first) {
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(cx + lip * 0.6, cy + cell * 0.3, cell - lip * 1.2, Math.max(1.5, cell * 0.12));
      }
    }

    function drawWater(t: number) {
      const inset = Math.max(0.6, cell * 0.045);
      const rad = Math.max(2, cell * 0.26);
      for (let r = topPad; r < topPad + ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (grid[r * COLS + c] !== WATER) continue;
          const cx = gridX + c * cell;
          const cy = gridY + r * cell;
          const wob = Math.sin(t * 3.2 + c * 0.85 + r * 0.7) * 0.5 + 0.5;
          roundRectPath(ctx, cx + inset, cy + inset, cell - inset * 2, cell - inset * 2, rad);
          ctx.fillStyle = wob > 0.5 ? '#1b8dff' : '#1483f2';
          ctx.fill();
          const topOpen = r === topPad || grid[(r - 1) * COLS + c] !== WATER;
          if (topOpen) {
            ctx.save();
            roundRectPath(ctx, cx + inset, cy + inset, cell - inset * 2, cell - inset * 2, rad);
            ctx.clip();
            ctx.fillStyle = 'rgba(160,225,255,0.9)';
            ctx.fillRect(cx, cy, cell + 0.6, Math.max(1.5, cell * 0.17));
            ctx.fillStyle = 'rgba(255,255,255,0.5)';
            ctx.beginPath();
            ctx.ellipse(cx + cell * (0.3 + wob * 0.22), cy + cell * 0.28, cell * (0.16 + wob * 0.08), Math.max(0.8, cell * 0.055), 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else {
            ctx.fillStyle = `rgba(255,255,255,${0.1 + wob * 0.14})`;
            ctx.beginPath();
            ctx.arc(cx + cell * (0.3 + wob * 0.12), cy + cell * 0.38, Math.max(0.8, cell * 0.07), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    function drawFaucet(sc: number) {
      const fx = gridX + (sc + 0.5) * cell;
      const fy = gridY + topPad * cell;
      const fw = Math.max(6, cell * 0.84);
      const top = fy - cell * 0.98;
      const bot = fy + cell * 0.34;
      if (topPad > 0) {
        // supply pipe through the sky on tall boards
        ctx.fillStyle = '#8e9aab';
        ctx.fillRect(fx - fw * 0.22, gridY, fw * 0.44, fy - gridY + 2);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(fx - fw * 0.16, gridY, fw * 0.1, fy - gridY + 2);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(fx + fw * 0.1, gridY, fw * 0.1, fy - gridY + 2);
      }
      ctx.fillStyle = '#4e5b6d';
      roundRectPath(ctx, fx - fw * 0.5, top - 1.5, fw, bot - top + 3, fw * 0.24);
      ctx.fill();
      const g = ctx.createLinearGradient(fx - fw * 0.5, 0, fx + fw * 0.5, 0);
      g.addColorStop(0, '#dfe5ed');
      g.addColorStop(0.45, '#b0bbc9');
      g.addColorStop(1, '#6d7b8f');
      ctx.fillStyle = g;
      roundRectPath(ctx, fx - fw * 0.5 + 1.5, top + 1.5, fw - 3, bot - top - 3, fw * 0.2);
      ctx.fill();
      // nozzle lip
      ctx.fillStyle = '#3f4b5c';
      roundRectPath(ctx, fx - fw * 0.58, fy + cell * 0.12, fw * 1.16, cell * 0.27, cell * 0.1);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(fx - fw * 0.46, fy + cell * 0.16, fw * 0.92, Math.max(1, cell * 0.05));
      // red valve handle
      const hy = top + (bot - top) * 0.24;
      ctx.fillStyle = '#e2574c';
      roundRectPath(ctx, fx - fw * 0.72, hy - cell * 0.1, fw * 0.46, cell * 0.2, cell * 0.1);
      ctx.fill();
      roundRectPath(ctx, fx + fw * 0.26, hy - cell * 0.1, fw * 0.46, cell * 0.2, cell * 0.1);
      ctx.fill();
      ctx.fillStyle = '#f58a80';
      ctx.beginPath();
      ctx.arc(fx, hy, Math.max(1.5, cell * 0.1), 0, Math.PI * 2);
      ctx.fill();
    }

    function drawDrops() {
      const y0 = gridY + (topPad - 0.1) * cell;
      const y1 = gridY + (topPad + 0.42) * cell;
      for (const d of drops) {
        const k = clamp(d.t, 0, 1);
        const al = clamp(1.4 - d.t, 0, 1);
        ctx.fillStyle = `rgba(150,220,255,${0.9 * al})`;
        ctx.beginPath();
        ctx.ellipse(d.x, lerp(y0, y1, k * k), cell * 0.13, cell * 0.19, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawDuck(t: number) {
      const side = pipeMaxC <= COLS - 3 ? 1 : -1;
      const anchorX = side > 0 ? gridX + (pipeMaxC + 1.68) * cell : gridX + (pipeMinC - 0.68) * cell;
      const anchorY = gridY + (topPad + ROWS - 0.04) * cell;
      const u = cell * 1.0;
      const pop = easeOutCubic(clamp(duckPop, 0, 1));
      const bob = Math.sin(t * 2.4 + 1.3) * u * 0.05;
      const tilt = Math.sin(t * 28) * duckPop * 0.16;
      ctx.save();
      ctx.translate(anchorX, anchorY + bob - pop * u * 0.22);
      ctx.scale(side > 0 ? -1 : 1, 1);
      ctx.rotate(tilt);
      const s = 1 + pop * 0.2;
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 1.5, u * 0.44, u * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c98a00';
      ctx.lineWidth = Math.max(1, u * 0.055);
      // tail
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(-u * 0.34, -u * 0.42);
      ctx.lineTo(-u * 0.62, -u * 0.64);
      ctx.lineTo(-u * 0.28, -u * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // body
      ctx.beginPath();
      ctx.ellipse(0, -u * 0.34, u * 0.44, u * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // wing
      ctx.fillStyle = '#f6bd21';
      ctx.beginPath();
      ctx.ellipse(-u * 0.06, -u * 0.32, u * 0.22, u * 0.14, -0.2, 0, Math.PI * 2);
      ctx.fill();
      // head
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(u * 0.24, -u * 0.72, u * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // beak
      ctx.fillStyle = '#ff9a2e';
      ctx.strokeStyle = '#c96a0a';
      ctx.beginPath();
      ctx.ellipse(u * 0.52, -u * 0.66, u * 0.15, u * 0.075, 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // eye
      ctx.fillStyle = '#2a1a05';
      ctx.beginPath();
      ctx.arc(u * 0.32, -u * 0.77, u * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(u * 0.335, -u * 0.785, u * 0.016, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawBoard(t: number) {
      const rad = Math.min(10, cell * 0.34);
      // drop shadow + dark rim
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.32)';
      ctx.shadowBlur = cell * 0.9;
      ctx.shadowOffsetY = cell * 0.22;
      roundRectPath(ctx, gridX - 3.5, gridY - 3.5, gridW + 7, gridH + 7, rad + 2);
      ctx.fillStyle = '#2a1d13';
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRectPath(ctx, gridX, gridY, gridW, gridH, rad);
      ctx.clip();

      // tunnel base
      const base = ctx.createLinearGradient(0, gridY, 0, gridY + gridH);
      base.addColorStop(0, '#2e2219');
      base.addColorStop(0.55, '#1e1610');
      base.addColorStop(1, '#130d09');
      ctx.fillStyle = base;
      ctx.fillRect(gridX, gridY, gridW, gridH);

      // sky strip above the soil on tall boards
      if (topPad > 0) {
        const skyH = topPad * cell;
        const sky = ctx.createLinearGradient(0, gridY, 0, gridY + skyH);
        sky.addColorStop(0, '#8fcbff');
        sky.addColorStop(0.6, '#c9e8ff');
        sky.addColorStop(1, '#eaf6ff');
        ctx.fillStyle = sky;
        ctx.fillRect(gridX, gridY, gridW, skyH);
        for (let i = 0; i < 3; i++) {
          const cx = gridX + gridW * (0.16 + i * 0.33 + hash2(i, 7, 31) * 0.08);
          const cy = gridY + skyH * (0.18 + hash2(i, 9, 32) * 0.36);
          const cw = cell * (1.5 + hash2(i, 3, 33) * 1.1);
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.beginPath();
          ctx.ellipse(cx, cy, cw, cw * 0.34, 0, 0, Math.PI * 2);
          ctx.ellipse(cx + cw * 0.55, cy - cw * 0.14, cw * 0.6, cw * 0.28, 0, 0, Math.PI * 2);
          ctx.ellipse(cx - cw * 0.5, cy + cw * 0.04, cw * 0.5, cw * 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // terrain
      const levelEnd = topPad + ROWS;
      for (let r = 0; r < rowsN; r++) {
        for (let c = 0; c < COLS; c++) {
          const v = grid[r * COLS + c];
          if (v === DIRT) drawDirtCell(c, r);
          else if (v === STONE) drawStoneCell(c, r, r >= levelEnd);
          else if (v === PIPE) drawPipeCell(c, r);
        }
      }
      for (const pe of pipeExt) drawPipeExtCell(pe.c, pe.r, pe.r === pipeRow + 1);
      drawWater(t);
      for (const sc of def.spouts) drawFaucet(sc);
      drawDrops();
      drawDuck(t);
      ctx.restore();

      // rim
      roundRectPath(ctx, gridX - 1.5, gridY - 1.5, gridW + 3, gridH + 3, rad + 1);
      ctx.strokeStyle = 'rgba(20,12,6,0.55)';
      ctx.lineWidth = 3;
      ctx.stroke();
      roundRectPath(ctx, gridX + 1, gridY + 1, gridW - 2, gridH - 2, rad);
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    function drawBackground(w: number, h: number, pal: ReturnType<GameApi['palette']>) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (pal.dark) {
        bg.addColorStop(0, '#0b1622');
        bg.addColorStop(0.55, '#101d2b');
        bg.addColorStop(1, '#0a1219');
      } else {
        bg.addColorStop(0, '#dfeeff');
        bg.addColorStop(0.5, '#edf2f2');
        bg.addColorStop(1, '#f7eedd');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = gridY + gridH * 0.45;
      const rad = Math.max(w, h) * 0.62;
      const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      rg.addColorStop(0, pal.dark ? 'rgba(10,132,255,0.16)' : 'rgba(10,132,255,0.10)');
      rg.addColorStop(1, 'rgba(10,132,255,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }

    function drawHoverRing(t: number) {
      if (phase !== 'play') return;
      if (hoverX < gridX || hoverX > gridX + gridW || hoverY < gridY || hoverY > gridY + gridH) return;
      if (inReset(hoverX, hoverY)) return;
      const down = pointer.isDown;
      const r = DIG_R * cell * (down ? 0.96 + Math.sin(t * 22) * 0.03 : 1);
      ctx.save();
      ctx.beginPath();
      ctx.arc(hoverX, hoverY, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fill();
      ctx.strokeStyle = hexToRgba(api.accent, down ? 0.95 : 0.72);
      ctx.lineWidth = Math.max(1.5, cell * 0.07);
      ctx.setLineDash(down ? [] : [cell * 0.28, cell * 0.22]);
      ctx.stroke();
      ctx.restore();
    }

    function drawHud(w: number, pal: ReturnType<GameApi['palette']>) {
      const fs = Math.round(clamp(topStrip * 0.34, 10, 15));
      const cyMid = topStrip * 0.5;
      const lx = Math.round(clamp(w * 0.02, 8, 24));
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = `700 ${fs}px ${FONT}`;
      const lvText = `Level ${levelIdx + 1}/${LEVELS.length}`;
      const lvW = ctx.measureText(lvText).width;
      ctx.fillStyle = pal.text;
      ctx.fillText(lvText, lx, cyMid);
      ctx.font = `500 ${Math.max(9, fs - 2)}px ${FONT}`;
      const nameMax = resetRect.x - (lx + lvW + 10) - 8;
      let name = def.name;
      if (ctx.measureText(name).width > nameMax) {
        while (name.length > 1 && ctx.measureText(name + '…').width > nameMax) name = name.slice(0, -1);
        name = name.length > 1 ? name + '…' : '';
      }
      if (name && ctx.measureText(name).width <= nameMax) {
        ctx.fillStyle = pal.muted;
        ctx.fillText(name, lx + lvW + 10, cyMid + 0.5);
      }
      // reset chip
      const rr = resetRect;
      const hot = hoverX >= rr.x && hoverX <= rr.x + rr.w && hoverY >= rr.y && hoverY <= rr.y + rr.h;
      roundRectPath(ctx, rr.x, rr.y, rr.w, rr.h, rr.h / 2);
      ctx.fillStyle = hot ? hexToRgba(api.accent, pal.dark ? 0.3 : 0.14) : pal.surface;
      ctx.fill();
      ctx.strokeStyle = hot ? api.accent : pal.line;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const rcy = rr.y + rr.h / 2;
      const ix = rr.x + rr.h * 0.62;
      const ir = rr.h * 0.24;
      const c1 = hot ? api.accent : pal.text;
      ctx.strokeStyle = c1;
      ctx.lineWidth = Math.max(1.6, rr.h * 0.085);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ix, rcy, ir, -Math.PI * 0.82, Math.PI * 0.5);
      ctx.stroke();
      ctx.lineCap = 'butt';
      const ax = ix + Math.cos(Math.PI * 0.5) * ir;
      const ay = rcy + Math.sin(Math.PI * 0.5) * ir;
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(ax - ir * 0.85, ay - ir * 0.12);
      ctx.lineTo(ax + ir * 0.62, ay + ir * 0.16);
      ctx.lineTo(ax - ir * 0.08, ay + ir * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.font = `600 ${Math.round(rr.h * 0.42)}px ${FONT}`;
      ctx.fillStyle = c1;
      ctx.fillText('Reset', rr.x + rr.h * 1.04, rcy + 0.5);
      ctx.restore();
    }

    function drawClear(w: number, h: number, pal: ReturnType<GameApi['palette']>) {
      const k = clamp(clearT / 0.32, 0, 1);
      const a = clamp(clearT / 0.18, 0, 1);
      ctx.save();
      ctx.fillStyle = `rgba(4,10,18,${0.44 * a})`;
      ctx.fillRect(0, 0, w, h);
      const pw = Math.round(clamp(Math.min(w, h) * 0.8, 210, 360));
      const ph = Math.round(pw * 0.56);
      const px = Math.round((w - pw) / 2);
      const py = Math.round((h - ph) / 2);
      const sc = 0.82 + 0.18 * easeOutBack(k);
      ctx.translate(w / 2, h / 2);
      ctx.scale(sc, sc);
      ctx.translate(-w / 2, -h / 2);
      ctx.globalAlpha = a;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 26;
      ctx.shadowOffsetY = 10;
      roundRectPath(ctx, px, py, pw, ph, 18);
      ctx.fillStyle = pal.surface;
      ctx.fill();
      ctx.restore();
      roundRectPath(ctx, px, py, pw, ph, 18);
      ctx.strokeStyle = hexToRgba(api.accent, 0.7);
      ctx.lineWidth = 2;
      ctx.stroke();
      roundRectPath(ctx, px + 20, py + 14, pw - 40, 5, 2.5);
      ctx.fillStyle = api.accent;
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.text;
      ctx.font = `800 ${Math.round(pw * 0.105)}px ${FONT}`;
      ctx.fillText('Level Clear!', w / 2, py + ph * 0.3);
      ctx.font = `600 ${Math.round(pw * 0.056)}px ${FONT}`;
      ctx.fillText(`Level ${levelIdx + 1} · ${def.name}`, w / 2, py + ph * 0.48);
      ctx.font = `500 ${Math.round(pw * 0.046)}px ${FONT}`;
      ctx.fillStyle = pal.muted;
      ctx.fillText(`${collected} drops collected`, w / 2, py + ph * 0.62);
      const last = levelIdx === LEVELS.length - 1;
      const nextMsg = last ? 'All levels cleared — back to Level 1' : `Next: Level ${nextIdx + 1} · ${LEVELS[nextIdx].name}`;
      ctx.fillStyle = api.accent;
      ctx.fillText(nextMsg, w / 2, py + ph * 0.77);
      ctx.restore();
    }

    // ---------- frame loop ----------
    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = api.palette();

      const rPressed = keys.consume('KeyR');
      if (rPressed && phase === 'play') resetLevel();

      if (phase === 'play') {
        tickAcc += dt;
        let guard = 0;
        while (tickAcc >= TICK && guard < 4) {
          tickAcc -= TICK;
          guard++;
          if (phase === 'play') stepWater();
        }
        spawnAcc += dt;
        if (spawnAcc >= SPAWN_EVERY) {
          spawnAcc = 0;
          if (phase === 'play') spawnFromSpouts();
        }
      } else {
        clearT += dt;
        if (clearT >= 2.15) loadLevel(nextIdx);
      }
      duckPop = Math.max(0, duckPop - dt * 2.6);
      shake = Math.max(0, shake - dt * 6);
      for (let i = drops.length - 1; i >= 0; i--) {
        drops[i].t += dt / 0.11;
        if (drops[i].t >= 1.45) drops.splice(i, 1);
      }
      particles.update(dt);

      const shx = shake > 0 && !api.reducedMotion ? Math.sin(t * 62) * shake * 2.2 : 0;
      const shy = shake > 0 && !api.reducedMotion ? Math.cos(t * 53) * shake * 1.6 : 0;
      ctx.save();
      ctx.translate(shx, shy);
      drawBackground(w, h, pal);
      drawBoard(t);
      drawHoverRing(t);
      ctx.restore();
      if (phase === 'clear') drawClear(w, h, pal);
      particles.draw(ctx);
      drawHud(w, pal);
    });

    layout(api.stage.width, api.stage.height);
    loadLevel(levelIdx);

    return {
      destroy() {
        particles.clear();
        drops = [];
      },
    };
  },
};

export default game;

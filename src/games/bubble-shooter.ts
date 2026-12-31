import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, randInt, pick, TAU, easeOutCubic, easeOutBack, roundRectPath, hexToRgba, seeded } from '../lib/math';
import { Particles } from '../lib/particles';

const COLORS = ['#ff375f', '#ff9f0a', '#ffd60a', '#30d158', '#64d2ff', '#bf5af2'];
const COLOR_DARK = ['#a8103a', '#b85c00', '#b08a00', '#0d7a33', '#0a7ba8', '#6a2bb0'];
const COLOR_LIGHT = ['#ffb3c4', '#ffe0b0', '#fff6b0', '#b6f5c8', '#c2f0ff', '#ecc9ff'];
const NUM_COLORS = COLORS.length;
const PUSH_EVERY = 7; // shots before a new row pushes in
const MAX_SHOTS_HISTORY = 3;

function makeBubbleSprite(color: string, dark: string, light: string): HTMLCanvasElement {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');
  if (!g) return c;
  const R = 54;
  const cx = S / 2;
  const cy = S / 2;
  // rim
  g.fillStyle = hexToRgba(dark, 0.55);
  g.beginPath();
  g.arc(cx, cy, R + 2, 0, TAU);
  g.fill();
  // body
  const body = g.createRadialGradient(cx - R * 0.34, cy - R * 0.38, R * 0.08, cx, cy, R);
  body.addColorStop(0, light);
  body.addColorStop(0.3, color);
  body.addColorStop(0.82, color);
  body.addColorStop(1, dark);
  g.fillStyle = body;
  g.beginPath();
  g.arc(cx, cy, R, 0, TAU);
  g.fill();
  // inner rim glow
  g.strokeStyle = hexToRgba(light, 0.55);
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy, R - 6, 0.15, Math.PI * 0.95);
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.arc(cx, cy, R - 2.5, Math.PI * 1.05, Math.PI * 1.95);
  g.stroke();
  // specular highlight
  g.fillStyle = 'rgba(255,255,255,0.82)';
  g.beginPath();
  g.ellipse(cx - R * 0.34, cy - R * 0.4, R * 0.26, R * 0.16, -0.62, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.beginPath();
  g.arc(cx - R * 0.52, cy - R * 0.12, R * 0.08, 0, TAU);
  g.fill();
  // bottom bounce light
  g.fillStyle = hexToRgba(light, 0.4);
  g.beginPath();
  g.ellipse(cx + R * 0.2, cy + R * 0.52, R * 0.3, R * 0.12, 0.2, 0, TAU);
  g.fill();
  return c;
}

interface Shot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
}
interface Faller {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  rot: number;
  vr: number;
}
interface Popper {
  x: number;
  y: number;
  color: number;
  t: number;
}
interface Popup {
  x: number;
  y: number;
  t: number;
  text: string;
  color: string;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;
    const parts = new Particles(420);

    /* ------------------------- pre-rendered sprites ------------------------ */
    const sprites: HTMLCanvasElement[] = COLORS.map((c, i) => makeBubbleSprite(c, COLOR_DARK[i], COLOR_LIGHT[i]));
    const SPR_K = 64 / 54; // sprite radius -> draw scale

    /* ------------------------------ layout ------------------------------- */
    let lw = 0;
    let lh = 0;
    let C = 11; // bubbles per even row (odd rows hold C - 1)
    let r = 26;
    let dy = 45;
    let gridLeft = 0;
    let boardTop = 12;
    let launcherX = 0;
    let launcherY = 450;
    let dangerY = 392;
    let maxRows = 8;
    let initRows = 5;
    let portrait = false;

    /* ------------------------------- state ------------------------------- */
    let grid: (number | null)[][] = [];
    let state: 'play' | 'over' | 'cleared' = 'play';
    let stateT = 0;
    let score = 0;
    let level = 1;
    let best = storage.get<number>('bubble-shooter:best', 0);
    let newBest = false;
    let shotsLeft = PUSH_EVERY;
    let curColor = 5;
    let nextColor = 2;
    let shot: Shot | null = null;
    let aim = 0; // radians, 0 = straight up, + = right
    let aimSet = false;
    let hoverX = 0;
    let hoverY = 0;
    let cooldown = 0;
    let time = 0;
    let shake = 0;
    const poppers: Popper[] = [];
    const fallers: Faller[] = [];
    const popups: Popup[] = [];
    // visual push animation
    let pushAnim = 0;
    let queued = false;
    let snap: { row: number; col: number; t: number } | null = null;

    const ce = () => (C - 1) / 2; // centre column of even rows
    const rowLen = (row: number) => (row % 2 === 0 ? C : C - 1);
    const cellX = (row: number, col: number) => gridLeft + r + (row % 2) * r + col * 2 * r;
    const cellY = (row: number) => boardTop + r + row * dy;

    function computeLayout(w: number, h: number) {
      portrait = h > w * 1.15;
      C = portrait ? 9 : 11;
      const padW = clamp(w * 0.03, 6, 24);
      const padH = clamp(h * 0.03, 8, 24);
      const rw = (w - padW * 2) / (2 * C);
      // smaller bubble radius => a taller-feeling, roomier board
      const rh = portrait ? h * 0.05 : (h - padH * 2) / 24;
      r = Math.max(8, Math.min(rw, rh));
      dy = r * Math.sqrt(3);
      gridLeft = (w - 2 * C * r) / 2;
      boardTop = padH;
      launcherX = w / 2;
      launcherY = h - padH - Math.max(r * 1.35, 18);
      dangerY = launcherY - r * 2.3;
      maxRows = Math.max(6, Math.floor((dangerY - boardTop - r) / dy) + 1);
      initRows = portrait ? 9 : 5;
    }

    function neighbors(row: number, col: number): [number, number][] {
      const out: [number, number][] = [];
      const add = (rr: number, cc: number) => {
        if (rr < 0 || rr >= maxRows || cc < 0 || cc >= rowLen(rr)) return;
        out.push([rr, cc]);
      };
      add(row, col - 1);
      add(row, col + 1);
      if (row % 2 === 0) {
        add(row - 1, col - 1);
        add(row - 1, col);
        add(row + 1, col - 1);
        add(row + 1, col);
      } else {
        add(row - 1, col);
        add(row - 1, col + 1);
        add(row + 1, col);
        add(row + 1, col + 1);
      }
      return out;
    }

    function emptyGrid(): (number | null)[][] {
      const g: (number | null)[][] = [];
      for (let rr = 0; rr < maxRows + 2; rr++) g.push(new Array<number | null>(rowLen(rr)).fill(null));
      return g;
    }

    function buildBoard(lv: number) {
      grid = emptyGrid();
      queued = false;
      cooldown = 0;
      snap = null;
      const rows = initRows;
      const rnd = seeded(0x51a7e + lv * 7919);
      for (let rr = 0; rr < rows; rr++) {
        for (let c = 0; c < rowLen(rr); c++) {
          let col = Math.floor(rnd() * NUM_COLORS);
          // avoid long same-colour runs in the fresh board
          let safe = 0;
          while (safe++ < 8) {
            const left1 = c >= 1 ? grid[rr][c - 1] : null;
            const left2 = c >= 2 ? grid[rr][c - 2] : null;
            const rowAbove = rr > 0 ? grid[rr - 1] : null;
            const upA = rowAbove ? (rr % 2 === 0 ? rowAbove[c] : rowAbove[c]) : null;
            const upB = rowAbove ? (rr % 2 === 0 ? rowAbove[c - 1] : rowAbove[c + 1]) : null;
            const t1 = left1 === col && left2 === col;
            const t2 = upA === col && upB === col && upA !== null;
            if (!t1 && !t2) break;
            col = (col + 1 + Math.floor(rnd() * (NUM_COLORS - 1))) % NUM_COLORS;
          }
          grid[rr][c] = col;
        }
      }
      const mid = ce();
      if (lv === 1) {
        // guaranteed cluster at the bottom-centre of the board + a matching opening bubble,
        // so a straight shot up the middle always pops on the first two shots
        const X = 5;
        const put = (row: number, col: number, v: number) => {
          if (row < 0 || row >= rows || col < 0 || col >= rowLen(row)) return;
          grid[row][col] = v;
        };
        const rowB = rows - 1;
        const rowA = rows - 2;
        const rowC = rows - 3;
        if (rowB % 2 === 0) {
          put(rowB, mid - 1, X);
          put(rowB, mid, X);
          put(rowB, mid + 1, X);
          put(rowA, mid - 1, 1);
          put(rowA, mid, 1);
        } else {
          put(rowB, mid - 1, X);
          put(rowB, mid, X);
          put(rowA, mid - 1, X);
          put(rowA, mid, X);
          put(rowA, mid + 1, X);
          put(rowC, mid - 1, 1);
          put(rowC, mid, 1);
        }
        curColor = X;
        nextColor = 1;
      } else {
        const bottom = Math.min(rows - 1, initRows - 1);
        const rowB = [...grid[bottom]];
        curColor = (rowB[Math.floor(rowB.length / 2)] ?? 0) as number;
        nextColor = Math.floor(rnd() * NUM_COLORS);
      }
      shot = null;
      fallers.length = 0;
      poppers.length = 0;
      popups.length = 0;
      shotsLeft = PUSH_EVERY;
      pushAnim = 0;
      parts.clear();
      updateHud();
    }

    function updateHud() {
      api.setScore('Score', score, best || undefined);
      api.setProgress(state === 'play' ? shotsLeft / PUSH_EVERY : null);
    }

    function startRun() {
      state = 'play';
      stateT = 0;
      score = 0;
      level = 1;
      newBest = false;
      buildBoard(1);
    }

    /* ----------------------------- shooting ------------------------------ */
    function aimAt(px: number, py: number) {
      const dx = px - launcherX;
      const up = launcherY - py;
      if (up < r * 0.3) return; // ignore points level with or below the launcher
      aim = clamp(Math.atan2(dx, up), -1.33, 1.33);
      aimSet = true;
    }

    function shoot() {
      if (state !== 'play') return;
      if (shot || cooldown > 0) {
        queued = true; // buffer the tap so quick taps are never swallowed
        return;
      }
      queued = false;
      const sp = Math.max(780, r * 34);
      shot = { x: launcherX, y: launcherY, vx: Math.sin(aim) * sp, vy: -Math.cos(aim) * sp, color: curColor };
      curColor = nextColor;
      nextColor = pickRoundColor();
      cooldown = 0.1;
      audio.play('whoosh', { pitch: 1.35, gain: 0.1 });
      audio.tone(520, 0.08, { type: 'triangle', gain: 0.07, slideTo: 260 });
    }

    function pickRoundColor(): number {
      const counts = new Array<number>(NUM_COLORS).fill(0);
      for (let rr = 0; rr < grid.length; rr++) {
        for (let c = 0; c < grid[rr].length; c++) {
          const v = grid[rr][c];
          if (v !== null) counts[v]++;
        }
      }
      const total = counts.reduce((a, b) => a + b, 0);
      if (total === 0) return randInt(0, NUM_COLORS - 1);
      let roll = Math.random() * total;
      for (let i = 0; i < NUM_COLORS; i++) {
        roll -= counts[i];
        if (roll <= 0) return i;
      }
      return randInt(0, NUM_COLORS - 1);
    }

    // nearest free cell to (x, y) that touches the hit cell (or the ceiling for row 0)
    function attachCell(x: number, y: number, hitRow: number, hitCol: number): [number, number] | null {
      let cands: [number, number][] = [];
      if (hitRow < 0) {
        // ceiling hit: free cells in row 0 closest to x
        for (let c = 0; c < rowLen(0); c++) if (grid[0][c] === null) cands.push([0, c]);
      } else {
        cands = neighbors(hitRow, hitCol).filter(([rr, cc]) => grid[rr][cc] === null);
      }
      if (!cands.length) return null;
      let bestC = cands[0];
      let bestD = Infinity;
      for (const [rr, cc] of cands) {
        const d = (cellX(rr, cc) - x) ** 2 + (cellY(rr) - y) ** 2;
        // slightly prefer lower rows so bubbles do not fly up past a gap
        const bias = rr * dy * r * 0.12;
        if (d + bias < bestD) {
          bestD = d + bias;
          bestC = [rr, cc];
        }
      }
      return bestC;
    }

    function landOnCeiling(x: number): void {
      const s = shot;
      if (!s) return;
      shot = null;
      let best: [number, number] | null = null;
      let bestD = Infinity;
      for (let rr = 0; rr <= 2 && rr < grid.length; rr++) {
        for (let c = 0; c < rowLen(rr); c++) {
          if (grid[rr][c] !== null) continue;
          const d = Math.abs(cellX(rr, c) - x) + rr * dy * 1.6;
          if (d < bestD) {
            bestD = d;
            best = [rr, c];
          }
        }
      }
      if (!best) {
        fallers.push({ x, y: s.y, vx: rand(-40, 40), vy: -60, color: s.color, rot: 0, vr: rand(-4, 4) });
        return;
      }
      grid[best[0]][best[1]] = s.color;
      afterAttach(best[0], best[1]);
    }

    function cluster(row: number, col: number, color: number): [number, number][] {
      const seen = new Set<number>();
      const out: [number, number][] = [];
      const stack: [number, number][] = [[row, col]];
      seen.add(row * 100 + col);
      while (stack.length) {
        const [rr, cc] = stack.pop()!;
        out.push([rr, cc]);
        for (const [nr, nc] of neighbors(rr, cc)) {
          const key = nr * 100 + nc;
          if (seen.has(key)) continue;
          if (grid[nr]?.[nc] !== color) continue;
          seen.add(key);
          stack.push([nr, nc]);
        }
      }
      return out;
    }

    function afterAttach(row: number, col: number) {
      const color = grid[row][col];
      if (color === null || color === undefined) return;
      snap = { row, col, t: 0 };
      audio.play('drop', { pitch: 1.05 + rand(-0.08, 0.08) });
      const group = cluster(row, col, color);
      if (group.length >= 3) {
        // pop them
        for (const [rr, cc] of group) {
          const px = cellX(rr, cc);
          const py = cellY(rr);
          grid[rr][cc] = null;
          poppers.push({ x: px, y: py, color, t: 0 });
          parts.burst(px, py, {
            count: api.reducedMotion ? 4 : 9,
            colors: [COLORS[color], COLOR_LIGHT[color], '#ffffff'],
            speed: r * 7,
            life: 0.45,
            size: r * 0.2,
            drag: 0.9,
          });
          parts.burst(px, py, {
            count: api.reducedMotion ? 2 : 5,
            colors: [COLOR_LIGHT[color], '#ffffff'],
            speed: r * 11,
            life: 0.3,
            size: r * 0.16,
            shape: 'spark',
            drag: 0.94,
          });
        }
        const pts = group.length * 10 + Math.max(0, group.length - 3) * 5;
        score += pts;
        addPopup(cellX(row, col), cellY(row), `+${pts}`, COLOR_LIGHT[color]);
        audio.play('pop', { pitch: 0.9 + Math.min(0.6, group.length * 0.05) });
        audio.play('chime', { pitch: 1.05 + Math.min(0.5, group.length * 0.04), gain: 0.12 });
        shake = Math.max(shake, 0.55);
        dropFloating();
      }
      checkDanger();
      shotsLeft--;
      if (shotsLeft <= 0 && state === 'play') pushRow();
      if (state === 'play') updateHud();
    }

    function dropFloating() {
      const seen = new Set<number>();
      const stack: [number, number][] = [];
      for (let c = 0; c < rowLen(0); c++) {
        if (grid[0][c] !== null) {
          seen.add(c);
          stack.push([0, c]);
        }
      }
      while (stack.length) {
        const [rr, cc] = stack.pop()!;
        for (const [nr, nc] of neighbors(rr, cc)) {
          const key = nr * 100 + nc;
          if (seen.has(key) || grid[nr][nc] === null) continue;
          seen.add(key);
          stack.push([nr, nc]);
        }
      }
      let dropped = 0;
      for (let rr = 0; rr < grid.length; rr++) {
        for (let c = 0; c < rowLen(rr); c++) {
          const v = grid[rr][c];
          if (v === null || seen.has(rr * 100 + c)) continue;
          const px = cellX(rr, c);
          const py = cellY(rr);
          grid[rr][c] = null;
          fallers.push({ x: px, y: py, vx: rand(-90, 90), vy: rand(-140, -30), color: v, rot: 0, vr: rand(-6, 6) });
          dropped++;
        }
      }
      if (dropped > 0) {
        const pts = dropped * 20;
        score += pts;
        addPopup(lw / 2, dangerY - r * 3, `${dropped} dropped  +${pts}`, '#ffffff');
        audio.play('drop', { pitch: 0.7 });
        audio.play('chime', { pitch: 0.85, gain: 0.1 });
        shake = Math.max(shake, 0.4);
      }
    }

    function addPopup(x: number, y: number, text: string, color: string) {
      popups.push({ x: clamp(x, 44, lw - 44), y, t: 0, text, color });
    }

    function checkDanger() {
      for (let rr = 0; rr < grid.length; rr++) {
        let any = false;
        for (let c = 0; c < rowLen(rr); c++) {
          if (grid[rr][c] !== null) {
            any = true;
            break;
          }
        }
        if (any && cellY(rr) + r >= dangerY) {
          gameOver();
          return;
        }
      }
      // cleared?
      let left = 0;
      for (let rr = 0; rr < grid.length; rr++) for (let c = 0; c < rowLen(rr); c++) if (grid[rr][c] !== null) left++;
      if (left === 0) {
        state = 'cleared';
        stateT = 0;
        audio.play('success');
        audio.play('bell', { pitch: 1.1, gain: 0.12 });
        const bonus = 200 + level * 50;
        score += bonus;
        newBest = score > best;
        if (newBest) {
          best = score;
          storage.set('bubble-shooter:best', best);
        }
        addPopup(lw / 2, boardTop + r * 4, `Cleared!  +${bonus}`, '#ffd166');
        for (let i = 0; i < (api.reducedMotion ? 2 : 5); i++) {
          parts.burst(rand(lw * 0.15, lw * 0.85), rand(boardTop + r * 2, boardTop + r * 8), {
            count: api.reducedMotion ? 4 : 10,
            colors: COLORS,
            speed: r * 9,
            life: 0.8,
            size: r * 0.22,
            gravity: 380,
            drag: 0.94,
            shape: 'square',
          });
        }
        updateHud();
      }
    }

    function gameOver() {
      if (state !== 'play') return;
      state = 'over';
      stateT = 0;
      shot = null;
      audio.play('error', { pitch: 0.85 });
      audio.play('thud', { pitch: 0.9 });
      shake = 1;
      api.feel.hitStop(0.07);
      api.feel.haptic(22);
      newBest = score > best;
      if (newBest) {
        best = score;
        storage.set('bubble-shooter:best', best);
      }
      updateHud();
    }

    function pushRow() {
      const newRow: (number | null)[] = [];
      for (let c = 0; c < rowLen(0); c++) newRow.push(randInt(0, NUM_COLORS - 1));
      // all existing rows move down one index, flipping their stagger direction
      grid.unshift(newRow);
      grid.pop();
      pushAnim = 1;
      snap = null;
      audio.play('whoosh', { pitch: 0.8, gain: 0.14 });
      audio.play('thud', { pitch: 1.15, gain: 0.1 });
      shotsLeft = PUSH_EVERY;
      checkDanger();
      if (state === 'play') updateHud();
    }

    /* ---------------------------- collision step ---------------------------- */
    function stepShot(dt: number) {
      const s = shot;
      if (!s) return;
      const dist = Math.hypot(s.vx, s.vy) * dt;
      const n = Math.max(1, Math.ceil(dist / (r * 0.45)));
      const sub = dt / n;
      const leftX = gridLeft + r;
      const rightX = gridLeft + 2 * C * r - r;
      const hitR = r * 1.84;
      for (let i = 0; i < n && shot; i++) {
        s.x += s.vx * sub;
        s.y += s.vy * sub;
        if (s.x < leftX) {
          s.x = leftX + (leftX - s.x);
          s.vx = Math.abs(s.vx);
          audio.play('tick', { pitch: 0.9, gain: 0.07 });
          parts.burst(s.x, s.y, { count: 3, colors: [COLORS[s.color], '#ffffff'], speed: r * 4, life: 0.25, size: r * 0.12, angle: 0, spread: Math.PI });
        } else if (s.x > rightX) {
          s.x = rightX - (s.x - rightX);
          s.vx = -Math.abs(s.vx);
          audio.play('tick', { pitch: 0.9, gain: 0.07 });
          parts.burst(s.x, s.y, { count: 3, colors: [COLORS[s.color], '#ffffff'], speed: r * 4, life: 0.25, size: r * 0.12, angle: Math.PI, spread: Math.PI });
        }
        // ceiling
        if (s.y - r <= boardTop) {
          s.y = boardTop + r;
          landOnCeiling(s.x);
          shot = null;
          return;
        }
        // bubbles
        let hit: [number, number] | null = null;
        let hitD = hitR * hitR;
        const rowGuess = Math.round((s.y - boardTop - r) / dy);
        for (let rr = Math.max(0, rowGuess - 2); rr <= Math.min(grid.length - 1, rowGuess + 2); rr++) {
          const len = rowLen(rr);
          for (let c = 0; c < len; c++) {
            if (grid[rr][c] === null) continue;
            const ddx = cellX(rr, c) - s.x;
            const ddy = cellY(rr) - s.y;
            const d2 = ddx * ddx + ddy * ddy;
            if (d2 < hitD) {
              hitD = d2;
              hit = [rr, c];
            }
          }
        }
        if (hit) {
          const cell = attachCell(s.x, s.y, hit[0], hit[1]);
          if (cell) {
            grid[cell[0]][cell[1]] = s.color;
            // nudge visual position for a satisfying snap
            shot = null;
            afterAttach(cell[0], cell[1]);
          } else {
            // completely surrounded: drop the bubble instead of crashing
            fallers.push({ x: s.x, y: s.y, vx: rand(-40, 40), vy: -60, color: s.color, rot: 0, vr: rand(-4, 4) });
            shot = null;
          }
          return;
        }
      }
    }

    /* ------------------------------ input -------------------------------- */
    pointer.onHover = (x, y) => {
      hoverX = x;
      hoverY = y;
      aimAt(x, y);
    };
    pointer.onMove = (p) => {
      hoverX = p.x;
      hoverY = p.y;
      aimAt(p.x, p.y);
    };
    pointer.onDown = (p) => {
      hoverX = p.x;
      hoverY = p.y;
      if (state === 'over') {
        if (stateT > 0.4) startRun();
        return;
      }
      if (state === 'cleared') return;
      aimAt(p.x, p.y);
      shoot();
    };

    /* ============================ DRAW + FRAME ============================ */
    function drawBackdrop(w: number, h: number) {
      const bg = ctx.createLinearGradient(0, 0, w * 0.4, h);
      bg.addColorStop(0, '#140b28');
      bg.addColorStop(0.5, '#1c1138');
      bg.addColorStop(1, '#170e2e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w / 2, boardTop + dy * 2, 0, w / 2, boardTop + dy * 2, Math.max(w, h) * 0.72);
      glow.addColorStop(0, 'rgba(191,90,242,0.22)');
      glow.addColorStop(0.5, 'rgba(110,60,200,0.09)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      const low = ctx.createRadialGradient(w / 2, launcherY, 0, w / 2, launcherY, Math.max(w, h) * 0.55);
      low.addColorStop(0, 'rgba(100,210,255,0.13)');
      low.addColorStop(1, 'rgba(100,210,255,0)');
      ctx.fillStyle = low;
      ctx.fillRect(0, 0, w, h);
      // faint polka lattice for depth
      const sp = Math.max(26, r * 1.7);
      ctx.fillStyle = 'rgba(210,180,255,0.055)';
      for (let y = sp * 0.5; y < h; y += sp) {
        for (let x = ((Math.round(y / sp) % 2) * sp) / 2 + sp * 0.25; x < w; x += sp) {
          ctx.beginPath();
          ctx.arc(x, y, 1.4, 0, TAU);
          ctx.fill();
        }
      }
    }

    function drawCeiling() {
      const gw = 2 * C * r;
      const bx = gridLeft - r * 0.28;
      const bw = gw + r * 0.56;
      const bh = Math.max(6, r * 0.5);
      const by = boardTop - bh;
      const g = ctx.createLinearGradient(0, by, 0, by + bh);
      g.addColorStop(0, '#7d4bd8');
      g.addColorStop(0.5, '#4a2b96');
      g.addColorStop(1, '#2a1a5c');
      ctx.fillStyle = g;
      roundRectPath(ctx, bx, by, bw, bh + r * 0.3, bh * 0.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      roundRectPath(ctx, bx + bh * 0.4, by + bh * 0.16, bw - bh * 0.8, Math.max(1.5, bh * 0.2), bh * 0.1);
      ctx.fill();
      ctx.fillStyle = 'rgba(191,90,242,0.55)';
      for (let c = 0; c < C; c++) {
        ctx.beginPath();
        ctx.arc(gridLeft + r + c * 2 * r, by + bh * 0.92, Math.max(1.4, r * 0.09), 0, TAU);
        ctx.fill();
      }
    }

    function drawDangerLine(w: number) {
      // how close is the lowest bubble?
      let lowest = 0;
      for (let rr = 0; rr < grid.length; rr++) {
        for (let c = 0; c < rowLen(rr); c++) {
          if (grid[rr][c] !== null) {
            lowest = Math.max(lowest, cellY(rr) + r);
            break;
          }
        }
      }
      const near = clamp((lowest - (dangerY - dy * 2)) / (dy * 2), 0, 1);
      const pulse = 0.55 + 0.45 * Math.sin(time * (3 + near * 6));
      const alpha = 0.3 + near * 0.5 * pulse;
      const fade = ctx.createLinearGradient(0, dangerY, 0, dangerY + r * 2.2);
      fade.addColorStop(0, `rgba(255,70,110,${0.16 + near * 0.18})`);
      fade.addColorStop(1, 'rgba(255,70,110,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(gridLeft - r, dangerY, 2 * C * r + r * 2, r * 2.2);
      ctx.save();
      ctx.setLineDash([r * 0.55, r * 0.42]);
      ctx.lineWidth = Math.max(1.5, r * 0.09);
      ctx.strokeStyle = `rgba(255,100,130,${alpha})`;
      ctx.beginPath();
      ctx.moveTo(gridLeft - r * 0.6, dangerY);
      ctx.lineTo(gridLeft + 2 * C * r + r * 0.6, dangerY);
      ctx.stroke();
      ctx.restore();
    }

    function drawBubble(x: number, y: number, color: number, scale = 1, alpha = 1) {
      const size = r * 2 * SPR_K * scale;
      if (alpha < 1) ctx.globalAlpha = alpha;
      ctx.drawImage(sprites[color], x - size / 2, y - size / 2, size, size);
      if (alpha < 1) ctx.globalAlpha = 1;
    }

    function drawGrid() {
      const p = pushAnim > 0 ? 1 - easeOutCubic(pushAnim) : 0;
      for (let rr = 0; rr < grid.length; rr++) {
        const len = rowLen(rr);
        let xOff = 0;
        let yOff = 0;
        let sc = 1;
        let al = 1;
        if (p > 0) {
          yOff = -dy * p;
          if (rr === 0) {
            sc = 1 - 0.22 * p;
            al = 1 - 0.55 * p;
          } else {
            xOff = (rr % 2 === 1 ? -r : r) * p;
          }
        }
        for (let c = 0; c < len; c++) {
          const v = grid[rr][c];
          if (v === null) continue;
          let s = sc;
          if (snap && snap.row === rr && snap.col === c) s *= 1 + 0.16 * Math.sin(Math.PI * clamp(snap.t / 0.24, 0, 1));
          drawBubble(cellX(rr, c) + xOff, cellY(rr) + yOff, v, s, al);
        }
      }
    }

    function drawTrajectory() {
      const pts: { x: number; y: number }[] = [];
      let x = launcherX;
      let y = launcherY;
      let vx = Math.sin(aim);
      let vy = -Math.cos(aim);
      const step = r * 0.5;
      const leftX = gridLeft + r;
      const rightX = gridLeft + 2 * C * r - r;
      const hitR2 = (r * 1.84) ** 2;
      for (let i = 0; i < 130; i++) {
        x += vx * step;
        y += vy * step;
        if (x < leftX) {
          x = leftX + (leftX - x);
          vx = -vx;
        } else if (x > rightX) {
          x = rightX - (x - rightX);
          vx = -vx;
        }
        let hit = false;
        const rowGuess = Math.round((y - boardTop - r) / dy);
        for (let rr = Math.max(0, rowGuess - 2); rr <= Math.min(grid.length - 1, rowGuess + 2) && !hit; rr++) {
          for (let c = 0; c < rowLen(rr); c++) {
            if (grid[rr][c] === null) continue;
            const dx = cellX(rr, c) - x;
            const dyy = cellY(rr) - y;
            if (dx * dx + dyy * dyy < hitR2) {
              hit = true;
              break;
            }
          }
        }
        const ceiling = y - r <= boardTop;
        if (ceiling) y = boardTop + r;
        pts.push({ x, y });
        if (hit || ceiling) break;
      }
      const col = COLORS[curColor];
      for (let i = 0; i < pts.length; i += 2) {
        const k = i / Math.max(1, pts.length - 1);
        const a = 0.72 * (1 - k * 0.72) * (0.7 + 0.3 * Math.sin(time * 6 - i * 0.5));
        ctx.fillStyle = hexToRgba(col, clamp(a, 0.08, 1));
        ctx.beginPath();
        ctx.arc(pts[i].x, pts[i].y, r * (0.17 - k * 0.05), 0, TAU);
        ctx.fill();
      }
      const end = pts[pts.length - 1];
      if (end) {
        ctx.save();
        ctx.strokeStyle = hexToRgba(col, 0.55);
        ctx.lineWidth = Math.max(1.5, r * 0.08);
        ctx.setLineDash([r * 0.3, r * 0.24]);
        ctx.beginPath();
        ctx.arc(end.x, end.y, r * 0.86, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawLauncher() {
      const pulse = 0.5 + 0.5 * Math.sin(time * 4);
      const g = ctx.createRadialGradient(launcherX, launcherY, r * 0.2, launcherX, launcherY, r * 4.4);
      g.addColorStop(0, `rgba(191,90,242,${0.22 + 0.06 * pulse})`);
      g.addColorStop(1, 'rgba(191,90,242,0)');
      ctx.fillStyle = g;
      ctx.fillRect(launcherX - r * 4.4, launcherY - r * 4.4, r * 8.8, r * 8.8);

      // next bubble preview (right side of the launcher)
      const nx = launcherX + r * 3.3;
      const ny = launcherY + r * 0.1;
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.strokeStyle = 'rgba(220,205,255,0.22)';
      ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.beginPath();
      ctx.arc(nx, ny, r * 1.02, 0, TAU);
      ctx.fill();
      ctx.stroke();
      drawBubble(nx, ny, nextColor, 0.7, 0.92);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(222,210,255,0.72)';
      ctx.font = `700 ${Math.max(9, r * 0.42)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillText('NEXT', nx, ny - r * 1.5);
      ctx.fillStyle = 'rgba(222,210,255,0.6)';
      ctx.fillText(`LEVEL ${level}`, launcherX - r * 3.3, launcherY + r * 0.1);

      // pedestal
      ctx.save();
      ctx.translate(launcherX, launcherY);
      const ped = ctx.createLinearGradient(0, r * 0.2, 0, r * 1.9);
      ped.addColorStop(0, '#4a2f92');
      ped.addColorStop(1, '#211446');
      ctx.fillStyle = ped;
      ctx.beginPath();
      ctx.moveTo(-r * 1.75, r * 0.95);
      ctx.quadraticCurveTo(-r * 1.6, r * 0.25, -r * 0.95, r * 0.25);
      ctx.lineTo(r * 0.95, r * 0.25);
      ctx.quadraticCurveTo(r * 1.6, r * 0.25, r * 1.75, r * 0.95);
      ctx.quadraticCurveTo(0, r * 1.45, -r * 1.75, r * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(191,90,242,0.5)';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.stroke();
      // barrel
      ctx.rotate(aim);
      const bw = r * 1.46;
      const bg = ctx.createLinearGradient(-bw / 2, 0, bw / 2, 0);
      bg.addColorStop(0, '#2c1c60');
      bg.addColorStop(0.35, '#7a4fd4');
      bg.addColorStop(0.65, '#9b6bf0');
      bg.addColorStop(1, '#2c1c60');
      ctx.fillStyle = bg;
      roundRectPath(ctx, -bw / 2, -r * 2.2, bw, r * 2.3, bw * 0.42);
      ctx.fill();
      ctx.fillStyle = '#c887ff';
      roundRectPath(ctx, -bw / 2 - r * 0.1, -r * 2.3, bw + r * 0.2, r * 0.34, r * 0.17);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      roundRectPath(ctx, -bw * 0.24, -r * 1.95, bw * 0.16, r * 1.55, bw * 0.08);
      ctx.fill();
      ctx.restore();

      // loaded bubble with a soft halo
      const ringR = r * (1.12 + 0.05 * pulse);
      ctx.strokeStyle = `rgba(255,255,255,${0.2 + 0.18 * pulse})`;
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.arc(launcherX, launcherY, ringR, 0, TAU);
      ctx.stroke();
      drawBubble(launcherX, launcherY, curColor, 1 + 0.035 * Math.sin(time * 5));
    }

    function drawPanel(title: string, titleColor: string, big: string, sub: string, hintLine: string | null, k: number, w: number, h: number) {
      const font = 'system-ui, -apple-system, "Segoe UI", sans-serif';
      const pw = Math.min(w * 0.78, 360);
      const ph = Math.min(h * 0.5, 228);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2 - (1 - k) * 14;
      const unit = Math.min(pw, ph);
      ctx.save();
      ctx.globalAlpha = k;
      roundRectPath(ctx, px, py, pw, ph, Math.min(24, ph * 0.14));
      ctx.fillStyle = 'rgba(22,12,44,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(191,90,242,0.16)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(214,160,255,0.68)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      const cx = w / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = titleColor;
      ctx.font = `800 ${Math.max(15, unit * 0.122)}px ${font}`;
      ctx.fillText(title, cx, py + ph * 0.21);
      ctx.fillStyle = '#f6efff';
      ctx.font = `800 ${Math.max(20, unit * 0.2)}px ${font}`;
      ctx.fillText(big, cx, py + ph * 0.46);
      ctx.fillStyle = 'rgba(224,210,250,0.78)';
      ctx.font = `600 ${Math.max(11, unit * 0.078)}px ${font}`;
      ctx.fillText(sub, cx, py + ph * 0.65);
      if (hintLine) {
        const blink = 0.62 + 0.38 * Math.sin(time * 4.4);
        ctx.fillStyle = `rgba(246,238,255,${blink})`;
        ctx.font = `700 ${Math.max(11, unit * 0.08)}px ${font}`;
        ctx.fillText(hintLine, cx, py + ph * 0.84);
      }
      ctx.restore();
    }

    function drawOverlay(w: number, h: number) {
      if (state === 'over' && stateT > 0.22) {
        const k = easeOutCubic(clamp((stateT - 0.22) / 0.3, 0, 1));
        ctx.fillStyle = `rgba(8,4,20,${0.5 * k})`;
        ctx.fillRect(0, 0, w, h);
        drawPanel('GAME OVER', '#ff8095', `${score}`, newBest ? '★ New best!' : `Best ${best}`, 'Tap or press Space to play again', k, w, h);
      } else if (state === 'cleared' && stateT > 0.1) {
        const k = easeOutCubic(clamp((stateT - 0.1) / 0.25, 0, 1));
        ctx.fillStyle = `rgba(14,6,30,${0.32 * k})`;
        ctx.fillRect(0, 0, w, h);
        drawPanel(`LEVEL ${level} CLEARED!`, '#ffd166', `${score}`, 'Next board incoming…', null, k, w, h);
      }
    }

    /* -------------------------------- frame ------------------------------- */
    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== lw || h !== lh) {
        lw = w;
        lh = h;
        computeLayout(w, h);
        aim = 0;
        startRun();
      }

      /* ------------------------------ update ----------------------------- */
      if (state === 'over') {
        stateT += dt;
        if (stateT > 0.4 && keys.consume('Space', 'Enter')) startRun();
      } else if (state === 'cleared') {
        stateT += dt;
        if (stateT > 1.15) {
          level++;
          state = 'play';
          stateT = 0;
          buildBoard(level);
        }
      } else {
        stateT += dt;
        if (cooldown > 0) cooldown = Math.max(0, cooldown - dt);
        if (keys.consume('Space', 'Enter')) shoot();
        if (queued && !shot && cooldown <= 0) {
          queued = false;
          shoot();
        }
        if (shot) stepShot(dt);
      }
      if (pushAnim > 0) pushAnim = Math.max(0, pushAnim - dt / 0.24);
      if (snap) {
        snap.t += dt;
        if (snap.t > 0.26) snap = null;
      }
      if (shake > 0) shake = Math.max(0, shake - dt * 3.2);
      for (let i = poppers.length - 1; i >= 0; i--) {
        poppers[i].t += dt;
        if (poppers[i].t > 0.26) poppers.splice(i, 1);
      }
      for (let i = fallers.length - 1; i >= 0; i--) {
        const f = fallers[i];
        f.vy += 1800 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.rot += f.vr * dt;
        if (f.y > h + r * 3) fallers.splice(i, 1);
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].t += dt;
        if (popups[i].t > 1.2) popups.splice(i, 1);
      }
      parts.update(dt);

      /* ------------------------------- draw ------------------------------ */
      drawBackdrop(w, h);
      const shx = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * r * 0.35 * shake : 0;
      const shy = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * r * 0.35 * shake : 0;
      ctx.save();
      ctx.translate(shx, shy);
      drawCeiling();
      drawDangerLine(w);
      drawGrid();
      for (const p of poppers) {
        const k = clamp(p.t / 0.26, 0, 1);
        drawBubble(p.x, p.y, p.color, 1 + 0.5 * easeOutCubic(k), 1 - k * k);
        ctx.strokeStyle = hexToRgba(COLOR_LIGHT[p.color], (1 - k) * 0.8);
        ctx.lineWidth = Math.max(1.5, r * 0.1 * (1 - k) + 0.8);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * (1 + easeOutCubic(k) * 0.95), 0, TAU);
        ctx.stroke();
      }
      for (const f of fallers) {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        drawBubble(0, 0, f.color, 1, 0.95);
        ctx.restore();
      }
      if (state === 'play') {
        if (!shot) drawTrajectory();
        drawLauncher();
        if (shot) drawBubble(shot.x, shot.y, shot.color, 1.05);
      } else {
        drawLauncher();
      }
      parts.draw(ctx);
      for (const p of popups) {
        const k = clamp(p.t / 1.15, 0, 1);
        const yy = p.y - easeOutCubic(k) * r * 2.4;
        ctx.save();
        ctx.globalAlpha = 1 - k * k;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.max(15, r * 0.86)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.lineWidth = Math.max(3, r * 0.2);
        ctx.strokeStyle = 'rgba(20,8,34,0.72)';
        ctx.strokeText(p.text, p.x, yy);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, yy);
        ctx.restore();
      }
      ctx.restore();
      drawOverlay(w, h);
    });

    api.hint('Move to aim, click or tap to shoot the bubbles');
    return {
      destroy() {
        parts.clear();
        poppers.length = 0;
        fallers.length = 0;
        popups.length = 0;
      },
    };
  },
};

export default game;

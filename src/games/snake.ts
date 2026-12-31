import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, randInt, TAU, easeOutCubic, roundRectPath } from '../lib/math';
import { Particles } from '../lib/particles';

interface Cell {
  x: number;
  y: number;
}
interface Food extends Cell {
  phase: number;
}

const UP: Cell = { x: 0, y: -1 };
const DOWN: Cell = { x: 0, y: 1 };
const LEFT: Cell = { x: -1, y: 0 };
const RIGHT: Cell = { x: 1, y: 0 };

const START_SPEED = 7; // cells per second
const FOOD_COLORS = ['#fff3b0', '#ffd166', '#ff7b8a', '#ffffff'];

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;
    const parts = new Particles(280);

    /* ------------------------------ layout ------------------------------ */
    let lw = 0;
    let lh = 0;
    let cols = 29;
    let rows = 16;
    let cell = 28;
    let ox = 60;
    let oy = 16;
    let boardW = 800;
    let boardH = 448;
    let startCol = 7;
    let startRow = 2;
    let portrait = false;

    /* ------------------------------- state ------------------------------- */
    let cells: Cell[] = []; // head first
    let ghost: Cell = { x: 0, y: 0 }; // cell the tail is sliding away from
    let dir: Cell = DOWN;
    let queue: Cell[] = [];
    let foods: Food[] = [];
    let stepT = 0;
    let speed = START_SPEED;
    let score = 0;
    let state: 'play' | 'dead' = 'play';
    let deadT = 0;
    let newBest = false;
    let shake = 0;
    let flash = 0;
    let time = 0;
    let best = storage.get<number>('snake:best', 0);

    function computeLayout(w: number, h: number) {
      portrait = h > w * 1.15;
      rows = portrait ? 23 : 18;
      cols = portrait ? 14 : clamp(Math.round(rows * (w / h) * 0.94), 14, 36);
      const pad = clamp(Math.min(w, h) * 0.035, 8, 22);
      const cw = (w - pad * 2) / cols;
      const ch = (h - pad * 2) / rows;
      cell = Math.max(6, Math.floor(Math.min(cw, ch) * 10) / 10);
      boardW = cols * cell;
      boardH = rows * cell;
      ox = Math.round((w - boardW) / 2);
      oy = Math.round((h - boardH) / 2);
      startCol = clamp(Math.floor(cols * 0.27), 3, Math.max(3, cols - 5));
      startRow = 2;
    }

    function reset() {
      cells = [
        { x: startCol, y: startRow },
        { x: startCol, y: startRow - 1 },
        { x: startCol, y: startRow - 2 },
        { x: startCol - 1, y: startRow - 2 },
      ];
      ghost = { x: cells[cells.length - 1].x, y: cells[cells.length - 1].y };
      dir = DOWN;
      queue = [];
      speed = START_SPEED;
      stepT = 0;
      score = 0;
      state = 'play';
      deadT = 0;
      newBest = false;
      shake = 0;
      flash = 0;
      parts.clear();
      // deterministic opening snacks: one right in the snake's path, two nearby
      foods = [
        { x: startCol, y: startRow + 4, phase: 0 },
        { x: clamp(startCol + 5, 2, cols - 3), y: startRow - 1, phase: 1.7 },
        { x: clamp(startCol + 3, 2, cols - 3), y: clamp(startRow + 11, 2, rows - 3), phase: 3.1 },
      ];
      api.setScore('Score', 0, best || undefined);
      api.setProgress(null);
    }

    function spawnFood(): Food {
      for (let tries = 0; tries < 240; tries++) {
        const x = randInt(0, cols - 1);
        const y = randInt(0, rows - 1);
        const head = cells[0];
        if (Math.abs(head.x - x) + Math.abs(head.y - y) < 3) continue;
        if (cells.some((c) => c.x === x && c.y === y)) continue;
        if (foods.some((f) => f.x === x && f.y === y)) continue;
        return { x, y, phase: rand(0, TAU) };
      }
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (cells.some((c) => c.x === x && c.y === y)) continue;
          if (foods.some((f) => f.x === x && f.y === y)) continue;
          return { x, y, phase: rand(0, TAU) };
        }
      }
      return { x: 0, y: 0, phase: 0 };
    }

    function cellPx(c: Cell) {
      return { x: ox + (c.x + 0.5) * cell, y: oy + (c.y + 0.5) * cell };
    }

    function turn(d: Cell) {
      if (state !== 'play') return;
      const last = queue.length ? queue[queue.length - 1] : dir;
      if (d.x === last.x && d.y === last.y) return;
      if (d.x === -last.x && d.y === -last.y) return;
      if (queue.length >= 3) return;
      queue.push(d);
      audio.play('tick', { pitch: 0.8 + rand(-0.06, 0.06), gain: 0.05 });
    }

    function eat(idx: number) {
      const f = foods[idx];
      foods.splice(idx, 1);
      score++;
      speed = Math.min(15, speed + 0.3);
      foods.push(spawnFood());
      flash = 1;
      const p = cellPx(f);
      parts.burst(p.x, p.y, {
        count: api.reducedMotion ? 6 : 16,
        colors: FOOD_COLORS,
        speed: cell * 7,
        life: 0.5,
        size: cell * 0.13,
        drag: 0.92,
      });
      parts.burst(p.x, p.y, {
        count: api.reducedMotion ? 3 : 8,
        colors: ['#ffd166', '#ffffff'],
        speed: cell * 12,
        life: 0.32,
        size: cell * 0.13,
        shape: 'spark',
        drag: 0.95,
      });
      audio.play('pop', { pitch: 0.95 + Math.min(0.5, score * 0.03) });
      audio.play('chime', { pitch: 1 + Math.min(0.6, score * 0.035), gain: 0.07 });
      api.setScore('Score', score, best || undefined);
    }

    function die() {
      state = 'dead';
      deadT = 0;
      shake = 1;
      api.feel.hitStop(0.09);
      api.feel.haptic(24);
      stepT = 1 / speed; // freeze the interpolation at the last cell
      const p = cellPx(cells[0]);
      parts.burst(p.x, p.y, {
        count: api.reducedMotion ? 10 : 28,
        colors: ['#30d158', '#6ff7ff', '#b6ffcf', '#ffffff'],
        speed: cell * 9,
        life: 0.8,
        size: cell * 0.16,
        drag: 0.93,
      });
      parts.burst(p.x, p.y, {
        count: api.reducedMotion ? 4 : 12,
        colors: ['#ffffff', '#6ff7ff'],
        speed: cell * 15,
        life: 0.42,
        size: cell * 0.13,
        shape: 'spark',
        drag: 0.95,
      });
      audio.play('thud', { pitch: 0.9 });
      audio.play('error', { pitch: 0.85, gain: 0.11 });
      if (score > best) {
        best = score;
        newBest = true;
        storage.set('snake:best', best);
      }
      api.setScore('Score', score, best || undefined);
    }

    function step() {
      // apply queued turn
      while (queue.length) {
        const d = queue.shift()!;
        if (d.x === -dir.x && d.y === -dir.y) continue;
        if (d.x === dir.x && d.y === dir.y) continue;
        dir = d;
        break;
      }
      const head = cells[0];
      const nx = head.x + dir.x;
      const ny = head.y + dir.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) {
        die();
        return;
      }
      const eatIdx = foods.findIndex((f) => f.x === nx && f.y === ny);
      const growing = eatIdx >= 0;
      const last = cells.length - 1;
      for (let i = 0; i < cells.length; i++) {
        if (i === last && !growing) continue; // tail cell is vacated on this step
        if (cells[i].x === nx && cells[i].y === ny) {
          die();
          return;
        }
      }
      cells.unshift({ x: nx, y: ny });
      if (!growing) {
        ghost = cells.pop()!;
      } else {
        ghost = { x: cells[cells.length - 1].x, y: cells[cells.length - 1].y };
        eat(eatIdx);
      }
    }

    /* ------------------------------ pointer ------------------------------ */
    let swipeX = 0;
    let swipeY = 0;
    let swiping = false;
    pointer.onDown = (p) => {
      swipeX = p.x;
      swipeY = p.y;
      swiping = true;
    };
    pointer.onMove = (p) => {
      if (!swiping || state !== 'play') return;
      const dx = p.x - swipeX;
      const dy = p.y - swipeY;
      const th = Math.max(14, Math.min(api.stage.width, api.stage.height) * 0.05);
      if (Math.abs(dx) < th && Math.abs(dy) < th) return;
      if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? RIGHT : LEFT);
      else turn(dy > 0 ? DOWN : UP);
      swipeX = p.x;
      swipeY = p.y;
    };
    pointer.onUp = (p) => {
      swiping = false;
      if (state === 'dead' && deadT > 0.45 && !p.moved) reset();
    };

    /* ------------------------------- drawing ------------------------------ */
    function drawBackdrop(w: number, h: number) {
      const bg = ctx.createLinearGradient(0, 0, w * 0.6, h);
      bg.addColorStop(0, '#04090e');
      bg.addColorStop(0.5, '#07141b');
      bg.addColorStop(1, '#080d18');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // soft neon ambience so the dark scene is never flat
      const cx = w * 0.5;
      const cy = h * 0.5;
      const rad = Math.max(w, h) * 0.72;
      const aurora = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      aurora.addColorStop(0, 'rgba(48,209,88,0.16)');
      aurora.addColorStop(0.45, 'rgba(20,140,110,0.07)');
      aurora.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aurora;
      ctx.fillRect(0, 0, w, h);

      const corner = ctx.createRadialGradient(w * 0.06, h * 0.95, 0, w * 0.06, h * 0.95, Math.max(w, h) * 0.42);
      corner.addColorStop(0, 'rgba(100,210,255,0.12)');
      corner.addColorStop(1, 'rgba(100,210,255,0)');
      ctx.fillStyle = corner;
      ctx.fillRect(0, 0, w, h);

      const corner2 = ctx.createRadialGradient(w * 0.95, h * 0.05, 0, w * 0.95, h * 0.05, Math.max(w, h) * 0.38);
      corner2.addColorStop(0, 'rgba(191,90,242,0.10)');
      corner2.addColorStop(1, 'rgba(191,90,242,0)');
      ctx.fillStyle = corner2;
      ctx.fillRect(0, 0, w, h);

      // faint full-canvas scan grid
      const step = Math.max(22, Math.min(w, h) / 14);
      ctx.strokeStyle = 'rgba(120,220,190,0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = (w * 0.5) % step; x < w; x += step) {
        ctx.moveTo(Math.round(x) + 0.5, 0);
        ctx.lineTo(Math.round(x) + 0.5, h);
      }
      for (let y = (h * 0.5) % step; y < h; y += step) {
        ctx.moveTo(0, Math.round(y) + 0.5);
        ctx.lineTo(w, Math.round(y) + 0.5);
      }
      ctx.stroke();
    }

    function drawBoard() {
      const r = Math.min(cell * 0.9, 20);
      // board plate
      roundRectPath(ctx, ox - 3, oy - 3, boardW + 6, boardH + 6, r);
      ctx.fillStyle = 'rgba(8,24,26,0.78)';
      ctx.fill();
      // inner tint
      const inner = ctx.createLinearGradient(ox, oy, ox + boardW, oy + boardH);
      inner.addColorStop(0, 'rgba(48,209,88,0.07)');
      inner.addColorStop(0.5, 'rgba(8,20,26,0.0)');
      inner.addColorStop(1, 'rgba(100,210,255,0.06)');
      ctx.fillStyle = inner;
      ctx.fill();
      // cell grid lines
      ctx.strokeStyle = 'rgba(48,209,88,0.075)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 1; c < cols; c++) {
        const x = Math.round(ox + c * cell) + 0.5;
        ctx.moveTo(x, oy + 2);
        ctx.lineTo(x, oy + boardH - 2);
      }
      for (let rr = 1; rr < rows; rr++) {
        const y = Math.round(oy + rr * cell) + 0.5;
        ctx.moveTo(ox + 2, y);
        ctx.lineTo(ox + boardW - 2, y);
      }
      ctx.stroke();
      // glowing frame
      ctx.save();
      ctx.lineJoin = 'round';
      roundRectPath(ctx, ox - 3, oy - 3, boardW + 6, boardH + 6, r);
      ctx.strokeStyle = 'rgba(48,209,88,0.16)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = `rgba(90,235,160,${0.42 + flash * 0.35})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    function drawFoods() {
      for (const f of foods) {
        const c = cellPx(f);
        const pulse = 0.5 + 0.5 * Math.sin(time * 5 + f.phase);
        const R = cell * (0.3 + 0.03 * pulse);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(255,170,60,${0.07 + 0.04 * pulse})`;
        ctx.beginPath();
        ctx.arc(c.x, c.y, cell * 0.95, 0, TAU);
        ctx.fill();
        ctx.fillStyle = `rgba(255,90,120,${0.08 + 0.04 * pulse})`;
        ctx.beginPath();
        ctx.arc(c.x, c.y, cell * 0.62, 0, TAU);
        ctx.fill();
        ctx.restore();
        // pulse ring
        const rk = ((time * 0.7 + f.phase * 0.3) % 1 + 1) % 1;
        ctx.strokeStyle = `rgba(255,209,102,${0.45 * (1 - rk)})`;
        ctx.lineWidth = Math.max(1, cell * 0.06);
        ctx.beginPath();
        ctx.arc(c.x, c.y, cell * (0.34 + rk * 0.42), 0, TAU);
        ctx.stroke();
        // orb body
        const g = ctx.createRadialGradient(c.x - R * 0.32, c.y - R * 0.36, R * 0.08, c.x, c.y, R);
        g.addColorStop(0, '#fffbe6');
        g.addColorStop(0.3, '#ffe066');
        g.addColorStop(0.68, '#ffb347');
        g.addColorStop(1, '#ff5d73');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(c.x, c.y, R, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.ellipse(c.x - R * 0.3, c.y - R * 0.36, R * 0.24, R * 0.15, -0.6, 0, TAU);
        ctx.fill();
      }
    }

    function drawSnake(k: number) {
      const n = cells.length;
      if (n < 2) return;
      const ptsX: number[] = [];
      const ptsY: number[] = [];
      for (let i = n - 1; i >= 0; i--) {
        const lead = cells[i];
        const lag = i === n - 1 ? ghost : cells[i + 1];
        ptsX.push(ox + (lerp(lag.x, lead.x, k) + 0.5) * cell);
        ptsY.push(oy + (lerp(lag.y, lead.y, k) + 0.5) * cell);
      }
      const hx = ptsX[n - 1];
      const hy = ptsY[n - 1];
      const tx = ptsX[0];
      const ty = ptsY[0];

      ctx.save();
      ctx.globalAlpha = state === 'dead' ? 0.62 : 1;

      // neon halo (additive soft discs along the body)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = 'rgba(48,209,88,0.05)';
        ctx.beginPath();
        ctx.arc(ptsX[i], ptsY[i], cell * 0.98, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(80,240,200,0.06)';
        ctx.beginPath();
        ctx.arc(ptsX[i], ptsY[i], cell * 0.64, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // body ribbon (tail tip is tapered separately)
      const from = n > 3 ? 1 : 0;
      const strokeRibbon = () => {
        ctx.beginPath();
        ctx.moveTo(ptsX[from], ptsY[from]);
        for (let i = from + 1; i < n; i++) ctx.lineTo(ptsX[i], ptsY[i]);
        ctx.stroke();
      };
      const grad = ctx.createLinearGradient(hx, hy, tx, ty);
      grad.addColorStop(0, '#7dfbe4');
      grad.addColorStop(0.32, '#3fe08a');
      grad.addColorStop(1, '#12924d');
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(48,209,88,0.28)';
      ctx.lineWidth = cell * 0.76;
      strokeRibbon();
      ctx.strokeStyle = grad;
      ctx.lineWidth = cell * 0.62;
      strokeRibbon();
      ctx.strokeStyle = 'rgba(230,255,240,0.5)';
      ctx.lineWidth = cell * 0.15;
      strokeRibbon();

      // tapered tail tip
      if (n > 3) {
        ctx.fillStyle = 'rgba(48,209,88,0.28)';
        ctx.beginPath();
        ctx.arc((tx + ptsX[1]) / 2, (ty + ptsY[1]) / 2, cell * 0.36, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#1fb866';
        ctx.beginPath();
        ctx.arc((tx + ptsX[1]) / 2, (ty + ptsY[1]) / 2, cell * 0.28, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#1aa65c';
        ctx.beginPath();
        ctx.arc(tx, ty, cell * 0.17, 0, TAU);
        ctx.fill();
      }

      // head
      const ang = Math.atan2(ptsY[n - 1] - ptsY[n - 2], ptsX[n - 1] - ptsX[n - 2]);
      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(ang);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(110,245,225,0.11)';
      ctx.beginPath();
      ctx.arc(0, 0, cell * 0.9, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      const hg = ctx.createRadialGradient(-cell * 0.1, -cell * 0.12, cell * 0.04, 0, 0, cell * 0.46);
      hg.addColorStop(0, '#e3fff4');
      hg.addColorStop(0.35, '#63f2c4');
      hg.addColorStop(1, '#22ad66');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.ellipse(cell * 0.03, 0, cell * 0.43, cell * 0.38, 0, 0, TAU);
      ctx.fill();
      // tongue flick
      if (state === 'play' && Math.sin(time * 3.1) > 0.82) {
        ctx.strokeStyle = '#ff6b9a';
        ctx.lineWidth = Math.max(1.2, cell * 0.065);
        ctx.lineCap = 'round';
        const t0 = cell * 0.38;
        const t1 = cell * 0.68;
        ctx.beginPath();
        ctx.moveTo(t0, 0);
        ctx.lineTo(t1, 0);
        ctx.moveTo(t1, 0);
        ctx.lineTo(t1 + cell * 0.1, -cell * 0.09);
        ctx.moveTo(t1, 0);
        ctx.lineTo(t1 + cell * 0.1, cell * 0.09);
        ctx.stroke();
      }
      // eyes
      if (state === 'dead') {
        ctx.strokeStyle = '#06231a';
        ctx.lineWidth = Math.max(1.4, cell * 0.075);
        ctx.lineCap = 'round';
        for (const s of [-1, 1]) {
          const ex = cell * 0.15;
          const ey = cell * 0.17 * s;
          const er = cell * 0.085;
          ctx.beginPath();
          ctx.moveTo(ex - er, ey - er);
          ctx.lineTo(ex + er, ey + er);
          ctx.moveTo(ex + er, ey - er);
          ctx.lineTo(ex - er, ey + er);
          ctx.stroke();
        }
      } else {
        for (const s of [-1, 1]) {
          const ex = cell * 0.15;
          const ey = cell * 0.17 * s;
          const er = cell * 0.105;
          ctx.fillStyle = '#f4fff8';
          ctx.beginPath();
          ctx.arc(ex, ey, er, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#06231a';
          ctx.beginPath();
          ctx.arc(ex + er * 0.34, ey, er * 0.54, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.restore();
    }

    function drawOverlay(w: number, h: number) {
      if (state !== 'dead') return;
      const k = easeOutCubic(clamp(deadT / 0.3, 0, 1));
      ctx.fillStyle = `rgba(3,8,10,${0.5 * k})`;
      ctx.fillRect(0, 0, w, h);
      const pw = Math.min(w * 0.78, 380);
      const ph = Math.min(h * 0.5, 232);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2 - (1 - k) * 14;
      ctx.save();
      ctx.globalAlpha = k;
      roundRectPath(ctx, px, py, pw, ph, Math.min(24, ph * 0.14));
      ctx.fillStyle = 'rgba(9,22,24,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(48,209,88,0.16)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(110,240,170,0.6)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const cx = w / 2;
      const unit = Math.min(pw, ph);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff6b7d';
      ctx.font = `800 ${Math.max(15, unit * 0.125)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillText('GAME OVER', cx, py + ph * 0.22);
      ctx.fillStyle = '#eafff3';
      ctx.font = `800 ${Math.max(20, unit * 0.2)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillText(`${score}`, cx, py + ph * 0.47);
      ctx.fillStyle = newBest ? '#ffd166' : 'rgba(190,235,215,0.72)';
      ctx.font = `600 ${Math.max(11, unit * 0.078)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillText(newBest ? `★ New best · length ${4 + score}` : `Best ${best} · length ${4 + score}`, cx, py + ph * 0.66);
      const blink = 0.62 + 0.38 * Math.sin(time * 4.4);
      ctx.fillStyle = `rgba(233,255,244,${blink})`;
      ctx.font = `700 ${Math.max(11, unit * 0.08)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillText('Tap or press Space to restart', cx, py + ph * 0.84);
      ctx.restore();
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
        reset();
      }

      /* ------------------------------ update ----------------------------- */
      if (state === 'play') {
        if (keys.consume('ArrowLeft', 'KeyA')) turn(LEFT);
        if (keys.consume('ArrowRight', 'KeyD')) turn(RIGHT);
        if (keys.consume('ArrowUp', 'KeyW')) turn(UP);
        if (keys.consume('ArrowDown', 'KeyS')) turn(DOWN);
        stepT += dt;
        let guard = 0;
        while (state === 'play' && stepT >= 1 / speed && guard++ < 4) {
          stepT -= 1 / speed;
          step();
        }
      } else {
        deadT += dt;
        const restart = keys.consume('Space', 'Enter');
        if (deadT > 0.45 && restart) reset();
      }
      if (shake > 0) shake = Math.max(0, shake - dt * 3.4);
      if (flash > 0) flash = Math.max(0, flash - dt * 4);
      parts.update(dt);

      /* ------------------------------- draw ------------------------------ */
      drawBackdrop(w, h);
      const shx = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * cell * 0.45 * shake : 0;
      const shy = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * cell * 0.45 * shake : 0;
      ctx.save();
      ctx.translate(shx, shy);
      drawBoard();
      drawFoods();
      const k = state === 'dead' ? 1 : clamp(stepT * speed, 0, 1);
      drawSnake(k);
      parts.draw(ctx);
      ctx.restore();
      drawOverlay(w, h);
    });

    api.hint('Arrows, WASD or swipe to steer the neon snake');
    return {
      destroy() {
        parts.clear();
      },
    };
  },
};

export default game;

import type { GameApi, GameModule } from './types';
import { clamp, easeOutBack, easeOutCubic, hexToRgba, randInt, chance, roundRectPath } from '../lib/math';
import { Particles } from '../lib/particles';

const SLIDE = 0.1;
const POP = 0.16;
const SPAWN = 0.14;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

type Dir = 'left' | 'right' | 'up' | 'down';

interface Tile {
  id: number;
  v: number;
  r: number;
  c: number;
  fr: number;
  fc: number;
  t: number;
  spawn: boolean;
  dead: boolean;
  /** >= 0 while a merge pop is playing (starts counting immediately, pops after the slide lands) */
  mergePop: number;
}
interface UndoSnap {
  vals: number[][];
  score: number;
  won: boolean;
}

function tileStyle(v: number): { bg: string; fg: string } {
  switch (v) {
    case 2:
      return { bg: '#eee4da', fg: '#776e65' };
    case 4:
      return { bg: '#ede0c8', fg: '#776e65' };
    case 8:
      return { bg: '#f2b179', fg: '#ffffff' };
    case 16:
      return { bg: '#f59563', fg: '#ffffff' };
    case 32:
      return { bg: '#f67c5f', fg: '#ffffff' };
    case 64:
      return { bg: '#f65e3b', fg: '#ffffff' };
    case 128:
      return { bg: '#edcf72', fg: '#ffffff' };
    case 256:
      return { bg: '#edcc61', fg: '#ffffff' };
    case 512:
      return { bg: '#edc850', fg: '#ffffff' };
    case 1024:
      return { bg: '#edc53f', fg: '#ffffff' };
    case 2048:
      return { bg: '#edc22e', fg: '#ffffff' };
    default:
      return { bg: '#3c3a32', fg: '#ffffff' };
  }
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;
    const parts = new Particles(220);

    const emptyGrid = (): (Tile | null)[][] => [
      [null, null, null, null],
      [null, null, null, null],
      [null, null, null, null],
      [null, null, null, null],
    ];

    let w = 0;
    let h = 0;
    let box = { x: 0, y: 0, size: 0, gap: 0, tile: 0, topSafe: 60 };
    let undoRect = { x: 0, y: 0, w: 78, h: 30 };

    let grid: (Tile | null)[][] = emptyGrid();
    let tiles: Tile[] = [];
    let nextId = 1;
    let score = 0;
    let best = storage.get<number>('merge-2048:best', 0);
    let state: 'play' | 'over' = 'play';
    let overT = 0;
    let won = false;
    let toast = 0;
    let slideLock = 0;
    let undoStack: UndoSnap[] = [];
    let shake = 0;
    let floaters: { x: number; y: number; text: string; t: number; color: string }[] = [];
    let downX = 0;
    let downY = 0;
    let downActive = false;
    let downUndoTap = false;

    function computeBox(W: number, H: number) {
      const topSafe = clamp(H * 0.13, 56, 68);
      const padX = clamp(Math.min(W, H) * 0.05, 12, 28);
      const size = Math.max(120, Math.min(W - padX * 2, H - topSafe * 2));
      const gap = Math.max(5, size * 0.026);
      const tile = (size - gap * 5) / 4;
      box = { x: (W - size) / 2, y: (H - size) / 2, size, gap, tile, topSafe };
      const uw = clamp(W * 0.2, 68, 88);
      undoRect = { x: W - 14 - uw, y: 12, w: uw, h: 30 };
    }

    function cellCenter(r: number, c: number) {
      return {
        x: box.x + box.gap + c * (box.tile + box.gap) + box.tile / 2,
        y: box.y + box.gap + r * (box.tile + box.gap) + box.tile / 2,
      };
    }

    function syncHud() {
      api.setScore('Score', score, best || undefined);
    }

    function addTile(r: number, c: number, v: number, spawn: boolean): Tile {
      const tl: Tile = { id: nextId++, v, r, c, fr: r, fc: c, t: spawn ? 0 : 99, spawn, dead: false, mergePop: -1 };
      grid[r][c] = tl;
      tiles.push(tl);
      return tl;
    }

    function reset() {
      grid = emptyGrid();
      tiles = [];
      nextId = 1;
      score = 0;
      state = 'play';
      overT = 0;
      won = false;
      toast = 0;
      slideLock = 0;
      undoStack = [];
      floaters = [];
      shake = 0;
      parts.clear();
      // deterministic opening: a 2 at (col 1, row 0) and a 2 at (col 2, row 1)
      addTile(0, 1, 2, true);
      addTile(1, 2, 2, true);
      syncHud();
    }

    function canMove(): boolean {
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const tl = grid[r][c];
          if (!tl) return true;
          const right = c < 3 ? grid[r][c + 1] : null;
          if (right && right.v === tl.v) return true;
          const down = r < 3 ? grid[r + 1][c] : null;
          if (down && down.v === tl.v) return true;
        }
      }
      return false;
    }

    function doMove(dir: Dir) {
      if (state !== 'play' || slideLock > 0) return;
      const order = dir === 'left' || dir === 'up' ? [0, 1, 2, 3] : [3, 2, 1, 0];
      const cellFor = (line: number, slot: number): [number, number] => {
        if (dir === 'left') return [line, slot];
        if (dir === 'right') return [line, 3 - slot];
        if (dir === 'up') return [slot, line];
        return [3 - slot, line];
      };
      const snap: UndoSnap = { vals: grid.map((row) => row.map((tl) => (tl ? tl.v : 0))), score, won };
      const nextGrid = emptyGrid();
      const deadList: Tile[] = [];
      const merges: { r: number; c: number; v: number }[] = [];
      let moved = false;
      let gained = 0;
      let maxNew = 0;

      for (let line = 0; line < 4; line++) {
        const seq: Tile[] = [];
        for (let k = 0; k < 4; k++) {
          const [rr, cc] = cellFor(line, order[k]);
          const tl = grid[rr][cc];
          if (tl) seq.push(tl);
        }
        let slot = 0;
        let last: Tile | null = null;
        let lastMerged = false;
        for (const tl of seq) {
          if (last && !lastMerged && last.v === tl.v) {
            const [tr, tc] = cellFor(line, slot - 1);
            tl.fr = tl.r;
            tl.fc = tl.c;
            tl.r = tr;
            tl.c = tc;
            tl.t = 0;
            tl.spawn = false;
            tl.dead = true;
            last.v *= 2;
            last.mergePop = 0;
            last.spawn = false;
            gained += last.v;
            if (last.v > maxNew) maxNew = last.v;
            merges.push({ r: tr, c: tc, v: last.v });
            deadList.push(tl);
            lastMerged = true;
            moved = true;
          } else {
            const [tr, tc] = cellFor(line, slot);
            if (tr !== tl.r || tc !== tl.c) {
              tl.fr = tl.r;
              tl.fc = tl.c;
              tl.r = tr;
              tl.c = tc;
              tl.t = 0;
              tl.spawn = false;
              tl.dead = false;
              moved = true;
            }
            nextGrid[tr][tc] = tl;
            last = tl;
            lastMerged = false;
            slot++;
          }
        }
      }

      if (!moved) {
        audio.play('tick', { pitch: 0.6, gain: 0.07 });
        return;
      }

      // commit
      grid = nextGrid;
      const live: Tile[] = [];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const tl = grid[r][c];
          if (tl) live.push(tl);
        }
      }
      tiles = live.concat(deadList);
      undoStack.push(snap);
      if (undoStack.length > 4) undoStack.shift();
      score += gained;
      if (score > best) {
        best = score;
        storage.set('merge-2048:best', best);
      }
      syncHud();
      slideLock = SLIDE;
      audio.play('whoosh', { pitch: 1.6 + Math.random() * 0.25, gain: 0.09 });
      if (gained > 0) {
        audio.play('pop', { pitch: clamp(0.85 + Math.log2(Math.max(4, maxNew)) * 0.07, 0.8, 1.7), gain: 0.2 });
      }
      for (const m of merges) {
        const cc = cellCenter(m.r, m.c);
        floaters.push({ x: cc.x, y: cc.y - box.tile * 0.12, text: `+${m.v}`, t: -SLIDE, color: m.v >= 128 ? '#fff3b0' : '#ffffff' });
        const st = tileStyle(m.v);
        parts.burst(cc.x, cc.y, {
          count: api.reducedMotion ? 4 : 10,
          colors: [st.bg, '#ffffff', '#ffd60a'],
          speed: box.tile * 1.7,
          life: 0.45,
          size: Math.max(3, box.tile * 0.06),
          shape: 'circle',
          drag: 0.93,
        });
      }

      // spawn a fresh 2 (90%) or 4 (10%)
      const empties: [number, number][] = [];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          if (!grid[r][c]) empties.push([r, c]);
        }
      }
      if (empties.length) {
        const [sr, sc] = empties[randInt(0, empties.length - 1)];
        addTile(sr, sc, chance(0.1) ? 4 : 2, true);
      }

      // 2048 win toast (game keeps going)
      if (!won && maxNew >= 2048) {
        won = true;
        toast = 2.4;
        audio.play('success', { pitch: 1.05 });
        audio.play('bell', { pitch: 1.1 });
        const big = merges.find((m) => m.v >= 2048) ?? merges[merges.length - 1];
        if (big) {
          const c0 = cellCenter(big.r, big.c);
          parts.burst(c0.x, c0.y, {
            count: api.reducedMotion ? 12 : 36,
            colors: ['#edc22e', '#fff3b0', '#ffffff', '#ff9f0a'],
            speed: 260,
            life: 0.9,
            size: 5,
            gravity: 160,
            shape: 'spark',
          });
        }
      }

      if (!canMove()) {
        state = 'over';
        overT = 0;
        shake = 1;
        api.feel.hitStop(0.08);
        api.feel.haptic(22);
        audio.play('thud', { pitch: 1, gain: 0.2 });
      }
    }

    function undo() {
      if (!undoStack.length || state !== 'play') return;
      const snap = undoStack.pop();
      if (!snap) return;
      grid = emptyGrid();
      tiles = [];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const v = snap.vals[r][c];
          if (v) addTile(r, c, v, false);
        }
      }
      score = snap.score;
      won = snap.won;
      slideLock = 0;
      floaters = [];
      parts.clear();
      audio.play('drop', { pitch: 0.9, gain: 0.16 });
      syncHud();
    }

    pointer.onDown = (p) => {
      downX = p.x;
      downY = p.y;
      downActive = true;
      downUndoTap = false;
      if (state === 'over') {
        if (overT > 0.3) {
          reset();
          audio.play('click', { pitch: 1.1 });
        }
        return;
      }
      if (p.x >= undoRect.x && p.x <= undoRect.x + undoRect.w && p.y >= undoRect.y && p.y <= undoRect.y + undoRect.h) {
        downUndoTap = true;
        undo();
      }
    };
    pointer.onUp = (p) => {
      if (!downActive) return;
      downActive = false;
      if (downUndoTap || state !== 'play') return;
      const dx = p.x - downX;
      const dy = p.y - downY;
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      if (Math.max(ax, ay) < 24) return;
      if (ax > ay) doMove(dx > 0 ? 'right' : 'left');
      else doMove(dy > 0 ? 'down' : 'up');
    };

    function tilePos(tl: Tile) {
      const k = easeOutCubic(clamp(tl.t / SLIDE, 0, 1));
      const rr = tl.fr + (tl.r - tl.fr) * k;
      const cc = tl.fc + (tl.c - tl.fc) * k;
      return {
        x: box.x + box.gap + cc * (box.tile + box.gap) + box.tile / 2,
        y: box.y + box.gap + rr * (box.tile + box.gap) + box.tile / 2,
      };
    }

    api.onFrame((dt, t) => {
      const W = api.stage.width;
      const H = api.stage.height;
      if (W !== w || H !== h) {
        w = W;
        h = H;
        computeBox(w, h);
      }

      // ---- input: keyboard one-shots ----
      if (state === 'over') {
        if (keys.consume('ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'Enter')) {
          reset();
          audio.play('click', { pitch: 1.1 });
        }
      } else if (keys.consume('ArrowLeft', 'KeyA')) {
        doMove('left');
      } else if (keys.consume('ArrowRight', 'KeyD')) {
        doMove('right');
      } else if (keys.consume('ArrowUp', 'KeyW')) {
        doMove('up');
      } else if (keys.consume('ArrowDown', 'KeyS')) {
        doMove('down');
      } else if (keys.consume('KeyZ')) {
        undo();
      }

      // ---- update ----
      slideLock = Math.max(0, slideLock - dt);
      shake = Math.max(0, shake - dt * 4);
      if (state === 'over') overT += dt;
      if (toast > 0) toast = Math.max(0, toast - dt);
      for (let i = tiles.length - 1; i >= 0; i--) {
        const tl = tiles[i];
        tl.t += dt;
        if (tl.mergePop >= 0) {
          tl.mergePop += dt;
          if (tl.mergePop > SLIDE + POP) tl.mergePop = -1;
        }
        if (tl.dead && tl.t >= SLIDE) tiles.splice(i, 1);
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        floaters[i].t += dt;
        if (floaters[i].t >= 0.6) floaters.splice(i, 1);
      }
      parts.update(dt);

      // ---- draw ----
      const pal = api.palette();
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (pal.dark) {
        bg.addColorStop(0, '#221d19');
        bg.addColorStop(1, '#141110');
      } else {
        bg.addColorStop(0, '#fbf7ee');
        bg.addColorStop(1, '#efe7d6');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w / 2, h / 2, box.size * 0.1, w / 2, h / 2, box.size * 0.9);
      glow.addColorStop(0, hexToRgba('#ff9f0a', pal.dark ? 0.16 : 0.13));
      glow.addColorStop(1, hexToRgba('#ff9f0a', 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const sx = Math.sin(t * 62) * shake * 6;
      const sy = Math.cos(t * 51) * shake * 4;
      const rad = box.tile * 0.12;
      ctx.save();
      ctx.translate(sx, sy);

      // board plate
      ctx.fillStyle = pal.dark ? '#5f5349' : '#bbada0';
      roundRectPath(ctx, box.x - box.gap * 0.8, box.y - box.gap * 0.8, box.size + box.gap * 1.6, box.size + box.gap * 1.6, box.size * 0.045);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      roundRectPath(ctx, box.x - box.gap * 0.8 + 1, box.y - box.gap * 0.8 + 1, box.size + box.gap * 1.6 - 2, box.size + box.gap * 1.6 - 2, box.size * 0.045);
      ctx.stroke();

      // empty cells
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.07)' : 'rgba(238,228,218,0.38)';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const cc = cellCenter(r, c);
          roundRectPath(ctx, cc.x - box.tile / 2, cc.y - box.tile / 2, box.tile, box.tile, rad);
          ctx.fill();
        }
      }

      // tiles
      for (const tl of tiles) {
        let scale = 1;
        if (tl.spawn) {
          scale = easeOutBack(clamp(tl.t / SPAWN, 0, 1));
        } else if (tl.mergePop >= 0) {
          const k = clamp((tl.mergePop - SLIDE) / POP, 0, 1);
          if (k > 0) scale = 1 + 0.16 * Math.sin(Math.PI * k);
        }
        if (scale <= 0.02) continue;
        const pos = tilePos(tl);
        const st = tileStyle(tl.v);
        const size = box.tile * scale;
        const tx = pos.x - size / 2;
        const ty = pos.y - size / 2;
        const rrad = size * 0.12;
        // drop shadow
        ctx.fillStyle = 'rgba(52,32,14,0.18)';
        roundRectPath(ctx, tx, ty + size * 0.045, size, size, rrad);
        ctx.fill();
        // body
        ctx.fillStyle = st.bg;
        roundRectPath(ctx, tx, ty, size, size, rrad);
        ctx.fill();
        // glossy sheen
        const tg = ctx.createLinearGradient(0, ty, 0, ty + size);
        tg.addColorStop(0, 'rgba(255,255,255,0.3)');
        tg.addColorStop(0.45, 'rgba(255,255,255,0.04)');
        tg.addColorStop(1, 'rgba(0,0,0,0.09)');
        ctx.fillStyle = tg;
        roundRectPath(ctx, tx, ty, size, size, rrad);
        ctx.fill();
        // number
        const digits = String(tl.v).length;
        const fs = size * (digits <= 2 ? 0.44 : digits === 3 ? 0.37 : digits === 4 ? 0.31 : 0.25);
        ctx.font = `800 ${fs}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = st.fg;
        ctx.fillText(String(tl.v), pos.x, pos.y + fs * 0.045);
      }

      // merge floaters
      for (const f of floaters) {
        if (f.t < 0) continue;
        const k = clamp(f.t / 0.6, 0, 1);
        const yy = f.y - easeOutCubic(k) * box.tile * 0.7;
        ctx.save();
        ctx.globalAlpha = 1 - k * k;
        ctx.font = `800 ${Math.round(clamp(box.tile * 0.24, 14, 26))}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(60,40,10,0.75)';
        ctx.strokeText(f.text, f.x, yy);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, yy);
        ctx.restore();
      }

      parts.draw(ctx);
      ctx.restore();

      // undo chip (top-right)
      const canUndo = undoStack.length > 0 && state === 'play';
      ctx.save();
      ctx.globalAlpha = canUndo ? 1 : 0.42;
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.8)';
      roundRectPath(ctx, undoRect.x, undoRect.y, undoRect.w, undoRect.h, 15);
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.22)' : 'rgba(90,70,40,0.2)';
      ctx.lineWidth = 1.5;
      roundRectPath(ctx, undoRect.x, undoRect.y, undoRect.w, undoRect.h, 15);
      ctx.stroke();
      ctx.fillStyle = pal.dark ? '#f5f5f7' : '#5c5148';
      ctx.font = `700 ${Math.round(clamp(undoRect.w * 0.17, 12, 14))}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('↶ Undo', undoRect.x + undoRect.w / 2, undoRect.y + undoRect.h / 2 + 0.5);
      ctx.restore();

      // 2048 toast
      if (toast > 0) {
        const a = Math.min(1, toast / 0.4, (2.4 - toast) / 0.18 + 0.2);
        const pop = easeOutBack(clamp((2.4 - toast) / 0.3, 0, 1));
        const msg = 'You made 2048!';
        const fs = Math.round(clamp(Math.min(w, h) * 0.07, 22, 34));
        ctx.save();
        ctx.globalAlpha = clamp(a, 0, 1);
        ctx.translate(w / 2, h / 2);
        ctx.scale(pop, pop);
        ctx.font = `900 ${fs}px ${FONT}`;
        const tw = ctx.measureText(msg).width;
        const bw = Math.min(w - 16, tw + 44);
        const bh = fs + 26;
        ctx.fillStyle = 'rgba(30,24,12,0.9)';
        roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(237,194,46,0.85)';
        ctx.lineWidth = 2.5;
        roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd60a';
        ctx.fillText(msg, 0, 1);
        ctx.restore();
      }

      // game over overlay
      if (state === 'over') {
        const k = clamp(overT / 0.3, 0, 1);
        ctx.fillStyle = `rgba(18,13,8,${0.62 * k})`;
        ctx.fillRect(0, 0, w, h);
        const pop = easeOutBack(clamp(overT / 0.34, 0, 1));
        const cw = clamp(w * 0.74, 236, 340);
        const ch = clamp(h * 0.56, 190, 236);
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.scale(pop, pop);
        ctx.fillStyle = pal.dark ? '#2b2521' : '#faf6ec';
        roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, 24);
        ctx.fill();
        ctx.strokeStyle = 'rgba(237,194,46,0.75)';
        ctx.lineWidth = 2.5;
        roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, 24);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = pal.dark ? '#f5f5f7' : '#3c3a32';
        ctx.font = `800 ${Math.round(clamp(cw * 0.088, 20, 28))}px ${FONT}`;
        ctx.fillText('Game over', 0, -ch / 2 + ch * 0.18);
        ctx.fillStyle = '#edc22e';
        ctx.font = `900 ${Math.round(clamp(cw * 0.16, 34, 48))}px ${FONT}`;
        ctx.fillText(String(score), 0, -ch / 2 + ch * 0.45);
        ctx.fillStyle = pal.dark ? '#b9b0a6' : '#776e65';
        ctx.font = `600 ${Math.round(clamp(cw * 0.05, 13, 16))}px ${FONT}`;
        ctx.fillText(`Best: ${best}`, 0, -ch / 2 + ch * 0.63);
        const pw = clamp(cw * 0.58, 150, 206);
        const ph = clamp(ch * 0.17, 32, 40);
        const py = ch / 2 - ph - ch * 0.1;
        const pg = ctx.createLinearGradient(-pw / 2, 0, pw / 2, 0);
        pg.addColorStop(0, '#f2b134');
        pg.addColorStop(1, '#edc22e');
        ctx.fillStyle = pg;
        roundRectPath(ctx, -pw / 2, py, pw, ph, ph / 2);
        ctx.fill();
        ctx.fillStyle = '#3a2a00';
        ctx.font = `800 ${Math.round(clamp(ph * 0.42, 13, 16))}px ${FONT}`;
        ctx.fillText('Tap to restart', 0, py + ph / 2 + 0.5);
        ctx.restore();
      }
    });

    reset();
    api.hint('Arrow keys, WASD or swipe to merge tiles — join the 2s!');
  },
};

export default game;

import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, TAU, roundRectPath, seeded } from '../lib/math';

const EMPTY = 0;
const SAND = 1;
const WATER = 2;
const FIRE = 3;
const STONE = 4;
const WOOD = 5;
const EMBER = 6;

type ToolId = 'sand' | 'water' | 'fire' | 'erase';
type ChipId = ToolId | 'clear';

interface Chip {
  id: ChipId;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const TOOL_COLOR: Record<ChipId, string> = {
  sand: '#e0a458',
  water: '#3aa0ff',
  fire: '#ff7a1a',
  erase: '#b9b9c4',
  clear: '#ff5a4f',
};
const TOOL_LABEL: Record<ToolId, string> = { sand: 'Sand', water: 'Water', fire: 'Fire', erase: 'Erase' };
const TOOL_TEXT_ON: Record<ToolId, string> = { sand: '#2a1a05', water: '#ffffff', fire: '#2a1000', erase: '#16161a' };

const SAND_TONES = [[228, 168, 92], [212, 148, 62], [242, 196, 118], [198, 132, 54]];
const WATER_TONES = [[56, 158, 255], [46, 124, 222], [92, 186, 255], [38, 108, 198]];
const FIRE_TONES = [[255, 216, 40], [255, 158, 24], [255, 92, 32], [255, 238, 130]];
const EMBER_TONES = [[186, 66, 26], [128, 44, 22], [232, 116, 36], [96, 36, 20]];
const STONE_TONES = [[108, 114, 128], [92, 98, 112], [122, 128, 142], [80, 86, 98]];
const WOOD_TONES = [[142, 92, 46], [162, 108, 62], [118, 74, 36], [150, 98, 52]];

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio } = api;

    let layoutW = 0;
    let layoutH = 0;
    let base = 0;

    // scene box
    let bx = 0;
    let by = 0;
    let bw = 0;
    let bh = 0;

    // grid
    let gw = 0;
    let gh = 0;
    let cells = new Uint8Array(0);
    let life = new Uint8Array(0);
    let moved = new Uint8Array(0);
    let off: HTMLCanvasElement | null = null;
    let octx: CanvasRenderingContext2D | null = null;
    let img: ImageData | null = null;
    let tick = 0;
    let gridDirty = true;
    let frameNo = 0;

    let chips: Chip[] = [];
    let selected: ToolId = 'sand';
    let pouring = false;
    let pourX = 0;
    let pourY = 0;
    let sfxCooldown = 0;
    let speckSeed = seeded(5150);

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      base = Math.min(w, h);
      const pad = clamp(base * 0.032, 6, 16);
      const labels: { id: ChipId; label: string }[] = [
        { id: 'sand', label: 'Sand' },
        { id: 'water', label: 'Water' },
        { id: 'fire', label: 'Fire' },
        { id: 'erase', label: 'Erase' },
        { id: 'clear', label: 'Clear' },
      ];
      let fs = clamp(base * 0.036, 11, 15);
      let gap = fs * 0.45;
      ctx.font = `700 ${fs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      let widths = labels.map((l) => ctx.measureText(l.label).width + fs * 2.4);
      const maxW = w - pad * 2;
      let total = widths.reduce((a, b) => a + b, 0) + gap * (labels.length - 1);
      if (total > maxW) {
        const k = maxW / total;
        fs *= k;
        gap *= k;
        widths = widths.map((nw) => nw * k);
      }
      const chipH = fs * 2.1;
      chips = [];
      let cx = pad;
      for (let i = 0; i < labels.length; i++) {
        chips.push({ id: labels[i].id, label: labels[i].label, x: cx, y: pad, w: widths[i], h: chipH });
        cx += widths[i] + gap;
      }

      by = pad + chipH + clamp(pad * 0.8, 5, 12);
      bx = pad;
      bw = w - pad * 2;
      bh = h - by - pad;

      // grid resolution: ~28k cells regardless of aspect (finer pixels)
      const targetCells = 28000;
      const cell = Math.sqrt((bw * bh) / targetCells);
      const ngw = clamp(Math.round(bw / cell), 40, 320);
      const ngh = clamp(Math.round(bh / cell), 40, 320);
      if (ngw !== gw || ngh !== gh || !off) {
        gw = ngw;
        gh = ngh;
        cells = new Uint8Array(gw * gh);
        life = new Uint8Array(gw * gh);
        moved = new Uint8Array(gw * gh);
        off = document.createElement('canvas');
        off.width = gw;
        off.height = gh;
        octx = off.getContext('2d');
        img = octx ? octx.createImageData(gw, gh) : null;
        speckSeed = seeded(5150);
        seedScene();
      }
    }

    function setCell(x: number, y: number, c: number) {
      if (x < 0 || x >= gw || y < 0 || y >= gh) return;
      cells[y * gw + x] = c;
    }

    function seedScene() {
      cells.fill(0);
      life.fill(0);
      moved.fill(0);
      const rnd = seeded(90210);
      const floorRows = Math.max(3, Math.round(gh * 0.06));
      const floorTop = gh - floorRows;
      const colTop = new Int16Array(gw);
      for (let x = 0; x < gw; x++) {
        const raise = (x * 7 + 3) % 13 < 4 ? 1 : 0;
        const top = Math.max(0, floorTop - raise);
        colTop[x] = top;
        for (let y = top; y < gh; y++) cells[y * gw + x] = STONE;
      }
      // sand dune on the left
      const duneW = Math.round(gw * 0.42);
      const duneH = Math.max(6, Math.round(gh * 0.21));
      for (let x = 0; x < duneW; x++) {
        const k = x / duneW;
        const hgt = Math.round(duneH * Math.pow(Math.sin(Math.PI * k), 1.25) * (0.82 + 0.18 * rnd()));
        for (let y = colTop[x] - hgt; y < colTop[x]; y++) if (y >= 0) cells[y * gw + x] = SAND;
      }
      // wooden crate between dune and pool
      const crateX0 = Math.round(gw * 0.445);
      const crateX1 = Math.round(gw * 0.52);
      const crateH = Math.max(6, Math.round(gh * 0.15));
      for (let x = crateX0; x < crateX1; x++) {
        for (let y = colTop[x] - crateH; y < colTop[x]; y++) if (y >= 0) cells[y * gw + x] = WOOD;
      }
      // stone basin + pool + wooden shelf
      const poolL = Math.round(gw * 0.54);
      const poolR = Math.round(gw * 0.94);
      const wallT = Math.max(2, Math.round(gw * 0.017));
      const poolH = Math.max(8, Math.round(gh * 0.25));
      const wallTop = floorTop - poolH;
      for (let y = Math.max(0, wallTop); y < floorTop; y++) {
        for (let k = 0; k < wallT; k++) {
          setCell(poolL + k, y, STONE);
          setCell(poolR - 1 - k, y, STONE);
        }
      }
      const waterTop = Math.round(floorTop - poolH * 0.78);
      for (let x = poolL + wallT; x < poolR - wallT; x++) {
        for (let y = Math.max(0, waterTop); y < floorTop; y++) {
          if (cells[y * gw + x] === EMPTY) cells[y * gw + x] = WATER;
        }
      }
      // wooden shelf resting on the left wall top, with a little sand piled on it
      const shelfT = Math.max(2, Math.round(gh * 0.028));
      const shelfY = wallTop - shelfT;
      const shelfX0 = poolL + wallT;
      const shelfX1 = Math.round(poolL + (poolR - poolL) * 0.62);
      for (let x = shelfX0; x < shelfX1; x++) {
        for (let y = Math.max(0, shelfY); y < wallTop; y++) setCell(x, y, WOOD);
      }
      const pileW = Math.max(6, Math.round((shelfX1 - shelfX0) * 0.55));
      const pileH = Math.max(3, Math.round(gh * 0.055));
      for (let x = 0; x < pileW; x++) {
        const k = x / pileW;
        const hgt = Math.round(pileH * Math.pow(Math.sin(Math.PI * k), 1.1));
        for (let y = shelfY - hgt; y < shelfY; y++) if (y >= 0) setCell(shelfX0 + x, y, SAND);
      }
      tick = 0;
      gridDirty = true;
      renderGrid();
    }

    function clearAll() {
      for (let i = 0; i < cells.length; i++) {
        if (cells[i] !== STONE) {
          cells[i] = EMPTY;
          life[i] = 0;
        }
      }
      gridDirty = true;
      audio.play('whoosh', { pitch: 1.15, gain: 0.13 });
      audio.play('splash', { pitch: 1.1, gain: 0.08 });
      api.hint('Box cleared — drag to pour again');
    }

    function selectTool(id: ToolId) {
      if (selected === id) return;
      selected = id;
      audio.play('tick', { pitch: 0.8 + (id === 'sand' ? 0 : id === 'water' ? 0.15 : id === 'fire' ? 0.3 : 0.05), gain: 0.08 });
      api.setScore('Tool', TOOL_LABEL[selected]);
    }

    function hitChip(x: number, y: number): Chip | null {
      for (const c of chips) {
        if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) return c;
      }
      return null;
    }

    /* ----------------------------- simulation ----------------------------- */

    function swapCells(a: number, b: number) {
      const tc = cells[a];
      cells[a] = cells[b];
      cells[b] = tc;
      const tl = life[a];
      life[a] = life[b];
      life[b] = tl;
      moved[a] = 1;
      moved[b] = 1;
    }

    function stepSand(x: number, y: number, i: number) {
      if (y + 1 >= gh) return;
      const b = i + gw;
      const bc = cells[b];
      if (bc === EMPTY || bc === WATER || bc === FIRE || bc === EMBER) {
        swapCells(i, b);
        if (y + 2 < gh) {
          const b2 = b + gw;
          const c2 = cells[b2];
          if (c2 === EMPTY || c2 === WATER || c2 === FIRE || c2 === EMBER) swapCells(b, b2);
        }
        return;
      }
      const dir = Math.random() < 0.5 ? -1 : 1;
      for (let k = 0; k < 2; k++) {
        const dx = k === 0 ? dir : -dir;
        const nx = x + dx;
        if (nx < 0 || nx >= gw) continue;
        const ni = b + dx;
        const nc = cells[ni];
        if (nc === EMPTY || nc === WATER) {
          swapCells(i, ni);
          return;
        }
      }
    }

    function stepWater(x: number, y: number, i: number) {
      const hasBelow = y + 1 < gh;
      const b = hasBelow ? i + gw : -1;
      if (hasBelow) {
        const bc = cells[b];
        if (bc === FIRE || bc === EMBER) {
          cells[b] = EMPTY;
          life[b] = 0;
          swapCells(i, b);
          return;
        }
        if (bc === EMPTY) {
          swapCells(i, b);
          if (y + 2 < gh && cells[b + gw] === EMPTY) swapCells(b, b + gw);
          return;
        }
      }
      const dir = Math.random() < 0.5 ? -1 : 1;
      for (let k = 0; k < 2; k++) {
        const dx = k === 0 ? dir : -dir;
        const nx = x + dx;
        if (nx < 0 || nx >= gw) continue;
        if (!hasBelow) continue;
        const ni = b + dx;
        const nc = cells[ni];
        if (nc === FIRE || nc === EMBER) {
          cells[ni] = EMPTY;
          life[ni] = 0;
          swapCells(i, ni);
          return;
        }
        if (nc === EMPTY) {
          swapCells(i, ni);
          return;
        }
      }
      // spread sideways, up to 2 cells per tick
      for (let k = 0; k < 2; k++) {
        const dx = k === 0 ? dir : -dir;
        let cx = x;
        let ci = i;
        let did = false;
        for (let s = 0; s < 2; s++) {
          const nx = cx + dx;
          if (nx < 0 || nx >= gw) break;
          const ni = ci + dx;
          const nc = cells[ni];
          if (nc === EMPTY || nc === FIRE || nc === EMBER) {
            if (nc !== EMPTY) {
              cells[ni] = EMPTY;
              life[ni] = 0;
            }
            swapCells(ci, ni);
            cx = nx;
            ci = ni;
            did = true;
          } else break;
        }
        if (did) return;
      }
    }

    function stepFire(x: number, y: number, i: number) {
      let l = life[i] || 24;
      l--;
      const up = y > 0 ? i - gw : -1;
      const down = y + 1 < gh ? i + gw : -1;
      const left = x > 0 ? i - 1 : -1;
      const right = x + 1 < gw ? i + 1 : -1;
      // water puts it out instantly
      if ((down >= 0 && cells[down] === WATER) || (up >= 0 && cells[up] === WATER) || (left >= 0 && cells[left] === WATER) || (right >= 0 && cells[right] === WATER)) {
        cells[i] = Math.random() < 0.4 ? EMBER : EMPTY;
        life[i] = 4;
        return;
      }
      // ignite touching wood — fire readily catches wood on contact
      let ate = false;
      const around = [up, down, left, right];
      for (let k = 0; k < 4; k++) {
        const ni = around[k];
        if (ni < 0) continue;
        if (cells[ni] === WOOD && Math.random() < 0.45) {
          cells[ni] = FIRE;
          life[ni] = 50 + ((Math.random() * 30) | 0);
          ate = true;
        }
      }
      // flames lick upward
      if (up >= 0 && cells[up] === EMPTY && Math.random() < 0.62) {
        cells[up] = FIRE;
        life[up] = Math.max(4, l);
        moved[up] = 1;
        if (Math.random() < 0.32) {
          cells[i] = EMBER;
          life[i] = 6 + ((Math.random() * 7) | 0);
        } else {
          cells[i] = EMPTY;
          life[i] = 0;
        }
        return;
      }
      if (y > 0) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        for (let k = 0; k < 2; k++) {
          const dx = k === 0 ? dir : -dir;
          const nx = x + dx;
          if (nx < 0 || nx >= gw) continue;
          const ni = up + dx;
          if (cells[ni] === EMPTY) {
            cells[ni] = FIRE;
            life[ni] = Math.max(4, l);
            moved[ni] = 1;
            if (Math.random() < 0.3) {
              cells[i] = EMBER;
              life[i] = 5 + ((Math.random() * 6) | 0);
            } else {
              cells[i] = EMPTY;
              life[i] = 0;
            }
            return;
          }
        }
      }
      if (ate) l -= 12;
      if (l <= 0) {
        cells[i] = EMBER;
        life[i] = 6 + ((Math.random() * 8) | 0);
      } else {
        life[i] = l;
      }
    }

    function stepEmber(x: number, y: number, i: number) {
      let l = life[i];
      if (l <= 0) {
        cells[i] = EMPTY;
        return;
      }
      l--;
      if (Math.random() < 0.28 && y > 0) {
        const up = i - gw;
        if (cells[up] === EMPTY) {
          cells[up] = EMBER;
          life[up] = l;
          moved[up] = 1;
          cells[i] = EMPTY;
          life[i] = 0;
          return;
        }
      }
      if (l <= 0) {
        cells[i] = EMPTY;
        life[i] = 0;
      } else {
        life[i] = l;
      }
    }

    function simulate() {
      moved.fill(0);
      const dir = tick & 1 ? 1 : -1;
      for (let y = gh - 1; y >= 0; y--) {
        const row = y * gw;
        for (let k = 0; k < gw; k++) {
          const x = dir > 0 ? k : gw - 1 - k;
          const i = row + x;
          if (moved[i]) continue;
          const c = cells[i];
          if (c === SAND) stepSand(x, y, i);
          else if (c === WATER) stepWater(x, y, i);
          else if (c === FIRE) stepFire(x, y, i);
          else if (c === EMBER) stepEmber(x, y, i);
        }
      }
      tick++;
      gridDirty = true;
    }

    function renderGrid() {
      if (!img || !octx) return;
      const d = img.data;
      let p = 0;
      const shimmer = tick >> 3;
      for (let y = 0; y < gh; y++) {
        const row = y * gw;
        for (let x = 0; x < gw; x++) {
          const i = row + x;
          const c = cells[i];
          if (c === EMPTY) {
            d[p++] = 0;
            d[p++] = 0;
            d[p++] = 0;
            d[p++] = 0;
            continue;
          }
          const h = (Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) >>> 0;
          let tone: number[];
          if (c === SAND) tone = SAND_TONES[(h >>> 9) & 3];
          else if (c === WATER) {
            const surface = y > 0 && cells[i - gw] !== WATER;
            let v = ((h >>> 9) + shimmer + (x >> 2)) & 3;
            if (surface) v = 2;
            tone = WATER_TONES[v];
          } else if (c === FIRE) tone = FIRE_TONES[(h >>> 9) & 3];
          else if (c === EMBER) tone = EMBER_TONES[(h >>> 9) & 3];
          else if (c === STONE) {
            const checker = (x + y) & 1;
            tone = checker ? STONE_TONES[0] : STONE_TONES[1];
            if ((h >>> 12) % 29 === 0) tone = STONE_TONES[2];
            if ((h >>> 12) % 31 === 0) tone = STONE_TONES[3];
          } else {
            // wood grain
            const grain = ((x + (y >> 1)) & 3) === 0 ? 1 : 0;
            tone = WOOD_TONES[((h >>> 10) & 1) + grain * 2];
          }
          d[p++] = tone[0];
          d[p++] = tone[1];
          d[p++] = tone[2];
          d[p++] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
      gridDirty = false;
    }

    /* ------------------------------ pouring ------------------------------- */

    function brushRadius(tool: ToolId): number {
      const s = Math.min(gw, gh);
      if (tool === 'water') return clamp(Math.round(s * 0.035), 3, 6);
      if (tool === 'erase') return clamp(Math.round(s * 0.045), 3, 7);
      if (tool === 'fire') return clamp(Math.round(s * 0.028), 2, 5);
      return clamp(Math.round(s * 0.032), 2, 6);
    }

    function applyTool(cx: number, cy: number) {
      if (cx < 0 || cx >= gw || cy < 0 || cy >= gh) return;
      const i = cy * gw + cx;
      const c = cells[i];
      if (selected === 'sand') {
        if (c === EMPTY || c === WATER || c === FIRE || c === EMBER) {
          cells[i] = SAND;
          life[i] = 0;
        }
      } else if (selected === 'water') {
        if (c === EMPTY || c === FIRE || c === EMBER) {
          cells[i] = WATER;
          life[i] = 0;
        }
      } else if (selected === 'fire') {
        if (c === EMPTY) {
          cells[i] = FIRE;
          life[i] = 26 + ((Math.random() * 16) | 0);
        } else if (c === WOOD) {
          cells[i] = FIRE;
          life[i] = 46 + ((Math.random() * 20) | 0);
        }
      } else if (selected === 'erase') {
        if (c !== STONE && c !== EMPTY) {
          cells[i] = EMPTY;
          life[i] = 0;
        }
      }
    }

    function stamp(cx: number, cy: number) {
      const r = brushRadius(selected);
      const rr = r * r + r * 0.6;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > rr) continue;
          if (selected !== 'erase' && Math.random() < 0.12) continue;
          applyTool(cx + dx, cy + dy);
        }
      }
      gridDirty = true;
    }

    function toCell(x: number, y: number) {
      const cx = Math.floor(((x - bx) / Math.max(1, bw)) * gw);
      const cy = Math.floor(((y - by) / Math.max(1, bh)) * gh);
      return { cx, cy };
    }

    function pourSegment(x0: number, y0: number, x1: number, y1: number) {
      const a = toCell(x0, y0);
      const b = toCell(x1, y1);
      const steps = Math.max(1, Math.abs(b.cx - a.cx), Math.abs(b.cy - a.cy));
      for (let s = 0; s <= steps; s++) {
        const k = s / steps;
        stamp(Math.round(lerp(a.cx, b.cx, k)), Math.round(lerp(a.cy, b.cy, k)));
      }
      if (sfxCooldown <= 0) {
        sfxCooldown = 0.1;
        if (selected === 'sand') {
          audio.noise({ freq: 1500 + rand(-250, 250), q: 0.7, dur: 0.06, gain: 0.028 });
        } else if (selected === 'water') {
          audio.noise({ freq: 480 + rand(-80, 80), type: 'lowpass', dur: 0.09, gain: 0.036 });
        } else if (selected === 'fire') {
          audio.noise({ freq: 2600 + rand(-400, 400), q: 2.2, dur: 0.04, gain: 0.026 });
          if (Math.random() < 0.5) audio.play('tick', { pitch: 0.7 + rand(0, 0.6), gain: 0.03 });
        } else {
          audio.play('tick', { pitch: 0.6 + rand(0, 0.2), gain: 0.04 });
        }
      }
    }

    pointer.onDown = (p) => {
      if (layoutW <= 0) return;
      const chip = hitChip(p.x, p.y);
      if (chip) {
        pouring = false;
        if (chip.id === 'clear') {
          audio.play('click', { pitch: 0.9, gain: 0.1 });
          clearAll();
        } else {
          selectTool(chip.id);
        }
        return;
      }
      if (p.x >= bx && p.x <= bx + bw && p.y >= by && p.y <= by + bh) {
        pouring = true;
        pourX = p.x;
        pourY = p.y;
        pourSegment(p.x, p.y, p.x, p.y);
      }
    };

    pointer.onMove = (p) => {
      if (!pouring || !p.down || layoutW <= 0) return;
      pourSegment(p.px, p.py, p.x, p.y);
      pourX = p.x;
      pourY = p.y;
    };

    pointer.onUp = () => {
      pouring = false;
    };

    /* ------------------------------- drawing ------------------------------ */

    function drawChips(pal: ReturnType<typeof api.palette>) {
      for (const c of chips) {
        const isSel = c.id === selected;
        const hover = hitChip(pointer.hoverX, pointer.hoverY) === c;
        const fs = c.h * 0.46;
        ctx.save();
        roundRectPath(ctx, c.x, c.y, c.w, c.h, c.h / 2);
        if (isSel) {
          ctx.fillStyle = TOOL_COLOR[c.id];
        } else {
          ctx.fillStyle = pal.dark ? (hover ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.09)') : hover ? 'rgba(255,255,255,0.98)' : 'rgba(255,255,255,0.72)';
        }
        ctx.fill();
        if (!isSel) {
          ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.18)' : 'rgba(60,50,40,0.18)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        // colour dot
        ctx.beginPath();
        ctx.arc(c.x + fs * 0.95, c.y + c.h / 2, fs * 0.32, 0, TAU);
        ctx.fillStyle = isSel ? 'rgba(0,0,0,0.35)' : TOOL_COLOR[c.id];
        ctx.fill();
        ctx.fillStyle = isSel ? TOOL_TEXT_ON[c.id as ToolId] : pal.text;
        ctx.font = `700 ${fs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.label, c.x + fs * 1.55, c.y + c.h / 2 + 1);
        ctx.restore();
      }
    }

    function draw(t: number) {
      const w = layoutW;
      const h = layoutH;
      if (w <= 0 || h <= 0) return;
      const pal = api.palette();
      const dark = pal.dark;
      const rad = clamp(base * 0.035, 8, 18);

      // page backdrop
      const page = ctx.createLinearGradient(0, 0, 0, h);
      if (dark) {
        page.addColorStop(0, '#120f0c');
        page.addColorStop(1, '#1c1611');
      } else {
        page.addColorStop(0, '#f8f1e4');
        page.addColorStop(1, '#efe3cd');
      }
      ctx.fillStyle = page;
      ctx.fillRect(0, 0, w, h);

      // box backdrop
      ctx.save();
      roundRectPath(ctx, bx, by, bw, bh, rad);
      const boxBg = ctx.createLinearGradient(0, by, 0, by + bh);
      if (dark) {
        boxBg.addColorStop(0, '#0b0907');
        boxBg.addColorStop(1, '#1a1410');
      } else {
        boxBg.addColorStop(0, '#efe5d2');
        boxBg.addColorStop(1, '#e0d2b8');
      }
      ctx.fillStyle = boxBg;
      ctx.fill();
      ctx.clip();

      // soft light inside the box
      const lx = bx + bw * 0.3;
      const ly = by + bh * 0.12;
      const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, Math.max(bw, bh) * 0.8);
      glow.addColorStop(0, dark ? 'rgba(255,214,150,0.09)' : 'rgba(255,255,255,0.75)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(bx, by, bw, bh);

      // drifting dust motes
      speckSeed = seeded(5150);
      const moteN = 16;
      ctx.fillStyle = dark ? 'rgba(255,228,180,0.22)' : 'rgba(120,95,60,0.14)';
      for (let i = 0; i < moteN; i++) {
        const u = speckSeed();
        const v = speckSeed();
        const sp = 0.008 + speckSeed() * 0.016;
        const px = bx + (((u + t * sp * (i % 2 === 0 ? 1 : -1)) % 1) + 1) % 1 * bw;
        const py = by + v * bh + Math.sin(t * 0.7 + i * 1.7) * 5;
        ctx.beginPath();
        ctx.arc(px, py, 1.2 + (i % 3) * 0.4, 0, TAU);
        ctx.fill();
      }

      // pixel world
      if (off && gridDirty) renderGrid();
      if (off) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(off, 0, 0, gw, gh, bx, by, bw, bh);
        ctx.imageSmoothingEnabled = true;
      }

      // glass sheen
      const sheen = ctx.createLinearGradient(bx, by, bx + bw * 0.5, by + bh * 0.55);
      sheen.addColorStop(0, dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.3)');
      sheen.addColorStop(0.35, 'rgba(255,255,255,0)');
      sheen.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(bx, by, bw, bh);

      // inner edge shadow
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.55)' : 'rgba(90,70,40,0.25)';
      ctx.lineWidth = 6;
      roundRectPath(ctx, bx - 2, by - 2, bw + 4, bh + 4, rad + 2);
      ctx.stroke();
      ctx.restore();

      // frame
      roundRectPath(ctx, bx, by, bw, bh, rad);
      ctx.strokeStyle = dark ? 'rgba(255,225,170,0.2)' : 'rgba(90,65,35,0.3)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // brush preview
      if (pointer.hoverX >= bx && pointer.hoverX <= bx + bw && pointer.hoverY >= by && pointer.hoverY <= by + bh) {
        const r = brushRadius(selected);
        const px = clamp((r * bw) / gw, 8, 44);
        ctx.save();
        ctx.globalAlpha = pouring ? 0.85 : 0.5;
        ctx.strokeStyle = TOOL_COLOR[selected];
        ctx.lineWidth = 1.6;
        ctx.setLineDash(pouring ? [] : [4, 4]);
        ctx.beginPath();
        ctx.arc(pointer.hoverX, pointer.hoverY, px, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      drawChips(pal);
    }

    api.onFrame((dt, t) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      sfxCooldown = Math.max(0, sfxCooldown - dt);
      frameNo++;
      if (pouring && pointer.isDown) {
        // keep the stream flowing while the pointer is held still
        const c = toCell(pourX, pourY);
        if (c.cx >= 0 && c.cx < gw && c.cy >= 0 && c.cy < gh) {
          if (sfxCooldown <= 0) pourSegment(pourX, pourY, pourX, pourY);
          else if (Math.random() < 0.6) stamp(c.cx + ((Math.random() * 3) | 0) - 1, c.cy + ((Math.random() * 3) | 0) - 1);
        }
      }
      if (frameNo % 2 === 0) {
        simulate();
      }
      draw(t);
    });

    api.setScore('Tool', TOOL_LABEL[selected]);
    api.hint('Drag to pour sand — switch tools with the chips at the top');
    api.setProgress(null);

    return {
      destroy() {
        pointer.onDown = undefined;
        pointer.onMove = undefined;
        pointer.onUp = undefined;
        off = null;
        octx = null;
        img = null;
      },
    };
  },
};

export default game;

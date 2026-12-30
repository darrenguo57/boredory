import type { GameApi, GameModule } from './types';
import type { Palette } from '../lib/palette';
import { clamp, lerp, rand, randInt, TAU, easeOutCubic, roundRectPath, hexToRgba } from '../lib/math';
import { Particles } from '../lib/particles';

const COLS = 4;
const ROWS = 4;
// C major pentatonic across two octaves, low (bottom-left) to high (top-right)
const NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0, 2093.0];
const HUES = [262, 280, 300, 320, 240, 262, 285, 305, 215, 235, 258, 280, 195, 215, 240, 262];

interface Tile {
  idx: number;
  row: number;
  col: number;
  cx: number;
  cy: number;
  size: number;
  hue: number;
  lit: boolean;
  level: number;
  rippleT: number;
  auto: boolean;
  litAt: number;
  note: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const parts = new Particles(180);
    const accent = api.accent || '#bf5af2';

    let layoutW = 0;
    let layoutH = 0;
    let cell = 0;
    let gap = 0;
    let tileR = 10;
    let tiles: Tile[] = [];
    let chipAuto: Rect = { x: 0, y: 0, w: 0, h: 0 };
    let chipClear: Rect = { x: 0, y: 0, w: 0, h: 0 };
    let time = 0;
    let autoOn = false;
    let autoT = 0;
    let best = storage.get<number>('zen-tiles:best', 0);
    let litCount = 0;

    for (let i = 0; i < ROWS * COLS; i++) {
      const row = Math.floor(i / COLS);
      const col = i % COLS;
      tiles.push({
        idx: i,
        row,
        col,
        cx: 0,
        cy: 0,
        size: 0,
        hue: HUES[i],
        lit: false,
        level: 0,
        rippleT: 9,
        auto: false,
        litAt: -99,
        note: (ROWS - 1 - row) * COLS + col,
      });
    }

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      const s = Math.min(w, h);
      const portrait = h > w;
      const gridSize = Math.min(w * 0.86, h * 0.74);
      gap = clamp(gridSize * 0.032, 6, 15);
      cell = (gridSize - gap * (COLS - 1)) / COLS;
      tileR = cell * 0.2;
      const gridX = (w - gridSize) / 2;
      const gcy = h * (portrait ? 0.44 : 0.47);
      const gridY = gcy - gridSize / 2;
      const pad = clamp(s * 0.045, 14, 26);
      const cw = clamp(s * 0.215, 78, 118);
      const ch = clamp(s * 0.078, 30, 40);
      chipAuto = { x: pad, y: h - pad - ch, w: cw, h: ch };
      chipClear = { x: w - pad - cw, y: h - pad - ch, w: cw, h: ch };
      for (const tl of tiles) {
        tl.cx = gridX + cell / 2 + tl.col * (cell + gap);
        tl.cy = gridY + cell / 2 + tl.row * (cell + gap);
        tl.size = cell;
      }
    }

    function refreshScore() {
      litCount = 0;
      for (const tl of tiles) if (tl.lit) litCount++;
      if (litCount > best) {
        best = litCount;
        storage.set('zen-tiles:best', best);
      }
      api.setScore('Lit', `${litCount} / 16`, best ? `${best} best` : undefined);
      api.setProgress(litCount / 16);
    }

    function playNote(idx: number, gainMul = 1) {
      const f = NOTES[clamp(idx, 0, NOTES.length - 1)];
      const g = clamp(0.2 * Math.pow(440 / f, 0.32), 0.07, 0.2) * gainMul;
      audio.tone(f, 1.15, { type: 'sine', gain: g, attack: 0.004 });
      audio.tone(f * 2, 0.45, { type: 'sine', gain: g * 0.32, attack: 0.003 });
      audio.tone(f * 3, 0.16, { type: 'triangle', gain: g * 0.12, attack: 0.002 });
      audio.play('tick', { pitch: 0.9 + (idx / 16) * 0.6, gain: 0.05 * gainMul });
    }

    function spawnBurst(tl: Tile) {
      const cols = [`hsl(${tl.hue}, 95%, 74%)`, `hsl(${tl.hue + 18}, 95%, 62%)`, '#ffffff'];
      parts.burst(tl.cx, tl.cy, {
        count: api.reducedMotion ? 4 : 9,
        colors: cols,
        speed: cell * 1.5,
        life: 0.65,
        size: Math.max(2.2, cell * 0.055),
        gravity: -cell * 0.6,
        drag: 0.93,
      });
    }

    function setLit(tl: Tile, lit: boolean, auto: boolean, gainMul: number, t: number) {
      if (tl.lit === lit) return;
      tl.lit = lit;
      tl.auto = lit && auto;
      tl.rippleT = 0;
      if (lit) {
        tl.litAt = t;
        playNote(tl.note, gainMul);
        spawnBurst(tl);
      } else {
        audio.play('tick', { pitch: 0.7 + (tl.note / 16) * 0.5, gain: 0.08 * gainMul });
        audio.tone(NOTES[tl.note] * 0.5, 0.35, { type: 'sine', gain: 0.05 * gainMul });
      }
      refreshScore();
    }

    function inRect(x: number, y: number, r: Rect, pad = 0) {
      return x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;
    }

    function hitTile(x: number, y: number): Tile | null {
      // snap to the nearest tile centre across the gaps so taps never miss
      const reach = (cell + gap) * 0.56;
      let found: Tile | null = null;
      let bestD = Infinity;
      for (const tl of tiles) {
        const dx = Math.abs(x - tl.cx);
        const dy = Math.abs(y - tl.cy);
        if (dx <= reach && dy <= reach) {
          const d = dx + dy;
          if (d < bestD) {
            bestD = d;
            found = tl;
          }
        }
      }
      return found;
    }

    pointer.onDown = (p) => {
      if (inRect(p.x, p.y, chipAuto, 4)) {
        autoOn = !autoOn;
        autoT = 0.25;
        audio.play('click', { pitch: autoOn ? 1.2 : 0.9 });
        if (autoOn) {
          const unlit = tiles.filter((tl) => !tl.lit);
          if (unlit.length) setLit(unlit[randInt(0, unlit.length - 1)], true, true, 0.6, time);
        }
        return;
      }
      if (inRect(p.x, p.y, chipClear, 4)) {
        let any = false;
        for (const tl of tiles) {
          if (tl.lit) {
            tl.lit = false;
            tl.auto = false;
            tl.rippleT = 0;
            any = true;
          }
        }
        if (any) {
          audio.play('click', { pitch: 0.78 });
          audio.tone(261.63, 0.6, { type: 'sine', gain: 0.08, attack: 0.01, slideTo: 196 });
        }
        refreshScore();
        return;
      }
      const tl = hitTile(p.x, p.y);
      if (!tl) return;
      setLit(tl, !tl.lit, false, 1, time);
    };

    function drawChip(rect: Rect, label: string, active: boolean, pal: Palette, t: number) {
      ctx.save();
      if (active) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3);
        roundRectPath(ctx, rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6, (rect.h + 6) / 2);
        ctx.fillStyle = hexToRgba(accent, 0.26 + 0.14 * pulse);
        ctx.fill();
      }
      roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
      ctx.fillStyle = active ? accent : pal.dark ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.8)';
      ctx.fill();
      ctx.strokeStyle = active ? 'rgba(255,255,255,0.55)' : pal.line;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const fs = clamp(Math.min(layoutW, layoutH) * 0.042, 12.5, 16);
      ctx.font = `600 ${fs}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? '#ffffff' : pal.text;
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
      ctx.restore();
    }

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();

      // ---- auto light show ----
      if (autoOn) {
        autoT -= dt;
        if (autoT <= 0) {
          autoT = rand(0.42, 0.78);
          const autoLit = tiles.filter((tl) => tl.lit && tl.auto).sort((a, b) => a.litAt - b.litAt);
          if (autoLit.length >= 6) setLit(autoLit[0], false, false, 0.6, t);
          const unlit = tiles.filter((tl) => !tl.lit);
          if (unlit.length) {
            setLit(unlit[randInt(0, unlit.length - 1)], true, true, 0.55, t);
          } else {
            const oldest = tiles.slice().sort((a, b) => a.litAt - b.litAt)[0];
            if (oldest) setLit(oldest, false, false, 0.6, t);
          }
        }
      }

      // ---- background ----
      const bg = ctx.createLinearGradient(0, 0, w * 0.35, h);
      if (pal.dark) {
        bg.addColorStop(0, '#0b0a1e');
        bg.addColorStop(0.55, '#141033');
        bg.addColorStop(1, '#0a0918');
      } else {
        bg.addColorStop(0, '#f6f2fd');
        bg.addColorStop(0.55, '#ece6fb');
        bg.addColorStop(1, '#e3e9fb');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // soft drifting aura
      ctx.save();
      const auraCols = [accent, '#5ac8fa', '#ff6bd6'];
      for (let i = 0; i < 3; i++) {
        const ox = w * (0.2 + 0.3 * i) + Math.sin(t * 0.12 + i * 2.3) * w * 0.07;
        const oy = h * (0.25 + 0.25 * i) + Math.cos(t * 0.1 + i * 1.4) * h * 0.08;
        const orad = Math.max(w, h) * (0.3 + i * 0.05);
        const og = ctx.createRadialGradient(ox, oy, 0, ox, oy, orad);
        og.addColorStop(0, hexToRgba(auraCols[i], pal.dark ? 0.1 : 0.13));
        og.addColorStop(1, hexToRgba(auraCols[i], 0));
        ctx.fillStyle = og;
        ctx.fillRect(ox - orad, oy - orad, orad * 2, orad * 2);
      }
      ctx.restore();

      // ---- tiles ----
      for (const tl of tiles) {
        const target = tl.lit ? 1 : 0;
        tl.level += (target - tl.level) * Math.min(1, dt * (tl.lit ? 12 : 8));
        if (Math.abs(target - tl.level) < 0.002) tl.level = target;
        tl.rippleT += dt;
        const lv = tl.level;
        const breath = 0.5 + 0.5 * Math.sin(t * 1.25 + tl.idx * 0.55);
        const pulseOn = 0.5 + 0.5 * Math.sin(t * 2.2 + tl.idx * 0.8);
        const sc = 1 + (1 - lv) * 0.012 * breath + lv * (0.04 + 0.015 * pulseOn);
        const sz = tl.size * sc;
        const x = tl.cx - sz / 2;
        const y = tl.cy - sz / 2;
        const hue = tl.hue;
        const rr = tileR * sc;

        // soft drop shadow
        ctx.fillStyle = pal.dark ? 'rgba(0,0,0,0.35)' : 'rgba(70,45,120,0.14)';
        roundRectPath(ctx, x + sz * 0.02, y + sz * 0.045, sz, sz, rr);
        ctx.fill();

        // outer glow when lit
        if (lv > 0.01) {
          const gk = lv * (0.82 + 0.18 * pulseOn);
          roundRectPath(ctx, x - sz * 0.17 * gk, y - sz * 0.17 * gk, sz + sz * 0.34 * gk, sz + sz * 0.34 * gk, rr * 1.4);
          ctx.fillStyle = `hsla(${hue}, 95%, 62%, ${0.15 * gk})`;
          ctx.fill();
          roundRectPath(ctx, x - sz * 0.075 * gk, y - sz * 0.075 * gk, sz + sz * 0.15 * gk, sz + sz * 0.15 * gk, rr * 1.18);
          ctx.fillStyle = `hsla(${hue}, 98%, 68%, ${0.3 * gk})`;
          ctx.fill();
        }

        // glass body
        const g = ctx.createLinearGradient(x, y, x + sz * 0.25, y + sz);
        if (pal.dark) {
          g.addColorStop(0, `hsl(${hue}, 38%, ${lerp(21, 66, lv)}%)`);
          g.addColorStop(0.55, `hsl(${hue + 8}, 42%, ${lerp(15, 58, lv)}%)`);
          g.addColorStop(1, `hsl(${hue + 16}, 46%, ${lerp(10, 48, lv)}%)`);
        } else {
          g.addColorStop(0, `hsl(${hue}, 55%, ${lerp(95, 74, lv)}%)`);
          g.addColorStop(0.55, `hsl(${hue + 8}, 55%, ${lerp(89, 64, lv)}%)`);
          g.addColorStop(1, `hsl(${hue + 16}, 62%, ${lerp(82, 54, lv)}%)`);
        }
        ctx.fillStyle = g;
        roundRectPath(ctx, x, y, sz, sz, rr);
        ctx.fill();

        // sheen pass
        const sheen = ctx.createLinearGradient(x, y, x, y + sz);
        if (pal.dark) {
          sheen.addColorStop(0, `rgba(255,255,255,${lerp(0.1, 0.36, lv)})`);
          sheen.addColorStop(0.42, 'rgba(255,255,255,0.02)');
          sheen.addColorStop(1, `hsla(${hue}, 95%, 70%, ${lerp(0.06, 0.22, lv)})`);
        } else {
          sheen.addColorStop(0, `rgba(255,255,255,${lerp(0.78, 0.5, lv)})`);
          sheen.addColorStop(0.42, 'rgba(255,255,255,0.06)');
          sheen.addColorStop(1, `hsla(${hue}, 90%, 52%, ${lerp(0.1, 0.28, lv)})`);
        }
        ctx.fillStyle = sheen;
        roundRectPath(ctx, x, y, sz, sz, rr);
        ctx.fill();

        // crisp rim
        ctx.strokeStyle =
          lv > 0.5
            ? `hsla(${hue}, 100%, 86%, ${0.5 + 0.32 * lv})`
            : pal.dark
              ? 'rgba(255,255,255,0.12)'
              : 'rgba(255,255,255,0.9)';
        ctx.lineWidth = clamp(sz * 0.022, 1.2, 2.2);
        roundRectPath(ctx, x + 0.8, y + 0.8, sz - 1.6, sz - 1.6, Math.max(2, rr - 0.8));
        ctx.stroke();

        // glass highlight
        ctx.fillStyle = `rgba(255,255,255,${pal.dark ? lerp(0.14, 0.42, lv) : lerp(0.55, 0.62, lv)})`;
        ctx.beginPath();
        ctx.ellipse(x + sz * 0.3, y + sz * 0.24, sz * 0.2, sz * 0.08, -0.55, 0, TAU);
        ctx.fill();

        // toggle ripple
        if (tl.rippleT < 0.6) {
          const k = tl.rippleT / 0.6;
          const rr2 = sz * 0.5 + easeOutCubic(k) * sz * 0.62;
          ctx.strokeStyle = `hsla(${hue}, 100%, 80%, ${(1 - k) * 0.8})`;
          ctx.lineWidth = (1 - k) * 3.2 + 0.8;
          roundRectPath(ctx, tl.cx - rr2, tl.cy - rr2, rr2 * 2, rr2 * 2, rr2 * 0.32);
          ctx.stroke();
        }
      }

      // particles
      parts.update(dt);
      ctx.save();
      parts.draw(ctx);
      ctx.restore();

      // chips
      drawChip(chipAuto, 'Auto', autoOn, pal, t);
      drawChip(chipClear, 'Clear', false, pal, t);
    });

    refreshScore();
    api.hint('Tap tiles to light them and play notes — or press Auto');
    return {
      destroy() {
        tiles = [];
        parts.clear();
      },
    };
  },
};

export default game;

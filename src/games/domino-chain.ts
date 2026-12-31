import type { GameApi, GameModule } from './types';
import { clamp, rand, TAU, roundRectPath, hexToRgba, seeded } from '../lib/math';
import { Particles } from '../lib/particles';

const ACCENT = '#ffd60a';
const TRIGGER = 0.19;
const SLOTS = 26;
const MIN_TO_PUSH = 5;

const PIPS: [number, number][][] = [
  [],
  [[0, 0]],
  [[-1, -1], [1, 1]],
  [[-1, -1], [0, 0], [1, 1]],
  [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
];

type ShapeName = 'line' | 'wave' | 'circle' | 'heart' | 'triangle';
const SHAPES: ShapeName[] = ['line', 'wave', 'circle', 'heart', 'triangle'];
const SHAPE_LABEL: Record<ShapeName, string> = {
  line: 'Line',
  wave: 'Wave',
  circle: 'Circle',
  heart: 'Heart',
  triangle: 'Triangle',
};

type Mode = 'build' | 'running' | 'done' | 'resetting';

interface Slot {
  u: number;
  v: number;
  /** screen space position (set in layout) */
  x: number;
  y: number;
  /** tangent direction in screen space (unit) */
  tx: number;
  ty: number;
}

interface Domino {
  slot: number;
  angle: number;
  vel: number;
  /** 0 upright, 1 falling, 2 down */
  state: 0 | 1 | 2;
  a: number;
  b: number;
  placed: boolean;
}

/** Generates normalised (u,v) points in [0,1] for a given shape. */
function shapePoints(shape: ShapeName, n: number): { u: number; v: number }[] {
  const pts: { u: number; v: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    switch (shape) {
      case 'line':
        pts.push({ u: 0.06 + t * 0.88, v: 0.5 });
        break;
      case 'wave':
        pts.push({ u: 0.06 + t * 0.88, v: 0.5 + Math.sin(t * Math.PI * 3) * 0.3 });
        break;
      case 'circle': {
        const a = t * Math.PI * 1.94 + Math.PI * 0.52;
        pts.push({ u: 0.5 + Math.cos(a) * 0.38, v: 0.5 + Math.sin(a) * 0.4 });
        break;
      }
      case 'heart': {
        const a = t * Math.PI * 1.96 + 0.05;
        const hx = 16 * Math.pow(Math.sin(a), 3);
        const hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
        pts.push({ u: 0.5 + (hx / 34) * 0.9, v: 0.5 - hy / 34 });
        break;
      }
      case 'triangle': {
        // perimeter walk: bottom-left → bottom-right → apex → back
        const side = t * 3;
        if (side < 1) pts.push({ u: 0.12 + side * 0.76, v: 0.86 });
        else if (side < 2) {
          const k = side - 1;
          pts.push({ u: 0.88 - k * 0.38, v: 0.86 - k * 0.62 });
        } else {
          const k = side - 2;
          pts.push({ u: 0.5 - k * 0.38, v: 0.24 + k * 0.62 });
        }
        break;
      }
    }
  }
  return pts;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const particles = new Particles(240);
    const pipRnd = seeded(20261226);

    let layoutW = 0;
    let layoutH = 0;
    let base = 0;

    // play field in screen space
    let fieldX0 = 0;
    let fieldX1 = 0;
    let fieldY0 = 0;
    let fieldY1 = 0;
    let domH = 60;
    let domW = 20;

    let shape: ShapeName = 'line';
    let slots: Slot[] = [];
    let dominoes: Domino[] = [];
    let mode: Mode = 'build';
    let placedCount = 0;
    let fallen = 0;
    let resetTimer = 0;
    let pendingPush = false;
    let shake = 0;
    let time = 0;
    let best = storage.get<number>('domino-chain:best', 0);
    let hoverSlot = -1;

    // chips
    let shapeChip = { x: 0, y: 0, w: 0, h: 0 };
    let resetChip = { x: 0, y: 0, w: 0, h: 0 };
    let pushChip = { x: 0, y: 0, w: 0, h: 0 };
    let chipFs = 13;
    let chipDown = false;

    function computeSlots() {
      const pts = shapePoints(shape, SLOTS);
      slots = pts.map((p) => ({
        u: p.u,
        v: p.v,
        x: fieldX0 + p.u * (fieldX1 - fieldX0),
        y: fieldY0 + p.v * (fieldY1 - fieldY0),
        tx: 1,
        ty: 0,
      }));
      // tangent from neighbours
      for (let i = 0; i < slots.length; i++) {
        const a = slots[Math.max(0, i - 1)];
        const b = slots[Math.min(slots.length - 1, i + 1)];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        slots[i].tx = dx / d;
        slots[i].ty = dy / d;
      }
      // domino geometry from average slot spacing
      let sum = 0;
      for (let i = 1; i < slots.length; i++) sum += Math.hypot(slots[i].x - slots[i - 1].x, slots[i].y - slots[i - 1].y);
      const avg = sum / Math.max(1, slots.length - 1);
      domH = clamp(avg * 1.75, 30, base * 0.3);
      domW = clamp(domH * 0.3, 8, 34); // slim profile
    }

    function resetAll(newShape: boolean) {
      if (newShape) shape = SHAPES[(SHAPES.indexOf(shape) + 1) % SHAPES.length];
      mode = 'build';
      fallen = 0;
      placedCount = 0;
      pendingPush = false;
      resetTimer = 0;
      dominoes = Array.from({ length: SLOTS }, (_, i) => ({
        slot: i,
        angle: 0,
        vel: 0,
        state: 0 as const,
        a: Math.floor(pipRnd() * 7),
        b: Math.floor(pipRnd() * 7),
        placed: false,
      }));
      computeSlots();
      updateScore();
      audio.play('drop', { pitch: 0.9, gain: 0.09 });
    }

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      base = Math.min(w, h);
      fieldX0 = w * 0.1;
      fieldX1 = w * 0.9;
      fieldY0 = h * 0.36;
      fieldY1 = h * 0.84;
      chipFs = clamp(base * 0.036, 10, 14);
      const cw = chipFs * 5.2;
      const ch = chipFs * 2.1;
      const pad = clamp(base * 0.035, 8, 18);
      shapeChip = { x: w - pad - cw, y: pad, w: cw, h: ch };
      resetChip = { x: pad, y: pad, w: cw * 0.78, h: ch };
      pushChip = { x: w / 2 - cw * 0.52, y: h - pad - ch * 1.25, w: cw * 1.04, h: ch * 1.25 };
      computeSlots();
      updateScore();
    }

    function updateScore() {
      api.setScore('Toppled', `${fallen} / ${placedCount}`, best ? best : undefined);
      api.setProgress(mode === 'running' ? fallen / Math.max(1, placedCount || 1) : null);
    }

    function place(i: number) {
      if (mode !== 'build') return;
      const d = dominoes[i];
      if (!d || d.placed) return;
      d.placed = true;
      placedCount++;
      audio.play('pop', { pitch: 0.9 + (i / SLOTS) * 0.6, gain: 0.18 });
      audio.play('tick', { pitch: 1.2 + rand(-0.1, 0.1), gain: 0.07 });
      dust(slots[i].x, slots[i].y, 3);
      updateScore();
    }

    function push() {
      if (mode !== 'build' || placedCount < MIN_TO_PUSH) return;
      // find the first placed domino to start the chain
      let start = -1;
      for (let i = 0; i < dominoes.length; i++) {
        if (dominoes[i].placed) {
          start = i;
          break;
        }
      }
      if (start < 0) return;
      mode = 'running';
      fallen = 0;
      resetTimer = 0;
      const d = dominoes[start];
      d.state = 1;
      d.vel = 3.4;
      audio.play('click', { pitch: 1.2, gain: 0.1 });
      audio.play('whoosh', { pitch: 1.5, gain: 0.05 });
      updateScore();
    }

    function dust(x: number, y: number, count: number) {
      const n = api.reducedMotion ? Math.ceil(count / 2) : count;
      for (let i = 0; i < n; i++) {
        particles.spawn({
          x: x + rand(-domW * 0.5, domW * 0.5),
          y: y - rand(0, 3),
          vx: rand(-base * 0.07, base * 0.09),
          vy: rand(-base * 0.1, -base * 0.02),
          max: rand(0.28, 0.5),
          size: rand(1.4, 3),
          color: i % 2 === 0 ? '#e8cf9a' : '#fff3d6',
          gravity: base * 0.3,
          drag: 0.92,
          shape: 'circle',
        });
      }
    }

    function clack(i: number) {
      const p = 0.6 + (i / SLOTS) * 0.8 + rand(-0.03, 0.03);
      audio.play('tick', { pitch: 0.95 + p * 0.85, gain: 0.11 });
      audio.play('thud', { pitch: 1.35 + p * 0.7, gain: 0.055 });
      audio.tone(150 + p * 260, 0.05, { type: 'triangle', gain: 0.045, slideTo: 105 + p * 170 });
      const s = slots[i];
      if (s) dust(s.x, s.y, api.reducedMotion ? 1 : 3);
      shake = Math.min(3.2, shake + 0.55 + p * 0.35);
    }

    function lastClack(i: number) {
      audio.play('thud', { pitch: 1.05, gain: 0.2 });
      audio.play('tick', { pitch: 0.75, gain: 0.11 });
      const s = slots[i];
      if (s) dust(s.x, s.y, api.reducedMotion ? 3 : 8);
      shake = Math.min(6, shake + 2.2);
      api.feel.hitStop(0.06);
      api.feel.haptic(16);
    }

    function hitRect(x: number, y: number, r: { x: number; y: number; w: number; h: number }) {
      return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    }

    function nearestSlot(x: number, y: number) {
      let best = -1;
      let bestD = Infinity;
      for (let i = 0; i < slots.length; i++) {
        if (dominoes[i]?.placed) continue;
        const d = Math.hypot(slots[i].x - x, slots[i].y - y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      return bestD <= domH * 0.48 ? best : -1;
    }

    let strokeLast = -1;

    pointer.onDown = (p) => {
      if (layoutW <= 0) return;
      if (hitRect(p.x, p.y, shapeChip)) {
        chipDown = true;
        resetAll(true);
        return;
      }
      if (hitRect(p.x, p.y, resetChip)) {
        chipDown = true;
        resetAll(false);
        return;
      }
      if (hitRect(p.x, p.y, pushChip)) {
        chipDown = true;
        push();
        return;
      }
      chipDown = false;
      strokeLast = -1;
      if (mode === 'build') {
        const i = nearestSlot(p.x, p.y);
        if (i >= 0) {
          place(i);
          strokeLast = i;
        }
      } else if (mode === 'done') {
        resetAll(false);
      }
    };

    pointer.onMove = (p) => {
      if (!p.down || chipDown || layoutW <= 0) return;
      hoverSlot = nearestSlot(p.x, p.y);
      if (mode === 'build' && hoverSlot >= 0 && hoverSlot !== strokeLast) {
        place(hoverSlot);
        strokeLast = hoverSlot;
      }
    };

    pointer.onUp = () => {
      chipDown = false;
      strokeLast = -1;
    };

    pointer.onHover = (x, y) => {
      hoverSlot = mode === 'build' ? nearestSlot(x, y) : -1;
      void y;
    };

    function update(dt: number) {
      shake = Math.max(0, shake - dt * 24);

      if (mode === 'resetting') {
        let maxA = 0;
        for (const d of dominoes) {
          d.vel = 0;
          d.angle *= Math.exp(-dt * 10);
          if (d.angle < 0.008) d.angle = 0;
          if (d.angle > maxA) maxA = d.angle;
        }
        if (maxA === 0) {
          mode = 'build';
          if (pendingPush) {
            pendingPush = false;
            push();
          }
        }
        return;
      }

      if (mode === 'running') {
        let allRest = true;
        for (let i = 0; i < dominoes.length; i++) {
          const d = dominoes[i];
          if (!d.placed) continue;
          const lastPlaced = !dominoes.slice(i + 1).some((x) => x.placed);
          if (d.state !== 1) {
            if (d.state === 0 && lastPlaced) allRest = false;
            continue;
          }
          allRest = false;
          const maxA = lastPlaced ? Math.PI * 0.5 : 0.62;
          d.vel = Math.min(11, d.vel + 34 * Math.sin(d.angle + 0.1) * dt);
          d.angle += d.vel * dt;
          // knock the next placed neighbour once we've tipped past the trigger
          if (!lastPlaced && d.angle >= TRIGGER) {
            for (let j = i + 1; j < dominoes.length; j++) {
              if (!dominoes[j].placed) break; // a gap stops the chain
              if (dominoes[j].state === 0) {
                dominoes[j].state = 1;
                dominoes[j].vel = 2.8;
                clack(j);
              }
              break;
            }
          }
          if (d.angle >= maxA) {
            d.angle = maxA;
            d.vel = 0;
            d.state = 2;
            fallen++;
            if (lastPlaced) lastClack(i);
            updateScore();
          }
        }
        if (allRest && fallen >= placedCount) {
          mode = 'done';
          resetTimer = 0;
          audio.play('chime', { pitch: 0.9, gain: 0.08 });
          api.setProgress(null);
          if (fallen > best) {
            best = fallen;
            storage.set('domino-chain:best', best);
            updateScore();
          }
        }
      } else if (mode === 'done') {
        resetTimer += dt;
        if (resetTimer > 2.2) resetAll(false);
      }
    }

    function drawPips(n: number, ox: number, oy: number, scale: number) {
      const dx = domW * 0.2;
      const dy = domH * 0.085;
      const r = Math.max(1, domW * 0.1) * scale;
      ctx.fillStyle = '#2a2016';
      for (const [px, py] of PIPS[n]) {
        ctx.beginPath();
        ctx.arc(ox + px * dx, oy + py * dy, r, 0, TAU);
        ctx.fill();
      }
    }

    function drawDomino(d: Domino, dark: boolean) {
      const s = slots[d.slot];
      if (!s) return;
      const depth = s.v; // 0 far .. 1 near
      const scale = 0.78 + depth * 0.32;
      const h = domH * scale;
      const w = domW * scale;
      // lean direction follows the path tangent (screen x sign)
      const dir = s.tx >= 0 ? 1 : -1;

      // shadow on the floor
      ctx.fillStyle = dark ? 'rgba(0,0,0,0.36)' : 'rgba(95,55,20,0.2)';
      ctx.beginPath();
      const reach = Math.sin(d.angle) * h;
      ctx.ellipse(s.x + dir * reach * 0.55, s.y + w * 0.28, w * 0.7 + reach * 0.5, w * 0.34, 0, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(dir * d.angle);
      ctx.scale(scale, scale);

      const rr = Math.min(domW * 0.26, 5);
      roundRectPath(ctx, -domW / 2, -domH, domW, domH, rr);
      const bg = ctx.createLinearGradient(-domW / 2, 0, domW / 2, 0);
      bg.addColorStop(0, '#fffef8');
      bg.addColorStop(0.5, '#fbf1da');
      bg.addColorStop(1, '#e6cfa0');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(95,62,20,0.45)';
      ctx.lineWidth = Math.max(0.9, domW * 0.075);
      ctx.stroke();
      // centre divider
      ctx.fillStyle = 'rgba(70,45,15,0.5)';
      ctx.fillRect(-domW * 0.34, -domH * 0.5 - domW * 0.05, domW * 0.68, Math.max(1, domW * 0.1));
      // pips (top and bottom halves)
      drawPips(d.a, 0, -domH * 0.75, 1);
      drawPips(d.b, 0, -domH * 0.25, 1);
      // edge highlight
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(-domW * 0.4, -domH + domW * 0.3, Math.max(0.8, domW * 0.1), domH - domW * 0.6);
      // accent tick
      ctx.fillStyle = hexToRgba(ACCENT, 0.9);
      roundRectPath(ctx, -domW * 0.3, -domH + domW * 0.16, domW * 0.6, Math.max(1.6, domW * 0.14), 1);
      ctx.fill();
      ctx.restore();
    }

    function drawChip(r: { x: number; y: number; w: number; h: number }, label: string, pal: ReturnType<typeof api.palette>, hover: boolean, primary = false) {
      ctx.save();
      roundRectPath(ctx, r.x, r.y, r.w, r.h, r.h / 2);
      if (primary) {
        ctx.fillStyle = hexToRgba(ACCENT, hover ? 0.98 : 0.9);
      } else {
        ctx.fillStyle = pal.dark
          ? hover
            ? 'rgba(255,255,255,0.2)'
            : 'rgba(255,255,255,0.1)'
          : hover
            ? 'rgba(255,255,255,0.98)'
            : 'rgba(255,255,255,0.76)';
      }
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.2)' : 'rgba(80,55,20,0.2)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = primary ? '#3a2a00' : pal.text;
      ctx.font = `700 ${chipFs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, r.x + r.w / 2, r.y + r.h / 2 + 1);
      ctx.restore();
    }

    function draw(t: number) {
      const w = layoutW;
      const h = layoutH;
      if (w <= 0 || h <= 0) return;
      const pal = api.palette();
      const dark = pal.dark;

      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (dark) {
        bg.addColorStop(0, '#1c140d');
        bg.addColorStop(0.7, '#261a10');
        bg.addColorStop(1, '#2e2014');
      } else {
        bg.addColorStop(0, '#fff7e6');
        bg.addColorStop(0.7, '#ffefd2');
        bg.addColorStop(1, '#ffe6bf');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const glow = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      glow.addColorStop(0, dark ? 'rgba(255,200,90,0.15)' : 'rgba(255,255,255,0.9)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // wooden table with a soft perspective sheen
      const tableY = fieldY0 - base * 0.12;
      const tg = ctx.createLinearGradient(0, tableY, 0, h);
      if (dark) {
        tg.addColorStop(0, '#3b2918');
        tg.addColorStop(0.4, '#2f2013');
        tg.addColorStop(1, '#1c1208');
      } else {
        tg.addColorStop(0, '#e9c190');
        tg.addColorStop(0.45, '#deb278');
        tg.addColorStop(1, '#c9934f');
      }
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(0, tableY);
      ctx.lineTo(w, tableY);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      // plank seams
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.3)' : 'rgba(110,65,25,0.2)';
      ctx.lineWidth = 1;
      for (let r = 1; r < 6; r++) {
        const y = Math.round(tableY + ((h - tableY) * r) / 6) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      const sh = api.reducedMotion ? 0 : shake;
      ctx.save();
      if (sh > 0.05) ctx.translate(rand(-sh, sh) * 0.55, rand(-sh, sh) * 0.55);

      // dashed guide path connecting the slots
      if (mode === 'build') {
        ctx.save();
        ctx.setLineDash([6, 8]);
        ctx.lineDashOffset = -t * 16;
        ctx.strokeStyle = hexToRgba(ACCENT, 0.35);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < slots.length; i++) {
          if (i === 0) ctx.moveTo(slots[i].x, slots[i].y);
          else ctx.lineTo(slots[i].x, slots[i].y);
        }
        ctx.stroke();
        ctx.restore();

        // empty-slot markers
        for (let i = 0; i < slots.length; i++) {
          const d = dominoes[i];
          if (d.placed) continue;
          const s = slots[i];
          const scale = 0.78 + s.v * 0.32;
          const hot = i === hoverSlot;
          ctx.save();
          ctx.fillStyle = hot ? hexToRgba(ACCENT, 0.3) : dark ? 'rgba(255,255,255,0.08)' : 'rgba(120,80,30,0.1)';
          ctx.strokeStyle = hot ? ACCENT : dark ? 'rgba(255,220,150,0.35)' : 'rgba(120,80,30,0.3)';
          ctx.lineWidth = hot ? 2 : 1.2;
          roundRectPath(ctx, s.x - (domW * scale) / 2, s.y - domH * scale, domW * scale, domH * scale, Math.min(domW * scale * 0.26, 5));
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // dominoes: far to near
      const order = [...dominoes].filter((d) => d.placed).sort((a, b) => slots[a.slot].v - slots[b.slot].v);
      for (const d of order) drawDomino(d, dark);
      particles.draw(ctx);
      ctx.globalAlpha = 1;
      ctx.restore();

      // soft vignette
      const vig = ctx.createRadialGradient(w / 2, h / 2, base * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, dark ? 'rgba(0,0,0,0.4)' : 'rgba(120,70,20,0.12)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // HUD chips
      const hx = pointer.hoverX;
      const hy = pointer.hoverY;
      drawChip(shapeChip, SHAPE_LABEL[shape], pal, hitRect(hx, hy, shapeChip));
      drawChip(resetChip, 'Reset', pal, hitRect(hx, hy, resetChip));

      // push button (bottom centre)
      const canPush = mode === 'build' && placedCount >= MIN_TO_PUSH;
      ctx.save();
      ctx.globalAlpha = canPush ? 1 : 0.45;
      drawChip(pushChip, mode === 'build' ? 'PUSH' : 'GOING…', pal, canPush && hitRect(hx, hy, pushChip), true);
      ctx.restore();

      // guidance line
      ctx.fillStyle = dark ? 'rgba(255,235,180,0.72)' : 'rgba(120,80,30,0.75)';
      ctx.font = `600 ${clamp(base * 0.036, 11, 15)}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (mode === 'build') {
        const left = MIN_TO_PUSH - placedCount;
        const msg = left > 0 ? `Tap the dashed slots to place dominoes — ${left} more to go` : 'Tap PUSH to knock them over';
        ctx.fillText(msg, w / 2, pushChip.y - clamp(base * 0.045, 12, 20));
      } else if (mode === 'done') {
        ctx.fillText('Tap to build another shape', w / 2, pushChip.y - clamp(base * 0.045, 12, 20));
      }
      void time;
    }

    resetAll(false);

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      if (api.keys.consume('Space', 'Enter')) {
        if (mode === 'build') push();
        else if (mode === 'done') resetAll(false);
      }
      if (api.keys.consume('KeyR')) resetAll(false);
      if (api.keys.consume('KeyS')) resetAll(true);
      particles.update(dt);
      update(dt);
      draw(t);
    });

    api.hint('Pick a shape, tap slots to place your dominoes, then press PUSH');
    api.setProgress(null);

    return {
      destroy() {
        pointer.onDown = undefined;
        pointer.onMove = undefined;
        pointer.onUp = undefined;
        pointer.onHover = undefined;
        particles.clear();
      },
    };
  },
};

export default game;

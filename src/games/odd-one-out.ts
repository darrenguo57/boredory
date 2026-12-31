import type { GameApi, GameModule } from './types';
import { clamp, easeOutBack, easeOutCubic, roundRectPath, seeded, TAU } from '../lib/math';
import { Particles } from '../lib/particles';

const TOTAL_TIME = 45;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

interface Spec {
  rot: number;
  hue: number;
  scale: number;
  petal: number;
}
interface RoundDef {
  n: number;
  odd: number;
  spec: Spec;
  kind: string;
}
interface Geom {
  size: number;
  cell: number;
  ox: number;
  oy: number;
  topSafe: number;
}

const BASE_SPEC: Spec = { rot: 0, hue: 0, scale: 1, petal: 1 };

/**
 * Deterministic round plan. Round 0 is always a 3×3 grid with the odd tile dead centre
 * (clearly rotated + tinted). Later rounds grow the grid and pick a seeded odd tile and
 * difference type that gets subtler as the round number climbs.
 */
function roundDef(r: number, maxN: number): RoundDef {
  const n = r === 0 ? 3 : r <= 2 ? 4 : r <= 4 ? 5 : Math.min(6, maxN);
  if (r === 0) return { n: 3, odd: 4, spec: { rot: 0.34, hue: 42, scale: 1, petal: 1 }, kind: 'rotate' };
  const rnd = seeded(r * 7919 + 13);
  const odd = Math.floor(rnd() * n * n);
  const k = rnd();
  const diff = Math.min(1, r / 8);
  if (k < 0.38) {
    const mag = 0.31 - diff * 0.11;
    const sign = rnd() < 0.5 ? -1 : 1;
    return { n, odd, spec: { rot: sign * (mag + rnd() * 0.02), hue: 0, scale: 1, petal: 1 }, kind: 'rotate' };
  }
  if (k < 0.62) {
    const mag = 42 - diff * 22;
    const sign = rnd() < 0.5 ? -1 : 1;
    return { n, odd, spec: { rot: 0, hue: sign * (mag + rnd() * 4), scale: 1, petal: 1 }, kind: 'hue' };
  }
  if (k < 0.84) {
    return { n, odd, spec: { rot: 0, hue: 0, scale: 1, petal: 0.56 + diff * 0.16 }, kind: 'petal' };
  }
  const sc = 1 + (0.16 - diff * 0.06) * (rnd() < 0.5 ? -1 : 1);
  return { n, odd, spec: { rot: 0, hue: 0, scale: sc, petal: 1 }, kind: 'scale' };
}

function computeGeom(w: number, h: number, n: number): Geom {
  const topSafe = clamp(h * 0.145, 70, 78);
  const padX = clamp(Math.min(w, h) * 0.045, 12, 26);
  const size = Math.max(90, Math.min(w - padX * 2, h - topSafe * 2));
  const cell = size / n;
  return { size, cell, ox: (w - size) / 2, oy: (h - size) / 2, topSafe };
}

/* ------------------------------ procedural art ----------------------------- */

function drawFlower(c: CanvasRenderingContext2D, cx: number, cy: number, R: number, spec: Spec) {
  const hue = 268 + spec.hue;
  c.save();
  c.translate(cx, cy);
  c.rotate(spec.rot);
  c.scale(spec.scale, spec.scale);

  // stem tucked behind the petals
  c.strokeStyle = `hsl(${152 + spec.hue * 0.25}, 46%, 38%)`;
  c.lineWidth = Math.max(1.4, R * 0.14);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(R * 0.2, R * 0.5, R * 0.62, R * 0.86);
  c.stroke();

  // leaf on the lower-right of the stem (asymmetric on purpose so rotation reads)
  c.save();
  c.translate(R * 0.56, R * 0.56);
  c.rotate(Math.PI * 0.16);
  c.fillStyle = `hsl(${148 + spec.hue * 0.25}, 54%, 48%)`;
  c.beginPath();
  c.ellipse(0, 0, R * 0.46, R * 0.2, 0, 0, TAU);
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.5)';
  c.lineWidth = Math.max(0.8, R * 0.05);
  c.beginPath();
  c.moveTo(-R * 0.3, 0);
  c.lineTo(R * 0.32, 0);
  c.stroke();
  c.restore();

  // six petals — the top one (index 0) carries the tiny dot and can be trimmed
  const dist = R * 0.66;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU - Math.PI / 2;
    const long = i === 0 ? spec.petal : 1;
    c.save();
    c.translate(Math.cos(a) * dist, Math.sin(a) * dist);
    c.rotate(a);
    c.fillStyle = `hsl(${hue + 4}, 94%, 93%)`;
    c.beginPath();
    c.ellipse(R * 0.06, 0, R * 0.44 * long, R * 0.27, 0, 0, TAU);
    c.fill();
    c.strokeStyle = `hsl(${hue - 8}, 68%, 78%)`;
    c.lineWidth = Math.max(0.7, R * 0.045);
    c.stroke();
    c.restore();
  }
  // asymmetric dot on the top petal
  c.fillStyle = '#ffb300';
  c.beginPath();
  c.arc(0, -(dist + R * 0.34), Math.max(1.2, R * 0.095), 0, TAU);
  c.fill();

  // flower centre
  c.fillStyle = '#ffd60a';
  c.beginPath();
  c.arc(0, 0, R * 0.36, 0, TAU);
  c.fill();
  c.strokeStyle = 'rgba(170,105,0,0.55)';
  c.lineWidth = Math.max(0.9, R * 0.055);
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.beginPath();
  c.arc(-R * 0.1, -R * 0.12, Math.max(0.8, R * 0.09), 0, TAU);
  c.fill();
  c.restore();
}

function drawTile(c: CanvasRenderingContext2D, x: number, y: number, ts: number, spec: Spec) {
  const hue = 268 + spec.hue;
  const r = ts * 0.24;
  // drop shadow
  c.fillStyle = 'rgba(18,7,40,0.38)';
  roundRectPath(c, x + 1, y + ts * 0.055, ts, ts, r);
  c.fill();
  // tile body
  const g = c.createLinearGradient(x, y, x, y + ts);
  g.addColorStop(0, `hsl(${hue}, 52%, 47%)`);
  g.addColorStop(0.55, `hsl(${hue}, 50%, 39%)`);
  g.addColorStop(1, `hsl(${hue}, 48%, 30%)`);
  c.fillStyle = g;
  roundRectPath(c, x, y, ts, ts, r);
  c.fill();
  // bevel highlight
  c.strokeStyle = 'rgba(255,255,255,0.22)';
  c.lineWidth = Math.max(1, ts * 0.022);
  roundRectPath(c, x + 1.6, y + 1.6, ts - 3.2, ts - 3.2, Math.max(2, r - 1));
  c.stroke();
  // bottom inner shade
  c.strokeStyle = 'rgba(10,0,30,0.3)';
  c.lineWidth = Math.max(1.4, ts * 0.03);
  c.beginPath();
  c.moveTo(x + r, y + ts - 1.6);
  c.lineTo(x + ts - r, y + ts - 1.6);
  c.stroke();
  drawFlower(c, x + ts / 2, y + ts / 2 - ts * 0.02, ts * 0.34, spec);
}

/* ---------------------------------- game ----------------------------------- */

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const parts = new Particles(320);

    let w = 0;
    let h = 0;
    let maxN = 6;
    let geom: Geom = { size: 300, cell: 100, ox: 0, oy: 0, topSafe: 70 };
    let geomW = -1;
    let geomH = -1;
    let geomN = -1;

    let state: 'ready' | 'play' | 'over' = 'ready';
    let roundIdx = 0;
    let def: RoundDef = roundDef(0, 6);
    let score = 0;
    let best = storage.get<number>('odd-one-out:best', 0);
    let combo = 0;
    let timeLeft = TOTAL_TIME;
    let roundDelay = 0;
    let shake = 0;
    let wrongTile = -1;
    let wrongT = -1;
    let pressedTile = -1;
    let pressedT = -1;
    let overT = 0;
    let newBest = false;
    let celebrations: { x: number; y: number; s: number; t: number }[] = [];
    let floaters: { x: number; y: number; text: string; t: number; color: string }[] = [];

    function tileCenter(i: number) {
      const n = def.n;
      const col = i % n;
      const row = Math.floor(i / n);
      return { x: geom.ox + (col + 0.5) * geom.cell, y: geom.oy + (row + 0.5) * geom.cell };
    }

    function syncHud() {
      api.setScore('Score', score, best || undefined);
    }

    function gameOver() {
      if (state === 'over') return;
      state = 'over';
      overT = 0;
      roundDelay = 0;
      newBest = score > best;
      if (score > best) {
        best = score;
        storage.set('odd-one-out:best', best);
      }
      audio.play('error', { pitch: 0.78, gain: 0.16 });
      audio.play('thud', { pitch: 1.2, gain: 0.12 });
      syncHud();
    }

    function restart() {
      state = 'ready';
      roundIdx = 0;
      def = roundDef(0, maxN);
      score = 0;
      combo = 0;
      timeLeft = TOTAL_TIME;
      roundDelay = 0;
      shake = 0;
      wrongTile = -1;
      wrongT = -1;
      pressedTile = -1;
      pressedT = -1;
      overT = 0;
      newBest = false;
      celebrations = [];
      floaters = [];
      parts.clear();
      syncHud();
      audio.play('click', { pitch: 1.1 });
    }

    pointer.onDown = (p) => {
      if (state === 'over') {
        if (overT > 0.3) restart();
        return;
      }
      if (state === 'ready') {
        state = 'play';
        timeLeft = TOTAL_TIME;
      }
      if (roundDelay > 0) return;

      const n = def.n;
      const col = Math.floor((p.x - geom.ox) / geom.cell);
      const row = Math.floor((p.y - geom.oy) / geom.cell);
      if (col < 0 || col >= n || row < 0 || row >= n) {
        audio.play('click', { pitch: 0.9, gain: 0.08 });
        return;
      }
      const idx = row * n + col;
      pressedTile = idx;
      pressedT = 0;

      if (idx === def.odd) {
        combo++;
        const gain = 10 + Math.min(20, (combo - 1) * 2);
        score += gain;
        if (score > best) {
          best = score;
          storage.set('odd-one-out:best', best);
        }
        syncHud();
        const c = tileCenter(idx);
        const s = geom.cell * 0.88;
        celebrations.push({ x: c.x, y: c.y, s, t: 0 });
        floaters.push({
          x: c.x,
          y: c.y - s * 0.32,
          text: `+${gain}${combo > 1 ? `  ×${combo}` : ''}`,
          t: 0,
          color: '#ffd60a',
        });
        audio.play('chime', { pitch: 1 + Math.min(combo, 8) * 0.055 });
        audio.play('pop', { pitch: 0.9 + Math.min(combo, 8) * 0.05, gain: 0.15 });
        const cols = ['#bf5af2', '#ffd60a', '#ffffff', '#ff9f0a', '#64d2ff'];
        const cn = api.reducedMotion ? 10 : 26;
        parts.burst(c.x, c.y, {
          count: cn,
          colors: cols,
          speed: s * 2.6,
          life: 0.6,
          size: Math.max(3, s * 0.06),
          shape: 'spark',
          drag: 0.95,
        });
        parts.burst(c.x, c.y, {
          count: api.reducedMotion ? 6 : 16,
          colors: cols,
          speed: s * 1.7,
          life: 0.55,
          size: Math.max(3, s * 0.055),
          gravity: 130,
          drag: 0.96,
          shape: 'square',
        });
        roundDelay = 0.45;
      } else {
        combo = 0;
        wrongTile = idx;
        wrongT = 0;
        shake = 1;
        api.feel.hitStop(0.05);
        api.feel.haptic(16);
        timeLeft = Math.max(0, timeLeft - 3);
        floaters.push({ x: p.x, y: p.y - 12, text: '-3s', t: 0, color: '#ff5b52' });
        audio.play('error', { pitch: 0.9, gain: 0.13 });
        if (timeLeft <= 0) gameOver();
      }
    };

    api.onFrame((dt, t) => {
      const W = api.stage.width;
      const H = api.stage.height;
      if (W !== w || H !== h) {
        w = W;
        h = H;
        maxN = Math.min(w, h) < 430 ? 5 : 6;
        def = roundDef(roundIdx, maxN);
      }
      if (geomW !== w || geomH !== h || geomN !== def.n) {
        geom = computeGeom(w, h, def.n);
        geomW = w;
        geomH = h;
        geomN = def.n;
      }

      // ---- update ----
      if (state === 'play') {
        timeLeft -= dt;
        if (timeLeft <= 0) {
          timeLeft = 0;
          gameOver();
        }
      }
      if (roundDelay > 0 && state === 'play') {
        roundDelay -= dt;
        if (roundDelay <= 0) {
          roundDelay = 0;
          roundIdx++;
          def = roundDef(roundIdx, maxN);
        }
      }
      if (state === 'over') overT += dt;
      shake = Math.max(0, shake - dt * 4.2);
      if (wrongT >= 0) {
        wrongT += dt;
        if (wrongT > 0.4) {
          wrongT = -1;
          wrongTile = -1;
        }
      }
      if (pressedT >= 0) {
        pressedT += dt;
        if (pressedT > 0.16) {
          pressedT = -1;
          pressedTile = -1;
        }
      }
      for (let i = celebrations.length - 1; i >= 0; i--) {
        celebrations[i].t += dt;
        if (celebrations[i].t >= 0.8) celebrations.splice(i, 1);
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        floaters[i].t += dt;
        if (floaters[i].t >= 0.9) floaters.splice(i, 1);
      }
      parts.update(dt);

      // ---- draw ----
      const pal = api.palette();
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (pal.dark) {
        bg.addColorStop(0, '#1c1033');
        bg.addColorStop(1, '#0e0820');
      } else {
        bg.addColorStop(0, '#f8f1ff');
        bg.addColorStop(1, '#e7d9ff');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const glow = ctx.createRadialGradient(w * 0.5, h * 0.5, geom.size * 0.08, w * 0.5, h * 0.5, geom.size * 0.95);
      glow.addColorStop(0, pal.dark ? 'rgba(191,90,242,0.22)' : 'rgba(191,90,242,0.14)');
      glow.addColorStop(1, 'rgba(191,90,242,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const n = def.n;
      const gap = geom.cell * 0.06;
      const ts = geom.cell - gap * 2;
      const sx = Math.sin(t * 64) * shake * 7;
      const sy = Math.cos(t * 53) * shake * 5;

      ctx.save();
      ctx.translate(sx, sy);
      for (let i = 0; i < n * n; i++) {
        const col = i % n;
        const row = (i / n) | 0;
        const x = geom.ox + col * geom.cell + gap;
        const y = geom.oy + row * geom.cell + gap;
        let sc = 1;
        if (i === pressedTile && pressedT >= 0) sc = 1 - 0.06 * Math.sin(Math.PI * clamp(pressedT / 0.16, 0, 1));
        ctx.save();
        if (sc !== 1) {
          const cx = x + ts / 2;
          const cy = y + ts / 2;
          ctx.translate(cx, cy);
          ctx.scale(sc, sc);
          ctx.translate(-cx, -cy);
        }
        drawTile(ctx, x, y, ts, i === def.odd ? def.spec : BASE_SPEC);
        if (i === wrongTile && wrongT >= 0) {
          const k = clamp(wrongT / 0.4, 0, 1);
          ctx.fillStyle = `rgba(255,69,58,${0.5 * (1 - k)})`;
          roundRectPath(ctx, x, y, ts, ts, ts * 0.24);
          ctx.fill();
          ctx.strokeStyle = `rgba(255,90,80,${0.95 * (1 - k)})`;
          ctx.lineWidth = 3;
          roundRectPath(ctx, x, y, ts, ts, ts * 0.24);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();

      // celebration rings (persist across the round switch so the hit stays visible)
      for (const c of celebrations) {
        const k = clamp(c.t / 0.8, 0, 1);
        const e = easeOutCubic(k);
        const rr = c.s * (0.52 + e * 0.22);
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.7;
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = Math.max(2.5, c.s * 0.075) * (1 - k) + 1;
        roundRectPath(ctx, c.x - rr, c.y - rr, rr * 2, rr * 2, rr * 0.3);
        ctx.stroke();
        ctx.globalAlpha = (1 - k) * 0.45;
        ctx.lineWidth = 2;
        const rr2 = rr * 1.1;
        roundRectPath(ctx, c.x - rr2, c.y - rr2, rr2 * 2, rr2 * 2, rr2 * 0.34);
        ctx.stroke();
        ctx.globalAlpha = (1 - k) * 0.24;
        ctx.fillStyle = '#ffe066';
        roundRectPath(ctx, c.x - c.s * 0.5, c.y - c.s * 0.5, c.s, c.s, c.s * 0.24);
        ctx.fill();
        ctx.restore();
      }

      parts.draw(ctx);

      // floating score / penalty labels
      for (const f of floaters) {
        const k = clamp(f.t / 0.9, 0, 1);
        const yy = f.y - easeOutCubic(k) * geom.cell * 0.55;
        ctx.save();
        ctx.globalAlpha = 1 - k * k;
        ctx.font = `800 ${Math.round(clamp(geom.cell * 0.24, 15, 28))}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20,8,40,0.78)';
        ctx.strokeText(f.text, f.x, yy);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, yy);
        ctx.restore();
      }

      // ---- timer HUD ----
      const barX = 16;
      const barW = w - 32;
      const barH = 8;
      const barY = geom.topSafe - 14;
      const frac = clamp(timeLeft / TOTAL_TIME, 0, 1);
      ctx.save();
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.15)' : 'rgba(60,30,110,0.14)';
      roundRectPath(ctx, barX, barY, barW, barH, barH / 2);
      ctx.fill();
      if (frac > 0.001) {
        const fw = Math.max(barH, barW * frac);
        const barCol = frac > 0.5 ? '#bf5af2' : frac > 0.22 ? '#ff9f0a' : '#ff375f';
        ctx.fillStyle = barCol;
        roundRectPath(ctx, barX, barY, fw, barH, barH / 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        roundRectPath(ctx, barX + 2, barY + 1.5, Math.max(1, fw - 4), barH * 0.32, barH * 0.16);
        ctx.fill();
      }
      ctx.font = `800 ${Math.round(clamp(Math.min(w, h) * 0.036, 14, 18))}px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = frac <= 0.22 ? '#ff375f' : pal.dark ? '#f5f5f7' : '#2a1a4a';
      ctx.fillText(`${Math.ceil(timeLeft)}s`, w - 16, barY - 8);
      ctx.restore();

      // ---- game over overlay ----
      if (state === 'over') {
        const k = clamp(overT / 0.3, 0, 1);
        ctx.fillStyle = pal.dark ? `rgba(8,4,20,${0.66 * k})` : `rgba(30,14,60,${0.5 * k})`;
        ctx.fillRect(0, 0, w, h);
        const pop = easeOutBack(clamp(overT / 0.34, 0, 1));
        const cw = clamp(w * 0.76, 236, 350);
        const ch = clamp(h * 0.56, 188, 236);
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.scale(pop, pop);
        ctx.fillStyle = pal.dark ? '#2a1c48' : '#ffffff';
        roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, 24);
        ctx.fill();
        ctx.strokeStyle = 'rgba(191,90,242,0.7)';
        ctx.lineWidth = 2.5;
        roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, 24);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = pal.dark ? '#f5f5f7' : '#2a1a4a';
        ctx.font = `800 ${Math.round(clamp(cw * 0.088, 20, 28))}px ${FONT}`;
        ctx.fillText("Time's up!", 0, -ch / 2 + ch * 0.18);
        ctx.fillStyle = '#bf5af2';
        ctx.font = `900 ${Math.round(clamp(cw * 0.17, 36, 50))}px ${FONT}`;
        ctx.fillText(String(score), 0, -ch / 2 + ch * 0.45);
        ctx.fillStyle = pal.dark ? '#b9a8e0' : '#6b5a8e';
        ctx.font = `600 ${Math.round(clamp(cw * 0.05, 13, 16))}px ${FONT}`;
        ctx.fillText(newBest && score > 0 ? `New best! Best: ${best}` : `Best: ${best}`, 0, -ch / 2 + ch * 0.63);
        const pw = clamp(cw * 0.58, 150, 206);
        const ph = clamp(ch * 0.17, 32, 40);
        const py = ch / 2 - ph - ch * 0.1;
        const pg = ctx.createLinearGradient(-pw / 2, 0, pw / 2, 0);
        pg.addColorStop(0, '#bf5af2');
        pg.addColorStop(1, '#8e44ec');
        ctx.fillStyle = pg;
        roundRectPath(ctx, -pw / 2, py, pw, ph, ph / 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.round(clamp(ph * 0.42, 13, 16))}px ${FONT}`;
        ctx.fillText('Tap to restart', 0, py + ph / 2 + 0.5);
        ctx.restore();
      }
    });

    syncHud();
    api.hint('One flower tile is different — tap it to start');
  },
};

export default game;

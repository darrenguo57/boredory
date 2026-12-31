import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, randInt, TAU, easeOutCubic, easeOutBack, roundRectPath, seeded } from '../lib/math';
import { Particles } from '../lib/particles';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const ROUND = 30;
const CENTER_HOLE = 4;

type Kind = 'mole' | 'gold' | 'bomb';
type Phase = 'rising' | 'up' | 'hit' | 'sinking';

interface Hole {
  x: number;
  y: number;
}

interface Critter {
  hole: number;
  kind: Kind;
  phase: Phase;
  t: number;
  riseT: number;
  upDur: number;
  spin: number;
  wob: number;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  t: number;
}

interface Bonk {
  x: number;
  y: number;
  t: number;
  color: string;
  size: number;
}

interface MissRing {
  x: number;
  y: number;
  t: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;
    const parts = new Particles(260);

    /* ------------------------------ layout ------------------------------ */
    let lw = 0;
    let lh = 0;
    let cell = 90;
    let holeR = 32;
    let gridW = 270;
    let ox = 0;
    let oy = 0;
    const holes: Hole[] = [];

    const rnd = seeded(77123);
    const flowers: { x: number; y: number; c: string; s: number; p: number }[] = [];
    const flowerCols = ['#ff8fa8', '#ffd166', '#ffffff', '#c4a1ff'];
    for (let i = 0; i < 22; i++) {
      flowers.push({ x: rnd(), y: rnd(), c: flowerCols[i % flowerCols.length], s: 0.6 + rnd() * 0.8, p: rnd() * TAU });
    }

    /* ------------------------------- state ------------------------------- */
    type St = 'play' | 'over';
    let state: St = 'play';
    let best = storage.get<number>('whack-a-mole:best', 0);
    let newBest = false;
    let score = 0;
    let roundT = 0;
    let overT = 0;
    let time = 0;
    let stunT = 0;
    let shake = 0;
    let redFlash = 0;
    let whiteFlash = 0;
    let firstPending = true;
    let nextSpawn = 0.35;
    let lastPoke = -1;
    const critters: (Critter | null)[] = [null, null, null, null, null, null, null, null, null];
    const popups: Popup[] = [];
    const bonks: Bonk[] = [];
    const missRings: MissRing[] = [];

    function computeLayout(w: number, h: number) {
      lw = w;
      lh = h;
      const padT = clamp(h * 0.145, 46, 86);
      const padB = clamp(h * 0.06, 16, 34);
      const padX = clamp(w * 0.06, 14, 46);
      const cw = (w - padX * 2) / 3;
      const chTop = (h * 0.5 - padT) / 1.5;
      const chBot = (h * 0.5 - padB) / 1.5;
      cell = Math.max(40, Math.min(cw, chTop, chBot));
      gridW = cell * 3;
      ox = w / 2 - gridW / 2;
      oy = h / 2 - gridW / 2;
      holeR = cell * 0.36;
      holes.length = 0;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          holes.push({ x: ox + (c + 0.5) * cell, y: oy + (r + 0.5) * cell });
        }
      }
    }

    function startRound() {
      state = 'play';
      score = 0;
      roundT = 0;
      overT = 0;
      stunT = 0;
      shake = 0;
      redFlash = 0;
      whiteFlash = 0;
      newBest = false;
      firstPending = true;
      nextSpawn = 0.35;
      for (let i = 0; i < critters.length; i++) critters[i] = null;
      popups.length = 0;
      bonks.length = 0;
      missRings.length = 0;
      parts.clear();
      api.setScore('Score', 0, best || undefined);
      api.setProgress(1);
    }

    function endRound() {
      if (state !== 'play') return;
      state = 'over';
      overT = 0;
      api.setProgress(0);
      if (score > best) {
        best = score;
        newBest = true;
        storage.set('whack-a-mole:best', best);
        audio.play('success', { gain: 0.2 });
      } else {
        audio.play('chime', { pitch: 0.85, gain: 0.16 });
      }
      api.setScore('Score', score, best || undefined);
    }

    function spawnCritter(holeIdx: number, kind: Kind, riseT: number, upDur: number) {
      critters[holeIdx] = {
        hole: holeIdx,
        kind,
        phase: 'rising',
        t: 0,
        riseT,
        upDur,
        spin: Math.random() < 0.5 ? -1 : 1,
        wob: rand(0, TAU),
      };
    }

    function whack(i: number) {
      const c = critters[i];
      if (!c) return;
      const hl = holes[i];
      c.phase = 'hit';
      c.t = 0;
      c.spin = Math.random() < 0.5 ? -1 : 1;
      const hx = hl.x;
      const hy = hl.y - holeR * 0.8;
      const reduced = api.reducedMotion;

      if (c.kind === 'bomb') {
        score = Math.max(0, score - 15);
        stunT = 0.6;
        if (!reduced) shake = 1;
        redFlash = 1;
        api.feel.hitStop(0.09);
        api.feel.haptic(24);
        audio.play('error', { pitch: 0.7, gain: 0.2 });
        audio.play('thud', { pitch: 0.7, gain: 0.3 });
        parts.burst(hx, hy, {
          count: reduced ? 8 : 22,
          colors: ['#2f3038', '#ff9f0a', '#ff453a', '#7d7f8c'],
          speed: 300,
          life: 0.65,
          size: 5,
          gravity: 460,
          drag: 0.95,
          shape: 'circle',
        });
        parts.burst(hx, hy, {
          count: reduced ? 4 : 10,
          colors: ['#ffd60a', '#ff9f0a', '#ffffff'],
          speed: 380,
          life: 0.4,
          size: 4.5,
          gravity: 120,
          shape: 'spark',
        });
        bonks.push({ x: hx, y: hy, t: 0, color: '#ff5b5b', size: cell * 0.62 });
        popups.push({ x: hx, y: hy - cell * 0.34, text: '-15', color: '#ff6b6b', t: 0 });
      } else if (c.kind === 'gold') {
        score += 30;
        if (!reduced) shake = Math.max(shake, 0.32);
        whiteFlash = 0.5;
        api.feel.hitStop(0.05);
        api.feel.haptic(14);
        audio.play('thud', { pitch: 1.3, gain: 0.28 });
        audio.play('chime', { pitch: 1.25, gain: 0.22 });
        parts.burst(hx, hy, {
          count: reduced ? 8 : 20,
          colors: ['#ffe066', '#ffd60a', '#fff6c4', '#ffb020'],
          speed: 320,
          life: 0.6,
          size: 5,
          gravity: 260,
          drag: 0.95,
          shape: 'square',
        });
        parts.burst(hx, hy, {
          count: reduced ? 5 : 12,
          colors: ['#fff3b0', '#ffd60a', '#ffffff'],
          speed: 420,
          life: 0.45,
          size: 4.5,
          gravity: 80,
          shape: 'spark',
        });
        bonks.push({ x: hx, y: hy, t: 0, color: '#ffd60a', size: cell * 0.72 });
        popups.push({ x: hx, y: hy - cell * 0.34, text: '+30', color: '#ffd60a', t: 0 });
      } else {
        score += 10;
        if (!reduced) shake = Math.max(shake, 0.2);
        api.feel.haptic(8);
        audio.play('thud', { pitch: 1.05, gain: 0.3 });
        audio.play('pop', { pitch: 0.62, gain: 0.18 });
        parts.burst(hx, hy, {
          count: reduced ? 5 : 12,
          colors: ['#ffe066', '#ffffff', '#ffd60a', '#ffb347'],
          speed: 260,
          life: 0.5,
          size: 4.4,
          gravity: 420,
          drag: 0.95,
          shape: 'square',
        });
        parts.burst(hx, hy, {
          count: reduced ? 3 : 7,
          colors: ['#ffffff', '#ffe066'],
          speed: 360,
          life: 0.35,
          size: 3.8,
          gravity: 60,
          shape: 'spark',
        });
        bonks.push({ x: hx, y: hy, t: 0, color: '#ffe066', size: cell * 0.6 });
        popups.push({ x: hx, y: hy - cell * 0.34, text: '+10', color: '#ffffff', t: 0 });
      }
      api.setScore('Score', score, best || undefined);
    }

    function poke(x: number, y: number, throttle = false) {
      if (state === 'over') {
        if (overT > 0.35) startRound();
        return;
      }
      if (throttle && time - lastPoke < 0.08) return;
      lastPoke = time;
      if (stunT > 0) return;

      // nearest raised critter
      let hitIdx = -1;
      let hitD = Infinity;
      for (let i = 0; i < critters.length; i++) {
        const c = critters[i];
        if (!c) continue;
        const raised = c.phase === 'up' || (c.phase === 'rising' && c.t / c.riseT > 0.55);
        if (!raised) continue;
        const hl = holes[i];
        const d = Math.hypot(x - hl.x, y - (hl.y - holeR * 0.2));
        if (d < holeR * 1.7 && d < hitD) {
          hitD = d;
          hitIdx = i;
        }
      }
      if (hitIdx >= 0) {
        whack(hitIdx);
        return;
      }
      // tap on an empty hole: tiny feedback only
      for (let i = 0; i < holes.length; i++) {
        const hl = holes[i];
        if (Math.hypot(x - hl.x, y - hl.y) < holeR * 1.3) {
          audio.play('tick', { pitch: 0.65, gain: 0.08 });
          missRings.push({ x: hl.x, y: hl.y - holeR * 0.05, t: 0 });
          break;
        }
      }
    }

    pointer.onDown = (p) => {
      poke(p.x, p.y);
    };
    pointer.onMove = (p) => {
      if (!p.down) return;
      if (Math.hypot(p.x - p.px, p.y - p.py) > 3) poke(p.x, p.y, true);
    };

    /* ------------------------------ drawing ------------------------------ */
    function starPath(cx: number, cy: number, R: number, r: number, points = 5, rot = 0) {
      ctx.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const a = rot + (i * Math.PI) / points - Math.PI / 2;
        const rad = i % 2 === 0 ? R : r;
        const px = cx + Math.cos(a) * rad;
        const py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    function drawBackground(w: number, h: number) {
      // sunny garden sky → meadow
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#63bdf2');
      sky.addColorStop(0.34, '#a9e4f7');
      sky.addColorStop(0.55, '#b9eea0');
      sky.addColorStop(1, '#57b85a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // sun glow
      const sx = w * 0.86;
      const sy = h * 0.1;
      const sunR = Math.max(18, Math.min(w, h) * 0.09);
      const glow = ctx.createRadialGradient(sx, sy, sunR * 0.3, sx, sy, sunR * 4.2);
      glow.addColorStop(0, 'rgba(255,240,170,0.75)');
      glow.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, sunR * 4.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(sx, sy, sunR, 0, TAU);
      ctx.fill();

      // soft clouds
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 3; i++) {
        const cw = Math.min(w, h) * (0.16 + i * 0.03);
        const cx = ((i * 0.37 * w + time * (6 + i * 2)) % (w + cw * 2)) - cw;
        const cy = h * (0.07 + i * 0.045);
        ctx.beginPath();
        ctx.arc(cx, cy, cw * 0.34, 0, TAU);
        ctx.arc(cx + cw * 0.34, cy - cw * 0.1, cw * 0.28, 0, TAU);
        ctx.arc(cx + cw * 0.66, cy + cw * 0.03, cw * 0.3, 0, TAU);
        ctx.fill();
      }

      // rolling meadow band
      ctx.fillStyle = 'rgba(92,190,96,0.55)';
      ctx.beginPath();
      const hillY = h * 0.36;
      ctx.moveTo(0, h);
      ctx.lineTo(0, hillY);
      for (let x = 0; x <= w + 20; x += 24) {
        ctx.lineTo(x, hillY + Math.sin(x * 0.012 + 1.3) * h * 0.035 + Math.sin(x * 0.03) * h * 0.012);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // flowers scattered on the meadow
      for (const f of flowers) {
        const fx = f.x * w;
        const fy = (0.42 + f.y * 0.58) * h;
        const r = Math.min(w, h) * 0.011 * f.s;
        const sway = Math.sin(time * 1.6 + f.p) * r * 0.5;
        ctx.fillStyle = f.c;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = (k * TAU) / 5 + f.p;
          ctx.moveTo(fx + sway + Math.cos(a) * r, fy + Math.sin(a) * r);
          ctx.arc(fx + sway + Math.cos(a) * r * 1.3, fy + Math.sin(a) * r * 1.3, r * 0.8, 0, TAU);
        }
        ctx.fill();
        ctx.fillStyle = '#ffe066';
        ctx.beginPath();
        ctx.arc(fx + sway, fy, r * 0.62, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // gentle vignette so HUD text stays readable
      const vg = ctx.createRadialGradient(w / 2, h * 0.52, Math.min(w, h) * 0.32, w / 2, h * 0.52, Math.max(w, h) * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(10,40,20,0.26)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }

    function drawMound(hl: Hole, bob: number) {
      const rx = holeR * 1.62;
      const ry = holeR * 0.66;
      const cy = hl.y + holeR * 0.22 + bob;
      // shadow
      ctx.fillStyle = 'rgba(20,70,30,0.24)';
      ctx.beginPath();
      ctx.ellipse(hl.x, cy + ry * 0.5, rx * 0.96, ry * 0.78, 0, 0, TAU);
      ctx.fill();
      // mound
      const g = ctx.createLinearGradient(hl.x, cy - ry, hl.x, cy + ry);
      g.addColorStop(0, '#7fdc6b');
      g.addColorStop(0.55, '#48b654');
      g.addColorStop(1, '#2c8740');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(hl.x, cy, rx, ry, 0, 0, TAU);
      ctx.fill();
      // grass blades on the back rim
      ctx.fillStyle = '#3aa04a';
      for (let k = 0; k < 7; k++) {
        const a = Math.PI + (k / 6) * Math.PI;
        const bx = hl.x + Math.cos(a) * rx * 0.86;
        const by = cy + Math.sin(a) * ry * 0.86;
        const sway = Math.sin(time * 2 + k + hl.x * 0.02) * holeR * 0.08;
        ctx.beginPath();
        ctx.moveTo(bx - holeR * 0.1, by);
        ctx.quadraticCurveTo(bx + sway, by - holeR * 0.36, bx + sway * 1.4 + holeR * 0.08, by - holeR * 0.42);
        ctx.quadraticCurveTo(bx + holeR * 0.06, by - holeR * 0.2, bx + holeR * 0.12, by);
        ctx.closePath();
        ctx.fill();
      }
      // dark opening
      const og = ctx.createRadialGradient(hl.x, hl.y + holeR * 0.04, holeR * 0.15, hl.x, hl.y, holeR);
      og.addColorStop(0, '#0c0703');
      og.addColorStop(0.7, '#22130a');
      og.addColorStop(1, '#3a2312');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.ellipse(hl.x, hl.y, holeR, holeR * 0.48, 0, 0, TAU);
      ctx.fill();
      // inner rim light
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = Math.max(1.2, holeR * 0.05);
      ctx.beginPath();
      ctx.ellipse(hl.x, hl.y - holeR * 0.03, holeR * 0.94, holeR * 0.42, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }

    function drawFrontLip(hl: Hole) {
      // front rim of the hole sits over the critter
      ctx.strokeStyle = '#7a4a22';
      ctx.lineWidth = Math.max(2, holeR * 0.13);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(hl.x, hl.y + holeR * 0.05, holeR * 0.99, holeR * 0.46, 0, Math.PI * 0.05, Math.PI * 0.95);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = Math.max(1, holeR * 0.05);
      ctx.beginPath();
      ctx.ellipse(hl.x, hl.y - holeR * 0.02, holeR * 0.92, holeR * 0.4, 0, Math.PI * 0.14, Math.PI * 0.86);
      ctx.stroke();
    }

    function critterOffsets(c: Critter): { rise: number; squash: number; sinkY: number; dizzy: number; drop: number } {
      if (c.phase === 'rising') {
        const k = clamp(c.t / c.riseT, 0, 1);
        return { rise: Math.max(0, easeOutBack(k)), squash: 1, sinkY: 0, dizzy: 0, drop: 0 };
      }
      if (c.phase === 'up') {
        return { rise: 1, squash: 1 + Math.sin(time * 7 + c.wob) * 0.025, sinkY: 0, dizzy: 0, drop: 0 };
      }
      if (c.phase === 'hit') {
        const press = easeOutCubic(clamp(c.t / 0.08, 0, 1)) * (1 - easeOutCubic(clamp((c.t - 0.18) / 0.2, 0, 1)));
        return { rise: 1, squash: 1, sinkY: press * holeR * 0.34, dizzy: 1 - clamp((c.t - 0.26) / 0.12, 0, 1), drop: press };
      }
      const k = clamp(c.t / 0.22, 0, 1);
      return { rise: 1 - easeOutCubic(k), squash: 1, sinkY: 0, dizzy: 0, drop: 0 };
    }

    function drawCritter(c: Critter, hl: Hole) {
      const o = critterOffsets(c);
      if (o.rise <= 0.01) return;
      const rise = Math.min(o.rise, 1.15);
      const R = holeR * 0.78;
      const cx = hl.x;
      const cy = hl.y + holeR * 0.92 - rise * holeR * 1.56 + o.sinkY;
      const sq = o.squash;
      const sx = 1 + (1 - sq) * 1.6 + o.drop * 0.22;
      const sy = sq - o.drop * 0.18;

      ctx.save();
      // clip so the critter looks like it comes out of the hole
      ctx.beginPath();
      ctx.rect(hl.x - holeR * 1.9, hl.y - holeR * 6, holeR * 3.8, holeR * 6 + holeR * 0.05);
      ctx.clip();

      ctx.translate(cx, cy + R * 0.7);
      ctx.scale(sx, sy);
      ctx.translate(0, -(R * 0.7));

      if (c.kind === 'bomb') {
        drawBomb(R, c);
      } else {
        drawMole(R, c, o.dizzy);
      }
      ctx.restore();

      // dizzy stars orbiting a freshly bonked mole
      if (c.phase === 'hit' && c.kind !== 'bomb' && o.dizzy > 0.02) {
        const orbitR = R * 0.95;
        const oy2 = cy - R * 1.05;
        for (let k = 0; k < 3; k++) {
          const a = c.t * 9 * c.spin + (k * TAU) / 3;
          const px = cx + Math.cos(a) * orbitR;
          const py = oy2 + Math.sin(a) * orbitR * 0.3;
          ctx.save();
          ctx.globalAlpha = o.dizzy;
          ctx.fillStyle = '#ffe066';
          starPath(px, py, R * 0.28, R * 0.12, 5, a * 0.6);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    function drawMole(R: number, c: Critter, dizzy: number) {
      const gold = c.kind === 'gold';
      // ears
      ctx.fillStyle = gold ? '#e0a400' : '#6f4622';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * R * 0.72, -R * 0.74, R * 0.26, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = gold ? '#ffe27a' : '#b98552';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * R * 0.72, -R * 0.74, R * 0.14, 0, TAU);
        ctx.fill();
      }

      // body
      const g = ctx.createRadialGradient(-R * 0.3, -R * 0.4, R * 0.1, 0, 0, R * 1.2);
      if (gold) {
        g.addColorStop(0, '#fff8d0');
        g.addColorStop(0.35, '#ffe066');
        g.addColorStop(0.78, '#ffc21a');
        g.addColorStop(1, '#c98a00');
      } else {
        g.addColorStop(0, '#d3a473');
        g.addColorStop(0.4, '#a5713f');
        g.addColorStop(0.82, '#7c4e26');
        g.addColorStop(1, '#5e3a1a');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, R, R * 1.02, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = gold ? 'rgba(140,90,0,0.55)' : 'rgba(60,34,12,0.5)';
      ctx.lineWidth = Math.max(1.4, R * 0.075);
      ctx.stroke();

      // belly / muzzle patch
      ctx.fillStyle = gold ? 'rgba(255,250,220,0.82)' : 'rgba(240,214,176,0.95)';
      ctx.beginPath();
      ctx.ellipse(0, R * 0.32, R * 0.62, R * 0.52, 0, 0, TAU);
      ctx.fill();

      // cheeks
      ctx.fillStyle = gold ? 'rgba(255,150,120,0.4)' : 'rgba(255,140,120,0.3)';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * R * 0.62, R * 0.16, R * 0.17, 0, TAU);
        ctx.fill();
      }

      // eyes
      const ex = R * 0.34;
      const ey = -R * 0.2;
      for (const s of [-1, 1]) {
        if (dizzy > 0.05) {
          ctx.strokeStyle = '#2a1808';
          ctx.lineWidth = Math.max(2, R * 0.1);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(s * ex - R * 0.16, ey - R * 0.16);
          ctx.lineTo(s * ex + R * 0.16, ey + R * 0.16);
          ctx.moveTo(s * ex + R * 0.16, ey - R * 0.16);
          ctx.lineTo(s * ex - R * 0.16, ey + R * 0.16);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(s * ex, ey, R * 0.21, R * 0.24, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#231408';
          ctx.beginPath();
          ctx.arc(s * ex - s * R * 0.02, ey + R * 0.03, R * 0.115, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.95)';
          ctx.beginPath();
          ctx.arc(s * ex - s * R * 0.05 + R * 0.02, ey - R * 0.04, R * 0.05, 0, TAU);
          ctx.fill();
        }
      }

      // nose
      ctx.fillStyle = gold ? '#ff8fa0' : '#3a2210';
      ctx.beginPath();
      ctx.ellipse(0, R * 0.12, R * 0.2, R * 0.15, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(-R * 0.06, R * 0.075, R * 0.07, R * 0.04, -0.3, 0, TAU);
      ctx.fill();

      // buck teeth + mouth
      if (dizzy > 0.05) {
        ctx.fillStyle = '#ffffff';
        roundRectPath(ctx, -R * 0.16, R * 0.34, R * 0.32, R * 0.26, R * 0.06);
        ctx.fill();
        ctx.strokeStyle = 'rgba(90,60,30,0.5)';
        ctx.lineWidth = Math.max(1, R * 0.04);
        ctx.beginPath();
        ctx.moveTo(0, R * 0.35);
        ctx.lineTo(0, R * 0.59);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#3a2210';
        ctx.lineWidth = Math.max(1.6, R * 0.075);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, R * 0.34, R * 0.22, 0.2, Math.PI - 0.2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        roundRectPath(ctx, -R * 0.11, R * 0.4, R * 0.22, R * 0.17, R * 0.04);
        ctx.fill();
      }

      // whiskers
      ctx.strokeStyle = gold ? 'rgba(120,80,0,0.55)' : 'rgba(60,36,14,0.55)';
      ctx.lineWidth = Math.max(1.1, R * 0.045);
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        for (const k of [-0.12, 0.06]) {
          ctx.beginPath();
          ctx.moveTo(s * R * 0.36, R * 0.16 + k * R);
          ctx.lineTo(s * R * 0.92, R * 0.08 + k * R * 2.2);
          ctx.stroke();
        }
      }

      // paws gripping the rim
      ctx.fillStyle = gold ? '#e0a400' : '#6f4622';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * R * 0.86, R * 0.62, R * 0.24, R * 0.16, s * 0.4, 0, TAU);
        ctx.fill();
      }

      if (gold) {
        // twinkling sparkles
        ctx.fillStyle = '#ffffff';
        for (let k = 0; k < 4; k++) {
          const a = time * 2.2 + (k * TAU) / 4;
          const px = Math.cos(a) * R * 1.05;
          const py = Math.sin(a) * R * 0.9 - R * 0.1;
          const tw = 0.5 + 0.5 * Math.sin(time * 6 + k * 1.7);
          ctx.globalAlpha = 0.5 + tw * 0.5;
          starPath(px, py, R * (0.14 + tw * 0.12), R * 0.05, 4, a);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }

    function drawBomb(R: number, c: Critter) {
      const r = R * 0.9;
      // fuse
      ctx.strokeStyle = '#c9a36a';
      ctx.lineWidth = Math.max(2, r * 0.13);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.2, -r * 0.86);
      ctx.quadraticCurveTo(r * 0.62, -r * 1.2, r * 0.42, -r * 1.5);
      ctx.stroke();
      // sparkling fuse tip
      const tw = 0.6 + 0.4 * Math.sin(time * 22 + c.wob);
      const fx = r * 0.42;
      const fy = -r * 1.5;
      const fg = ctx.createRadialGradient(fx, fy, 0, fx, fy, r * 0.5);
      fg.addColorStop(0, 'rgba(255,255,210,0.95)');
      fg.addColorStop(0.4, `rgba(255,180,40,${0.8 * tw})`);
      fg.addColorStop(1, 'rgba(255,120,20,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(fx, fy, r * 0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff6c4';
      starPath(fx, fy, r * (0.2 + tw * 0.12), r * 0.07, 6, time * 8);
      ctx.fill();

      // body
      const g = ctx.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.08, 0, 0, r * 1.1);
      g.addColorStop(0, '#8b90a3');
      g.addColorStop(0.35, '#4a4d5c');
      g.addColorStop(0.8, '#252733');
      g.addColorStop(1, '#101118');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = Math.max(1.4, r * 0.07);
      ctx.stroke();
      // glossy highlight
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.36, -r * 0.42, r * 0.26, r * 0.15, -0.6, 0, TAU);
      ctx.fill();

      // angry eyes
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(s * r * 0.34, -r * 0.06, r * 0.2, r * 0.23, s * 0.18, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#14151c';
        ctx.beginPath();
        ctx.arc(s * r * 0.3, -r * 0.02, r * 0.11, 0, TAU);
        ctx.fill();
        // angry brow
        ctx.strokeStyle = '#ff453a';
        ctx.lineWidth = Math.max(2, r * 0.12);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s * r * 0.14, -r * 0.4);
        ctx.lineTo(s * r * 0.56, -r * 0.26);
        ctx.stroke();
      }
      // teeth grin
      ctx.fillStyle = '#ffffff';
      roundRectPath(ctx, -r * 0.26, r * 0.36, r * 0.52, r * 0.18, r * 0.05);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = Math.max(1, r * 0.035);
      for (const k of [-0.09, 0.03, 0.15]) {
        ctx.beginPath();
        ctx.moveTo(k * r, r * 0.37);
        ctx.lineTo(k * r, r * 0.53);
        ctx.stroke();
      }
    }

    function drawHud(w: number, h: number) {
      const left = Math.max(0, ROUND - roundT);
      const barW = Math.min(gridW, w * 0.86);
      const barH = clamp(cell * 0.09, 8, 14);
      const barX = (w - barW) / 2;
      const barY = Math.max(6, oy - cell * 0.56);
      const ratio = clamp(left / ROUND, 0, 1);

      // track
      roundRectPath(ctx, barX, barY, barW, barH, barH / 2);
      ctx.fillStyle = 'rgba(8,40,22,0.4)';
      ctx.fill();
      // fill
      const col = left <= 5 ? '#ff453a' : left <= 10 ? '#ffd60a' : '#30d158';
      const fw = Math.max(0, (barW - 4) * ratio);
      if (fw > 1) {
        roundRectPath(ctx, barX + 2, barY + 2, Math.max(barH - 4, fw), barH - 4, (barH - 4) / 2);
        ctx.fillStyle = col;
        ctx.fill();
        // gloss
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        roundRectPath(ctx, barX + 4, barY + 3, Math.max(4, fw - 4), (barH - 4) * 0.34, (barH - 4) * 0.2);
        ctx.fill();
      }

      // time text under the bar
      const fs = Math.max(10, Math.min(cell * 0.16, 16));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${fs}px ${FONT}`;
      const ty = barY + barH + fs * 0.85;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(6,44,24,0.72)';
      ctx.strokeText(`${Math.ceil(left)}s left`, w / 2, ty);
      ctx.fillStyle = left <= 5 ? '#ffd9d6' : '#ffffff';
      ctx.fillText(`${Math.ceil(left)}s left`, w / 2, ty);

      // stun banner
      if (stunT > 0.02) {
        ctx.save();
        ctx.globalAlpha = clamp(stunT / 0.6, 0, 1);
        ctx.font = `800 ${Math.max(12, cell * 0.19)}px ${FONT}`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(60,4,4,0.8)';
        ctx.strokeText('STUNNED!', w / 2, h - Math.max(14, h * 0.045));
        ctx.fillStyle = '#ff8a80';
        ctx.fillText('STUNNED!', w / 2, h - Math.max(14, h * 0.045));
        ctx.restore();
      }
    }

    function drawOverlay(w: number, h: number) {
      if (state !== 'over' || overT < 0.15) return;
      const k = easeOutCubic(clamp((overT - 0.15) / 0.3, 0, 1));
      ctx.fillStyle = `rgba(8,20,12,${0.48 * k})`;
      ctx.fillRect(0, 0, w, h);

      const pw = Math.min(w * 0.8, 380);
      const ph = Math.min(h * 0.6, 260);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2 - (1 - k) * 16;
      const u = Math.min(pw, ph);
      ctx.save();
      ctx.globalAlpha = k;

      roundRectPath(ctx, px, py, pw, ph, Math.min(26, ph * 0.14));
      ctx.fillStyle = 'rgba(14,26,18,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,159,10,0.2)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,196,110,0.65)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const cx = w / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffb340';
      ctx.font = `800 ${Math.max(14, u * 0.12)}px ${FONT}`;
      ctx.fillText("TIME'S UP!", cx, py + ph * 0.19);

      ctx.fillStyle = '#fff8ec';
      ctx.font = `800 ${Math.max(26, u * 0.27)}px ${FONT}`;
      ctx.fillText(`${score}`, cx, py + ph * 0.44);

      ctx.fillStyle = '#ffcf8a';
      ctx.font = `700 ${Math.max(11, u * 0.078)}px ${FONT}`;
      ctx.fillText('points', cx, py + ph * 0.575);

      ctx.fillStyle = newBest ? '#ffd166' : 'rgba(240,228,210,0.8)';
      ctx.font = `600 ${Math.max(11, u * 0.078)}px ${FONT}`;
      ctx.fillText(newBest ? '★ New best score!' : `Best ${best}`, cx, py + ph * 0.68);

      const blink = 0.6 + 0.4 * Math.sin(time * 4.4);
      ctx.fillStyle = `rgba(250,244,232,${blink})`;
      ctx.font = `700 ${Math.max(12, u * 0.085)}px ${FONT}`;
      ctx.fillText('Tap to restart', cx, py + ph * 0.82);

      ctx.fillStyle = 'rgba(240,228,210,0.55)';
      ctx.font = `600 ${Math.max(10, u * 0.062)}px ${FONT}`;
      ctx.fillText('or press Space', cx, py + ph * 0.93);
      ctx.restore();
    }

    /* -------------------------------- frame ------------------------------- */
    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== lw || h !== lh) {
        computeLayout(w, h);
        startRound();
      }

      /* ------------------------------ update ------------------------------ */
      if (state === 'play') {
        roundT += dt;
        const left = ROUND - roundT;
        api.setProgress(clamp(left / ROUND, 0, 1));
        if (stunT > 0) stunT = Math.max(0, stunT - dt);

        // spawning
        nextSpawn -= dt;
        if (nextSpawn <= 0) {
          if (firstPending) {
            firstPending = false;
            spawnCritter(CENTER_HOLE, 'mole', 0.2, 2.2);
            nextSpawn = rand(0.62, 0.92);
          } else {
            const free: number[] = [];
            for (let i = 0; i < critters.length; i++) if (!critters[i]) free.push(i);
            if (free.length) {
              const p = clamp(roundT / ROUND, 0, 1);
              const roll = Math.random();
              const pGold = 0.08 + p * 0.07;
              const pBomb = 0.13 + p * 0.12;
              const kind: Kind = roll < pGold ? 'gold' : roll < pGold + pBomb ? 'bomb' : 'mole';
              const idx = free[randInt(0, free.length - 1)];
              const upDur = lerp(1.75, 0.9, p) * rand(0.85, 1.15);
              spawnCritter(idx, kind, rand(0.18, 0.26), upDur);
              nextSpawn = lerp(0.8, 0.42, p) * rand(0.8, 1.2);
              // occasional double pop late in the round
              if (p > 0.5 && free.length > 1 && Math.random() < 0.28) {
                const idx2 = free[(free.indexOf(idx) + 1 + randInt(0, free.length - 2)) % free.length];
                const k2: Kind = Math.random() < 0.12 ? 'bomb' : Math.random() < 0.1 ? 'gold' : 'mole';
                spawnCritter(idx2, k2, rand(0.2, 0.28), lerp(1.5, 0.85, p) * rand(0.85, 1.1));
              }
            } else {
              nextSpawn = 0.25;
            }
          }
        }

        // critter lifecycle
        for (let i = 0; i < critters.length; i++) {
          const c = critters[i];
          if (!c) continue;
          c.t += dt;
          if (c.phase === 'rising' && c.t >= c.riseT) {
            c.phase = 'up';
            c.t = 0;
          } else if (c.phase === 'up' && c.t >= c.upDur) {
            c.phase = 'sinking';
            c.t = 0;
          } else if (c.phase === 'hit' && c.t >= 0.38) {
            c.phase = 'sinking';
            c.t = 0;
          } else if (c.phase === 'sinking' && c.t >= 0.22) {
            critters[i] = null;
          }
        }

        if (left <= 0) endRound();
      } else {
        overT += dt;
        if (overT > 0.35 && keys.consume('Space', 'Enter', 'KeyR')) startRound();
        // let any raised critter finish ducking down
        for (let i = 0; i < critters.length; i++) {
          const c = critters[i];
          if (!c) continue;
          c.t += dt;
          if (c.phase === 'rising' && c.t >= c.riseT) {
            c.phase = 'up';
            c.t = 0;
          } else if (c.phase === 'up' && c.t >= c.upDur) {
            c.phase = 'sinking';
            c.t = 0;
          } else if (c.phase === 'hit' && c.t >= 0.38) {
            c.phase = 'sinking';
            c.t = 0;
          } else if (c.phase === 'sinking' && c.t >= 0.22) {
            critters[i] = null;
          }
        }
      }

      // fx timers
      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].t += dt;
        if (popups[i].t > 0.85) popups.splice(i, 1);
      }
      for (let i = bonks.length - 1; i >= 0; i--) {
        bonks[i].t += dt;
        if (bonks[i].t > 0.34) bonks.splice(i, 1);
      }
      for (let i = missRings.length - 1; i >= 0; i--) {
        missRings[i].t += dt;
        if (missRings[i].t > 0.3) missRings.splice(i, 1);
      }
      if (shake > 0) shake = Math.max(0, shake - dt * 3.4);
      if (redFlash > 0) redFlash = Math.max(0, redFlash - dt * 2.6);
      if (whiteFlash > 0) whiteFlash = Math.max(0, whiteFlash - dt * 3.2);
      parts.update(dt);

      /* ------------------------------- draw ------------------------------ */
      drawBackground(w, h);

      const shx = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 12 * shake : 0;
      const shy = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 12 * shake : 0;
      ctx.save();
      ctx.translate(shx, shy);

      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const i = row * 3 + col;
          const hl = holes[i];
          const bob = Math.sin(time * 1.7 + i * 0.9) * holeR * 0.03;
          drawMound(hl, bob);
          const c = critters[i];
          if (c) drawCritter(c, { x: hl.x, y: hl.y + bob });
          drawFrontLip({ x: hl.x, y: hl.y + bob });
        }
      }

      // miss rings
      for (const r of missRings) {
        const k = clamp(r.t / 0.3, 0, 1);
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.55;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, holeR * (0.75 + k * 0.6), holeR * (0.36 + k * 0.3), 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      // impact stars
      for (const b of bonks) {
        const k = clamp(b.t / 0.34, 0, 1);
        const s = easeOutCubic(k);
        ctx.save();
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = b.color;
        starPath(b.x, b.y - s * cell * 0.12, b.size * (0.45 + s * 0.75), b.size * (0.2 + s * 0.3), 8, k * 0.7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 3 * (1 - k) + 0.6;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size * (0.3 + s * 0.9), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      parts.draw(ctx);

      // score popups
      for (const p of popups) {
        const k = clamp(p.t / 0.85, 0, 1);
        const pop = easeOutCubic(clamp(p.t / 0.14, 0, 1));
        const fs = Math.max(18, cell * 0.3) * (0.6 + 0.4 * pop);
        ctx.save();
        ctx.globalAlpha = 1 - k * k * k;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${fs}px ${FONT}`;
        const yy = p.y - k * cell * 0.42;
        ctx.lineWidth = Math.max(4, fs * 0.2);
        ctx.strokeStyle = 'rgba(20,26,16,0.72)';
        ctx.strokeText(p.text, p.x, yy);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, yy);
        ctx.restore();
      }
      ctx.restore();

      drawHud(w, h);

      if (redFlash > 0.01) {
        ctx.fillStyle = `rgba(255,60,50,${redFlash * 0.24})`;
        ctx.fillRect(0, 0, w, h);
      }
      if (whiteFlash > 0.01) {
        ctx.fillStyle = `rgba(255,246,200,${whiteFlash * 0.22})`;
        ctx.fillRect(0, 0, w, h);
      }
      drawOverlay(w, h);
    });

    api.hint('Tap or click a mole as soon as it pops up');
    return {
      destroy() {
        parts.clear();
      },
    };
  },
};

export default game;

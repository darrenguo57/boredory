import type { GameApi, GameModule } from './types';
import { clamp, rand, TAU, hexToRgba, roundRectPath, seeded } from '../lib/math';
import { Particles } from '../lib/particles';

interface Theme {
  name: string;
  sky: [string, string, string, string];
  hillBack: string;
  hillFront: string;
  tree: string;
  treeSnow: string;
  ground: string;
  groundShade: string;
  star: string;
  flake: string;
  glow: string;
  rim: string;
  house: string;
  houseRoof: string;
  orb: { x: number; y: number; r: number; c0: string; c1: string };
}

const THEMES: Theme[] = [
  {
    name: 'Dusk',
    sky: ['#2d2158', '#7c4a8c', '#ff8f6e', '#ffd6a3'],
    hillBack: '#6a4a88',
    hillFront: '#4a3568',
    tree: '#2f4a52',
    treeSnow: '#ffe7dc',
    ground: '#fff1e8',
    groundShade: '#e9b9b4',
    star: '#ffe9c9',
    flake: '#ffffff',
    glow: '#ffb37a',
    rim: '#3a1f4f',
    house: '#f6dcc6',
    houseRoof: '#7c3a52',
    orb: { x: 0.3, y: -0.36, r: 0.16, c0: '#fff5cc', c1: '#ff9a5c' },
  },
  {
    name: 'Night',
    sky: ['#071228', '#122a52', '#24457f', '#3f6bae'],
    hillBack: '#1c3664',
    hillFront: '#13284e',
    tree: '#12304a',
    treeSnow: '#e8f2ff',
    ground: '#eef5ff',
    groundShade: '#a3b9de',
    star: '#ffffff',
    flake: '#ffffff',
    glow: '#8fc8ff',
    rim: '#050d22',
    house: '#cfdcf2',
    houseRoof: '#2f3f66',
    orb: { x: 0.34, y: -0.4, r: 0.13, c0: '#ffffff', c1: '#cfd9ff' },
  },
  {
    name: 'Pastel',
    sky: ['#a9d9ff', '#d4c6ff', '#ffd1e8', '#fff0d6'],
    hillBack: '#b9a6ff',
    hillFront: '#f0a0cf',
    tree: '#7fc8c0',
    treeSnow: '#ffffff',
    ground: '#ffffff',
    groundShade: '#f3c4e2',
    star: '#ffffff',
    flake: '#ffffff',
    glow: '#ffd0ee',
    rim: '#8f7bd8',
    house: '#fff3fa',
    houseRoof: '#e58bb5',
    orb: { x: -0.34, y: -0.36, r: 0.14, c0: '#fffbe0', c1: '#ffc0e2' },
  },
];

const TREE_X = [-0.66, -0.5, -0.34, 0.54, 0.7, 0.86];
const TREE_S = [0.86, 0.66, 0.96, 0.9, 0.68, 0.56];

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const particles = new Particles(120);

    interface Flake {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      phase: number;
      tw: number;
      recycle: boolean;
      kind: number;
      depth: number;
    }

    let layoutW = 0;
    let layoutH = 0;
    let cx = 0;
    let cy = 0;
    let R = 0;
    let inited = false;
    let themeIdx = 0;
    let snow: Flake[] = [];
    let dragging = false;
    let shakeAccum = 0;
    let lastEvt = 0;
    let shakes = 0;
    let pulse = 0;
    let wasActive = false;
    let settleCd = 0;
    let bestShakes = storage.get<number>('snow-globe:best', 0);

    const starRnd = seeded(4242);
    const stars: { nx: number; ny: number; r: number; a: number; sp: number; ph: number }[] = [];
    while (stars.length < 24) {
      const nx = (starRnd() * 2 - 1) * 0.8;
      const ny = -0.8 + starRnd() * 0.85;
      if (nx * nx + ny * ny > 0.66 * 0.66) continue;
      stars.push({ nx, ny, r: 0.8 + starRnd() * 1.3, a: 0.35 + starRnd() * 0.6, sp: 1 + starRnd() * 2.2, ph: starRnd() * TAU });
    }

    function floorAt(x: number) {
      return cy + R * 0.44 + (x - cx) * 0.05 + Math.sin(((x - cx) / R) * 2.6) * R * 0.025;
    }

    function scoreNow() {
      api.setScore('Shakes', shakes, bestShakes > 0 ? bestShakes : undefined);
    }

    function respawn(p: Flake) {
      const Rin = R * 0.9;
      const x = cx + rand(-0.62, 0.62) * Rin;
      const up = Math.sqrt(Math.max(0, (Rin * 0.86) ** 2 - (x - cx) ** 2));
      p.x = x;
      p.y = cy - up;
      p.vx = rand(-0.06, 0.06) * R;
      p.vy = rand(0.08, 0.2) * R;
      p.r = rand(1.5, 2.9);
    }

    function initSnow() {
      const n = api.reducedMotion ? 70 : 125;
      const Rin = R * 0.9;
      snow = [];
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU);
        const rr = Math.sqrt(Math.random()) * Rin * 0.9;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        const f: Flake = {
          x,
          y: Math.min(y, floorAt(x) - 3),
          vx: rand(-0.04, 0.04) * R,
          vy: rand(0, 0.1) * R,
          r: rand(1.5, 3.4),
          phase: rand(0, TAU),
          tw: rand(1.6, 4),
          recycle: i % 5 === 0,
          kind: i % 9 === 0 ? 1 : 0,
          depth: rand(0.75, 1.15),
        };
        if (!f.recycle && i % 2 === 0) f.y = floorAt(f.x) - f.r * 0.8;
        snow.push(f);
      }
    }

    function layout(w: number, h: number) {
      const oldR = R;
      const ocx = cx;
      const ocy = cy;
      layoutW = w;
      layoutH = h;
      R = Math.min(w * 0.37, h * 0.31);
      cx = w / 2;
      cy = h / 2 - R * 0.16;
      if (!inited) {
        inited = true;
        initSnow();
      } else if (oldR > 0) {
        const k = R / oldR;
        for (const p of snow) {
          p.x = cx + (p.x - ocx) * k;
          p.y = cy + (p.y - ocy) * k;
          p.vx *= k;
          p.vy *= k;
        }
      }
    }

    function cycleTheme() {
      themeIdx = (themeIdx + 1) % THEMES.length;
      audio.play('click', { pitch: 1, gain: 0.09 });
      audio.play('chime', { pitch: 1 + themeIdx * 0.12, gain: 0.1 });
      pulse = Math.max(pulse, 0.7);
      api.hint(`Scene: ${THEMES[themeIdx].name} — drag to shake the snow`);
    }

    function addShake(th: Theme) {
      shakes++;
      if (shakes > bestShakes) bestShakes = storage.best('snow-globe:best', shakes);
      scoreNow();
      audio.play('whoosh', { pitch: rand(0.85, 1.15), gain: 0.14 });
      pulse = 1;
      const n = api.reducedMotion ? 2 : 5;
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU);
        particles.spawn({
          x: cx + Math.cos(a) * R * 1.02,
          y: cy + Math.sin(a) * R * 1.02,
          vx: Math.cos(a) * R * rand(0.4, 1.1),
          vy: Math.sin(a) * R * rand(0.4, 1.1) - R * 0.15,
          max: rand(0.35, 0.65),
          size: clamp(R * 0.028, 2, 5),
          color: th.glow,
          gravity: R * 0.4,
          drag: 0.93,
          shape: 'spark',
        });
      }
    }

    pointer.onDown = () => {
      if (layoutW <= 0) return;
      dragging = true;
      shakeAccum = 0;
      lastEvt = performance.now();
      pulse = Math.max(pulse, 0.22);
      audio.play('click', { pitch: 0.9, gain: 0.04 });
    };

    pointer.onMove = (p) => {
      if (!p.down || !dragging) return;
      const now = performance.now();
      const dtm = clamp((now - lastEvt) / 1000, 0.006, 0.05);
      lastEvt = now;
      const dxEv = p.x - p.px;
      const dyEv = p.y - p.py;
      const dist = Math.hypot(dxEv, dyEv);
      if (dist < 0.4) return;
      const pvx = clamp(dxEv / dtm, -R * 16, R * 16);
      const pvy = clamp(dyEv / dtm, -R * 16, R * 16);
      const Rinf = R * 1.9;
      for (const s of snow) {
        const d = Math.hypot(s.x - p.x, s.y - p.y);
        const f = 0.3 + 0.7 * clamp(1 - d / Rinf, 0, 1);
        s.vx += pvx * 0.34 * f * s.depth;
        s.vy += pvy * 0.34 * f * s.depth;
      }
      const sp = dist / dtm;
      if (sp > R * 2.2) {
        shakeAccum += dist;
        if (shakeAccum > R * 0.85) {
          shakeAccum = 0;
          addShake(THEMES[themeIdx]);
        }
      } else {
        shakeAccum *= 0.5;
      }
    };

    pointer.onUp = (p) => {
      if (!dragging) return;
      dragging = false;
      shakeAccum = 0;
      if (!p.moved) cycleTheme();
    };

    function update(dt: number, t: number) {
      const Rin = R * 0.9;
      const g = R * 1.15;
      const dragK = Math.exp(-1.35 * dt);
      const cap = R * 9;
      let active = 0;
      for (const p of snow) {
        const sp0 = Math.hypot(p.vx, p.vy);
        if (sp0 > cap) {
          p.vx *= cap / sp0;
          p.vy *= cap / sp0;
        }
        if (!p.recycle) p.vx += Math.sin(t * 0.9 + p.phase) * R * 0.04 * dt;
        p.vy += g * dt;
        p.vx *= dragK;
        p.vy *= dragK;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        // circular glass wall
        const dx = p.x - cx;
        const dy = p.y - cy;
        const d = Math.hypot(dx, dy);
        const lim = Rin - p.r * 0.5;
        if (d > lim && d > 0.001) {
          const nx = dx / d;
          const ny = dy / d;
          p.x = cx + nx * lim;
          p.y = cy + ny * lim;
          const vn = p.vx * nx + p.vy * ny;
          if (vn > 0) {
            p.vx -= vn * nx * 1.4;
            p.vy -= vn * ny * 1.4;
          }
          p.vx *= 0.98;
          p.vy *= 0.98;
        }
        // snowdrift floor
        const fy = floorAt(p.x) - p.r * 0.8;
        if (p.y > fy) {
          p.y = fy;
          if (p.vy > R * 0.45) {
            p.vy = -p.vy * 0.26;
            p.vx *= 0.7;
          } else {
            p.vy = 0;
            p.vx *= Math.exp(-6 * dt);
            if (p.recycle) respawn(p);
          }
        }
        if (Math.hypot(p.vx, p.vy) > R * 0.3) active++;
      }

      settleCd = Math.max(0, settleCd - dt);
      if (active > 8) wasActive = true;
      if (wasActive && active <= 1 && !dragging && settleCd <= 0) {
        wasActive = false;
        settleCd = 1.5;
        audio.play('chime', { pitch: 0.9 + themeIdx * 0.08, gain: 0.12 });
        pulse = Math.max(pulse, 0.85);
      }
      pulse = Math.max(0, pulse - dt * 1.8);
      particles.update(dt);
    }

    function drawTree(x: number, baseY: number, s: number, th: Theme) {
      const hgt = R * 0.36 * s;
      const wid = R * 0.13 * s;
      ctx.fillStyle = '#4a3324';
      ctx.fillRect(x - wid * 0.14, baseY - hgt * 0.16, wid * 0.28, hgt * 0.18);
      for (let k = 0; k < 3; k++) {
        const yb = baseY - hgt * (0.1 + k * 0.26);
        const yt = yb - hgt * 0.44;
        const ww = wid * (1 - k * 0.2);
        ctx.fillStyle = th.tree;
        ctx.beginPath();
        ctx.moveTo(x, yt);
        ctx.lineTo(x + ww, yb);
        ctx.lineTo(x - ww, yb);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = th.treeSnow;
        ctx.beginPath();
        ctx.moveTo(x, yt);
        ctx.lineTo(x + ww * 0.44, yt + (yb - yt) * 0.52);
        ctx.quadraticCurveTo(x, yt + (yb - yt) * 0.38, x - ww * 0.44, yt + (yb - yt) * 0.52);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawHouse(th: Theme) {
      const hw = R * 0.3;
      const hh = R * 0.2;
      const hx = cx + R * 0.1;
      const hy = floorAt(hx) + R * 0.03;
      ctx.fillStyle = th.house;
      ctx.fillRect(hx - hw / 2, hy - hh, hw, hh);
      // warm window glow
      const wx = hx - hw * 0.17;
      const wy = hy - hh * 0.6;
      const wr = R * 0.052;
      const wg = ctx.createRadialGradient(wx, wy, 1, wx, wy, wr * 2.8);
      wg.addColorStop(0, 'rgba(255,214,120,0.7)');
      wg.addColorStop(1, 'rgba(255,214,120,0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(wx, wy, wr * 2.8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffd76a';
      roundRectPath(ctx, wx - wr * 0.72, wy - wr * 0.72, wr * 1.44, wr * 1.44, wr * 0.25);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(th.houseRoof, 0.8);
      ctx.lineWidth = Math.max(1, R * 0.012);
      ctx.beginPath();
      ctx.moveTo(wx, wy - wr * 0.72);
      ctx.lineTo(wx, wy + wr * 0.72);
      ctx.moveTo(wx - wr * 0.72, wy);
      ctx.lineTo(wx + wr * 0.72, wy);
      ctx.stroke();
      // door
      ctx.fillStyle = th.houseRoof;
      roundRectPath(ctx, hx + hw * 0.1, hy - hh * 0.5, hw * 0.2, hh * 0.5, R * 0.014);
      ctx.fill();
      // roof
      ctx.fillStyle = th.houseRoof;
      ctx.beginPath();
      ctx.moveTo(hx - hw * 0.64, hy - hh + R * 0.012);
      ctx.lineTo(hx, hy - hh - R * 0.145);
      ctx.lineTo(hx + hw * 0.64, hy - hh + R * 0.012);
      ctx.closePath();
      ctx.fill();
      // chimney
      ctx.fillStyle = th.houseRoof;
      ctx.fillRect(hx + hw * 0.2, hy - hh - R * 0.14, R * 0.048, R * 0.1);
      // snow on roof
      ctx.strokeStyle = th.treeSnow;
      ctx.lineWidth = Math.max(1.5, R * 0.03);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx - hw * 0.46, hy - hh - R * 0.04);
      ctx.lineTo(hx, hy - hh - R * 0.135);
      ctx.lineTo(hx + hw * 0.46, hy - hh - R * 0.04);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }

    function draw(t: number) {
      const w = layoutW;
      const h = layoutH;
      const pal = api.palette();
      const th = THEMES[themeIdx];
      const base = Math.min(w, h);

      // backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (pal.dark) {
        bg.addColorStop(0, '#0d1022');
        bg.addColorStop(0.6, '#141833');
        bg.addColorStop(1, '#1c1f3e');
      } else {
        bg.addColorStop(0, '#f4eee6');
        bg.addColorStop(0.6, '#eae7f4');
        bg.addColorStop(1, '#dde1f2');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // theme glow behind the globe
      const glow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 2.15);
      glow.addColorStop(0, hexToRgba(th.glow, pal.dark ? 0.26 : 0.34));
      glow.addColorStop(0.55, hexToRgba(th.glow, pal.dark ? 0.08 : 0.13));
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // table shadow
      const sh = ctx.createRadialGradient(cx, cy + R * 1.36, R * 0.2, cx, cy + R * 1.36, R * 1.4);
      sh.addColorStop(0, pal.dark ? 'rgba(0,0,0,0.6)' : 'rgba(52,46,96,0.32)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx, cy + R * 1.36, R * 1.28, R * 0.3, 0, 0, TAU);
      ctx.fill();

      // shake pulse ring
      if (pulse > 0.01) {
        ctx.save();
        ctx.globalAlpha = pulse * 0.45;
        ctx.strokeStyle = th.glow;
        ctx.lineWidth = Math.max(2, R * 0.025) * pulse;
        ctx.beginPath();
        ctx.arc(cx, cy, R * (1.08 + (1 - pulse) * 0.24), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      // ---------- inside the glass ----------
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.clip();

      const sky = ctx.createLinearGradient(0, cy - R, 0, cy + R);
      sky.addColorStop(0, th.sky[0]);
      sky.addColorStop(0.45, th.sky[1]);
      sky.addColorStop(0.78, th.sky[2]);
      sky.addColorStop(1, th.sky[3]);
      ctx.fillStyle = sky;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      // twinkling stars
      ctx.fillStyle = th.star;
      for (const s of stars) {
        const tw = 0.45 + 0.55 * Math.sin(t * s.sp + s.ph);
        ctx.globalAlpha = s.a * (0.35 + 0.65 * tw);
        ctx.beginPath();
        ctx.arc(cx + s.nx * R, cy + s.ny * R, Math.max(0.7, s.r * R * 0.008), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // sun / moon
      const ox = cx + th.orb.x * R;
      const oy = cy + th.orb.y * R;
      const orr = th.orb.r * R;
      const og = ctx.createRadialGradient(ox, oy, orr * 0.2, ox, oy, orr * 2.7);
      og.addColorStop(0, hexToRgba(th.orb.c1, 0.55));
      og.addColorStop(1, hexToRgba(th.orb.c1, 0));
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(ox, oy, orr * 2.7, 0, TAU);
      ctx.fill();
      const og2 = ctx.createRadialGradient(ox - orr * 0.3, oy - orr * 0.3, orr * 0.1, ox, oy, orr);
      og2.addColorStop(0, th.orb.c0);
      og2.addColorStop(1, th.orb.c1);
      ctx.fillStyle = og2;
      ctx.beginPath();
      ctx.arc(ox, oy, orr, 0, TAU);
      ctx.fill();

      // back hill
      const hb = cy + R * 0.2;
      ctx.fillStyle = th.hillBack;
      ctx.beginPath();
      ctx.moveTo(cx - R * 1.05, cy + R * 0.7);
      ctx.lineTo(cx - R * 1.05, hb + R * 0.07);
      ctx.quadraticCurveTo(cx - R * 0.5, hb - R * 0.32, cx - R * 0.02, hb - R * 0.02);
      ctx.quadraticCurveTo(cx + R * 0.45, hb - R * 0.32, cx + R * 1.05, hb + R * 0.05);
      ctx.lineTo(cx + R * 1.05, cy + R * 0.7);
      ctx.closePath();
      ctx.fill();
      // snow crests on back hill
      ctx.strokeStyle = hexToRgba(th.ground, 0.82);
      ctx.lineWidth = R * 0.048;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.74, hb - R * 0.12);
      ctx.quadraticCurveTo(cx - R * 0.52, hb - R * 0.29, cx - R * 0.28, hb - R * 0.17);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + R * 0.16, hb - R * 0.14);
      ctx.quadraticCurveTo(cx + R * 0.42, hb - R * 0.29, cx + R * 0.7, hb - R * 0.12);
      ctx.stroke();
      ctx.lineCap = 'butt';

      // front hill
      const hf = cy + R * 0.37;
      ctx.fillStyle = th.hillFront;
      ctx.beginPath();
      ctx.moveTo(cx - R * 1.05, cy + R * 1.05);
      ctx.lineTo(cx - R * 1.05, hf + R * 0.05);
      ctx.quadraticCurveTo(cx - R * 0.45, hf - R * 0.22, cx + R * 0.05, hf + R * 0.03);
      ctx.quadraticCurveTo(cx + R * 0.5, hf - R * 0.16, cx + R * 1.05, hf + R * 0.07);
      ctx.lineTo(cx + R * 1.05, cy + R * 1.05);
      ctx.closePath();
      ctx.fill();

      // house + trees planted on the snow
      drawHouse(th);
      for (let i = 0; i < TREE_X.length; i++) {
        const tx = cx + TREE_X[i] * R;
        drawTree(tx, floorAt(tx) + R * 0.01, TREE_S[i], th);
      }

      // snow ground
      ctx.beginPath();
      ctx.moveTo(cx - R * 1.05, cy + R * 1.05);
      for (let x = cx - R * 1.05; x <= cx + R * 1.06; x += R * 0.07) ctx.lineTo(x, floorAt(x));
      ctx.lineTo(cx + R * 1.06, cy + R * 1.05);
      ctx.closePath();
      const gg = ctx.createLinearGradient(0, cy + R * 0.36, 0, cy + R * 0.95);
      gg.addColorStop(0, th.ground);
      gg.addColorStop(1, th.groundShade);
      ctx.fillStyle = gg;
      ctx.fill();

      // snowflakes
      ctx.fillStyle = th.flake;
      ctx.strokeStyle = th.flake;
      for (const p of snow) {
        const tw = 0.68 + 0.32 * Math.sin(t * p.tw + p.phase);
        ctx.globalAlpha = clamp(tw, 0, 1);
        const rr = Math.max(0.9, p.r * (R / 160));
        ctx.beginPath();
        ctx.arc(p.x, p.y, rr, 0, TAU);
        ctx.fill();
        if (p.kind === 1) {
          ctx.lineWidth = Math.max(0.8, rr * 0.45);
          ctx.beginPath();
          ctx.moveTo(p.x - rr * 2.1, p.y);
          ctx.lineTo(p.x + rr * 2.1, p.y);
          ctx.moveTo(p.x, p.y - rr * 2.1);
          ctx.lineTo(p.x, p.y + rr * 2.1);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // liquid tint + inner rim shade
      const tint = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.3, R * 0.1, cx, cy, R);
      tint.addColorStop(0, 'rgba(255,255,255,0.1)');
      tint.addColorStop(0.6, 'rgba(255,255,255,0)');
      tint.addColorStop(1, hexToRgba(th.rim, 0.55));
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.fill();
      // lower-right glass sheen
      const sheen = ctx.createRadialGradient(cx + R * 0.45, cy + R * 0.45, R * 0.05, cx + R * 0.45, cy + R * 0.45, R * 0.72);
      sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.fill();
      ctx.restore();

      // ---------- glass edge + highlights ----------
      ctx.save();
      ctx.lineWidth = Math.max(2.5, R * 0.045);
      const rg = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      rg.addColorStop(0, 'rgba(255,255,255,0.92)');
      rg.addColorStop(0.4, 'rgba(255,255,255,0.28)');
      rg.addColorStop(0.7, 'rgba(120,150,190,0.32)');
      rg.addColorStop(1, 'rgba(255,255,255,0.68)');
      ctx.strokeStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, R - ctx.lineWidth * 0.25, 0, TAU);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(cx - R * 0.44, cy - R * 0.42);
      ctx.rotate(-0.68);
      const sg = ctx.createRadialGradient(0, 0, R * 0.02, 0, 0, R * 0.34);
      sg.addColorStop(0, 'rgba(255,255,255,0.84)');
      sg.addColorStop(0.55, 'rgba(255,255,255,0.34)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 0.13, R * 0.34, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath();
      ctx.ellipse(cx - R * 0.62, cy - R * 0.06, R * 0.045, R * 0.09, -0.5, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = Math.max(2, R * 0.03);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.86, 0.5, 1.25);
      ctx.stroke();
      ctx.restore();

      // ---------- pedestal base ----------
      const by = cy + R * 0.78;
      const bw = R * 0.62;
      const bh = R * 0.58;
      const wood = ctx.createLinearGradient(cx - bw * 1.32, 0, cx + bw * 1.32, 0);
      wood.addColorStop(0, '#6a3d1e');
      wood.addColorStop(0.3, '#b9773f');
      wood.addColorStop(0.55, '#d99e62');
      wood.addColorStop(0.8, '#8a5427');
      wood.addColorStop(1, '#57301a');
      ctx.fillStyle = wood;
      ctx.beginPath();
      ctx.moveTo(cx - bw * 0.94, by);
      ctx.quadraticCurveTo(cx - bw * 1.06, by + R * 0.06, cx - bw * 1.1, by + R * 0.13);
      ctx.lineTo(cx - bw * 1.28, by + bh - R * 0.06);
      ctx.quadraticCurveTo(cx - bw * 1.34, by + bh, cx - bw * 1.1, by + bh);
      ctx.lineTo(cx + bw * 1.1, by + bh);
      ctx.quadraticCurveTo(cx + bw * 1.34, by + bh, cx + bw * 1.28, by + bh - R * 0.06);
      ctx.lineTo(cx + bw * 1.1, by + R * 0.13);
      ctx.quadraticCurveTo(cx + bw * 1.06, by + R * 0.06, cx + bw * 0.94, by);
      ctx.closePath();
      ctx.fill();
      // collar
      const lip = ctx.createLinearGradient(cx - bw, 0, cx + bw, 0);
      lip.addColorStop(0, '#8a5a2c');
      lip.addColorStop(0.4, '#e3ae72');
      lip.addColorStop(0.7, '#b87a41');
      lip.addColorStop(1, '#6a3d1e');
      ctx.fillStyle = lip;
      ctx.beginPath();
      ctx.ellipse(cx, by, bw * 0.97, R * 0.095, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,20,8,0.45)';
      ctx.lineWidth = Math.max(1.5, R * 0.028);
      ctx.beginPath();
      ctx.ellipse(cx, by, bw * 0.88, R * 0.075, 0, 0.1, Math.PI - 0.1);
      ctx.stroke();
      // bottom trim
      ctx.fillStyle = 'rgba(40,20,8,0.35)';
      ctx.beginPath();
      ctx.ellipse(cx, by + bh + R * 0.03, bw * 1.16, R * 0.07, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = wood;
      roundRectPath(ctx, cx - bw * 1.18, by + bh - R * 0.075, bw * 2.36, R * 0.105, R * 0.045);
      ctx.fill();
      // plaque
      const pw = bw * 0.92;
      const phh = R * 0.14;
      const py = by + bh * 0.42;
      roundRectPath(ctx, cx - pw / 2, py, pw, phh, phh * 0.45);
      const pg = ctx.createLinearGradient(0, py, 0, py + phh);
      pg.addColorStop(0, '#fff0b8');
      pg.addColorStop(1, '#c8963f');
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,40,10,0.5)';
      ctx.lineWidth = Math.max(1, R * 0.011);
      ctx.stroke();
      ctx.fillStyle = 'rgba(70,40,10,0.74)';
      ctx.font = `700 ${Math.max(8, R * 0.075)}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WINTER', cx, py + phh * 0.55);

      particles.draw(ctx);
      ctx.globalAlpha = 1;

      // ---------- theme chip ----------
      const fs = clamp(base * 0.042, 11, 16);
      ctx.font = `700 ${fs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      const label = th.name;
      const tw = ctx.measureText(label).width;
      const ch = fs * 2.1;
      const sw = fs * 0.86;
      const cw = sw + tw + fs * 2.3;
      const pad = clamp(base * 0.035, 10, 18);
      const x0 = w - pad - cw;
      const y0 = pad;
      ctx.save();
      roundRectPath(ctx, x0, y0, cw, ch, ch / 2);
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.72)';
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.18)' : 'rgba(30,30,60,0.12)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      const sg2 = ctx.createLinearGradient(x0 + fs * 0.6, y0 + ch / 2 - sw / 2, x0 + fs * 0.6 + sw, y0 + ch / 2 + sw / 2);
      sg2.addColorStop(0, th.sky[1]);
      sg2.addColorStop(1, th.glow);
      ctx.fillStyle = sg2;
      ctx.beginPath();
      ctx.arc(x0 + fs * 0.62 + sw / 2, y0 + ch / 2, sw / 2, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = pal.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x0 + fs * 0.62 + sw + fs * 0.38, y0 + ch / 2 + 1);
      ctx.textAlign = 'center';
      ctx.fillText('›', x0 + cw - fs * 0.82, y0 + ch / 2);
      ctx.restore();
    }

    api.onFrame((dt, t) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      update(dt, t);
      draw(t);
    });

    scoreNow();
    api.hint('Drag to shake the snow — tap to change the scene');
    api.setProgress(null);

    return {
      destroy() {
        pointer.onDown = undefined;
        pointer.onMove = undefined;
        pointer.onUp = undefined;
        particles.clear();
      },
    };
  },
};

export default game;

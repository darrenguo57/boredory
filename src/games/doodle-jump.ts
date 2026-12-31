import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, seeded, TAU, easeOutCubic, roundRectPath } from '../lib/math';
import { Particles } from '../lib/particles';

type RGB = [number, number, number];
const hexRgb = (hex: string): RGB => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mixRgb = (a: RGB, b: RGB, k: number): RGB => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const css = (c: RGB, a = 1): string => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const smooth = (t: number) => {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
};
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

type PlatType = 'start' | 'normal' | 'moving' | 'crumble' | 'spring';

interface Plat {
  x: number;
  y: number;
  w: number;
  type: PlatType;
  vx: number;
  dead: boolean;
  fallT: number;
  fallVy: number;
  fallRot: number;
  springT: number;
  hitT: number;
}

interface SkyPal {
  top: RGB;
  bot: RGB;
  sun: RGB;
  sunGlow: RGB;
  cloud: RGB;
  star: number;
}

const SKY_DAY: SkyPal = {
  top: hexRgb('#3d9df2'),
  bot: hexRgb('#c9f2ff'),
  sun: hexRgb('#fff6c4'),
  sunGlow: hexRgb('#ffe27a'),
  cloud: hexRgb('#ffffff'),
  star: 0,
};
const SKY_DUSK: SkyPal = {
  top: hexRgb('#3b2f86'),
  bot: hexRgb('#ff9d72'),
  sun: hexRgb('#ffd7a1'),
  sunGlow: hexRgb('#ff8a4c'),
  cloud: hexRgb('#ffd2b8'),
  star: 0.2,
};
const SKY_NIGHT: SkyPal = {
  top: hexRgb('#050a26'),
  bot: hexRgb('#2a3282'),
  sun: hexRgb('#eef3ff'),
  sunGlow: hexRgb('#8aa6ff'),
  cloud: hexRgb('#8e9ae0'),
  star: 1,
};

function lerpSky(a: SkyPal, b: SkyPal, k: number): SkyPal {
  return {
    top: mixRgb(a.top, b.top, k),
    bot: mixRgb(a.bot, b.bot, k),
    sun: mixRgb(a.sun, b.sun, k),
    sunGlow: mixRgb(a.sunGlow, b.sunGlow, k),
    cloud: mixRgb(a.cloud, b.cloud, k),
    star: lerp(a.star, b.star, k),
  };
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;
    const parts = new Particles(240);

    /* ------------------------------ layout ------------------------------ */
    let lw = 0;
    let lh = 0;
    let bodyR = 18;
    let platH = 14;
    let platW = 110;
    let grav = 1200;
    let jumpV = 500;
    let springV = 800;
    let moveSpeed = 400;
    let gapMin = 50;
    let gapMax = 76;
    let unitM = 90;

    /* ------------------------------- state ------------------------------- */
    type St = 'play' | 'dead';
    let state: St = 'play';
    let best = storage.get<number>('doodle-jump:best', 0);
    let newBest = false;
    let plats: Plat[] = [];
    let nextY = 0;
    let genCount = 0;
    let camY = 0;
    let startY = 0;
    let maxUp = 0;
    let score = 0;
    let time = 0;
    let deadT = 0;
    let shake = 0;
    let dragDir = 0;
    const player = { x: 0, y: 0, vx: 0, vy: 0, squash: 0, face: 1 };

    const rnd = seeded(20261226);
    const stars: { x: number; y: number; r: number; p: number }[] = [];
    const clouds: { x: number; y: number; s: number; sp: number }[] = [];
    const motes: { x: number; y: number; r: number; p: number }[] = [];
    for (let i = 0; i < 48; i++) stars.push({ x: rnd(), y: rnd(), r: 0.7 + rnd() * 1.6, p: rnd() * TAU });
    for (let i = 0; i < 6; i++) clouds.push({ x: rnd(), y: rnd(), s: 0.65 + rnd() * 0.7, sp: 0.7 + rnd() * 0.6 });
    for (let i = 0; i < 16; i++) motes.push({ x: rnd(), y: rnd(), r: 0.5 + rnd() * 1.3, p: rnd() * TAU });

    function computeLayout(w: number, h: number) {
      lw = w;
      lh = h;
      const m = Math.min(w, h);
      bodyR = clamp(m * 0.052, 12, 27);
      platH = clamp(h * 0.032, 11, 19);
      platW = clamp(w * 0.21, 62, 150);
      grav = 2.4 * h;
      // jump apex ≈ 0.235h — comfortably clears the tallest platform gap
      jumpV = Math.sqrt(2 * grav * h * 0.235);
      springV = jumpV * 1.62;
      moveSpeed = w * 0.46;
      gapMin = h * 0.09;
      gapMax = h * 0.132;
      unitM = h * 0.19;
    }

    function makePlat(x: number, y: number, w: number, type: PlatType): Plat {
      return {
        x,
        y,
        w,
        type,
        vx: type === 'moving' ? (Math.random() < 0.5 ? -1 : 1) * lw * rand(0.13, 0.19) : 0,
        dead: false,
        fallT: 0,
        fallVy: 0,
        fallRot: 0,
        springT: 0,
        hitT: 0,
      };
    }

    function spawnNext() {
      genCount++;
      const w = platW;
      if (genCount <= 4) {
        // deterministic opening platforms near the centre
        const det: { dx: number; gap: number; t: PlatType }[] = [
          { dx: 0.05, gap: 0.13, t: 'normal' },
          { dx: -0.07, gap: 0.14, t: 'normal' },
          { dx: 0.06, gap: 0.125, t: 'normal' },
          { dx: -0.045, gap: 0.135, t: 'moving' },
        ];
        const d = det[genCount - 1];
        nextY -= d.gap * lh;
        const x = clamp(lw / 2 + d.dx * lw, w / 2 + 8, lw - w / 2 - 8);
        plats.push(makePlat(x, nextY, w, d.t));
        return;
      }
      const climb = clamp((startY - nextY) / (lh * 14), 0, 1);
      const gap = lerp(gapMin, gapMax, 0.3 + 0.7 * Math.min(1, genCount / 7)) * rand(0.88, 1);
      nextY -= gap;
      let type: PlatType = 'normal';
      let pw = w;
      const roll = Math.random();
      const pSpring = lerp(0.08, 0.16, climb);
      const pCrumble = lerp(0.08, 0.24, climb);
      const pMoving = lerp(0.08, 0.2, climb);
      if (roll < pSpring) type = 'spring';
      else if (roll < pSpring + pCrumble) {
        type = 'crumble';
        pw = w * 0.94;
      } else if (roll < pSpring + pCrumble + pMoving) {
        type = 'moving';
        pw = w * 0.96;
      }
      const prev = plats[plats.length - 1];
      // keep horizontal hops reachable — wider gaps at altitude left the player stranded
      const reach = lw * 0.3;
      let x = prev ? prev.x + rand(-reach, reach) : lw / 2;
      x = clamp(x, pw / 2 + 6, lw - pw / 2 - 6);
      plats.push(makePlat(x, nextY, pw, type));
    }

    function ensurePlatforms() {
      let guard = 0;
      while ((!plats.length || plats[plats.length - 1].y > camY - lh * 0.3) && guard++ < 12) spawnNext();
    }

    function startRun() {
      const w = lw;
      const h = lh;
      plats = [];
      genCount = 0;
      startY = h * 0.76;
      nextY = startY;
      camY = 0;
      maxUp = 0;
      score = 0;
      newBest = false;
      deadT = 0;
      shake = 0;
      dragDir = 0;
      const sw = clamp(w * 0.72, 170, 600);
      plats.push(makePlat(w / 2, startY, sw, 'start'));
      ensurePlatforms();
      player.x = w / 2;
      player.y = startY - bodyR;
      player.vx = 0;
      player.vy = -jumpV;
      player.squash = 0.6;
      player.face = 1;
      state = 'play';
      parts.clear();
      api.setProgress(null);
      api.setScore('Height (m)', 0, best || undefined);
    }

    function land(p: Plat) {
      const isSpring = p.type === 'spring';
      player.vy = -(isSpring ? springV : jumpV);
      player.squash = isSpring ? 1 : 0.85;
      p.hitT = 1;
      const px = player.x;
      const py = p.y;
      if (isSpring) {
        p.springT = 1;
        api.feel.hitStop(0.045);
        api.feel.haptic(14);
        audio.play('boing', { pitch: 1.45, gain: 0.24 });
        audio.play('drop', { pitch: 1.4, gain: 0.12 });
        parts.burst(px, py - platH, {
          count: api.reducedMotion ? 5 : 12,
          colors: ['#ffe066', '#ffd60a', '#ffffff', '#a8ffb9'],
          speed: 230,
          angle: -Math.PI / 2,
          spread: 1.7,
          life: 0.55,
          size: 3.6,
          gravity: 320,
          shape: 'spark',
        });
      } else {
        audio.play('boing', {
          pitch: p.type === 'crumble' ? 0.72 : p.type === 'moving' ? 1.1 : p.type === 'start' ? 0.9 : 0.95 + rand(-0.05, 0.05),
          gain: 0.15,
        });
        parts.burst(px, py, {
          count: api.reducedMotion ? 3 : 6,
          colors: ['rgba(255,255,255,0.85)', p.type === 'crumble' ? '#f0c27a' : '#9df5b3'],
          speed: 110,
          angle: -Math.PI / 2,
          spread: 2.6,
          life: 0.38,
          size: 3.2,
          gravity: 170,
          drag: 0.94,
        });
      }
      if (p.type === 'crumble' && !p.dead) {
        p.dead = true;
        p.fallVy = 20;
        audio.play('crack', { pitch: 1.2, gain: 0.2 });
        if (!api.reducedMotion) shake = Math.max(shake, 0.25);
        parts.burst(px, py, {
          count: api.reducedMotion ? 4 : 10,
          colors: ['#e8b36a', '#c98a3f', '#f6d7a4'],
          speed: 150,
          angle: -Math.PI / 2,
          spread: 2.4,
          life: 0.55,
          size: 4.2,
          gravity: 520,
          shape: 'square',
        });
      }
    }

    function die() {
      if (state !== 'play') return;
      state = 'dead';
      deadT = 0;
      audio.play('thud', { pitch: 0.9, gain: 0.26 });
      audio.play('error', { pitch: 0.75, gain: 0.08 });
      if (score > best) {
        best = score;
        newBest = true;
        storage.set('doodle-jump:best', best);
      }
      api.setScore('Height (m)', score, best || undefined);
    }

    /* ------------------------------- input ------------------------------- */
    pointer.onDown = (p) => {
      if (state === 'dead') {
        if (deadT > 0.3) startRun();
        return;
      }
      dragDir = p.x < lw * 0.5 ? -1 : 1;
    };
    pointer.onMove = (p) => {
      if (!p.down || state !== 'play') return;
      dragDir = p.x < lw * 0.5 ? -1 : 1;
    };
    pointer.onUp = () => {
      dragDir = 0;
    };

    /* ------------------------------ drawing ------------------------------ */
    function currentSky(): SkyPal {
      const alt = clamp(maxUp / (lh * 22), 0, 1);
      const k1 = smooth(alt / 0.5);
      const k2 = smooth((alt - 0.45) / 0.55);
      return lerpSky(lerpSky(SKY_DAY, SKY_DUSK, k1), SKY_NIGHT, k2);
    }

    function drawSky(S: SkyPal, w: number, h: number) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, css(S.top));
      sky.addColorStop(1, css(S.bot));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // stars at high altitude
      if (S.star > 0.04) {
        for (const s of stars) {
          const tw = 0.55 + 0.45 * Math.sin(time * 2 + s.p);
          ctx.fillStyle = `rgba(255,255,255,${clamp(S.star * tw, 0, 1) * 0.9})`;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, TAU);
          ctx.fill();
        }
      }

      // sun / moon
      const sunX = w * 0.8;
      const sunY = h * 0.18;
      const sunR = Math.max(16, Math.min(w, h) * 0.07);
      const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 4);
      glow.addColorStop(0, css(S.sunGlow, 0.5));
      glow.addColorStop(1, css(S.sunGlow, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = css(S.sun);
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, TAU);
      ctx.fill();

      // parallax clouds drifting down as the camera climbs
      const span = h + 260;
      for (const c of clouds) {
        const sy = (((c.y * span - camY * 0.16 * (0.6 + c.sp * 0.5)) % span) + span) % span - 130;
        const sx = ((c.x * (w + 240) + time * 9 * c.sp) % (w + 240)) - 120;
        const s = c.s * Math.min(w, h) * 0.115;
        ctx.fillStyle = css(S.cloud, 0.78);
        ctx.beginPath();
        ctx.arc(sx, sy, s * 0.6, 0, TAU);
        ctx.arc(sx + s * 0.62, sy - s * 0.2, s * 0.5, 0, TAU);
        ctx.arc(sx + s * 1.22, sy + s * 0.04, s * 0.56, 0, TAU);
        ctx.arc(sx + s * 0.62, sy + s * 0.2, s * 0.64, 0, TAU);
        ctx.fill();
      }

      // floating motes
      for (const m of motes) {
        const sy = (((m.y * span - (camY * 0.55 + time * 14)) % span) + span) % span - 60;
        const sx = ((m.x * w + Math.sin(time * 0.9 + m.p) * 18) % w + w) % w;
        ctx.fillStyle = `rgba(255,255,255,${0.14 + 0.1 * Math.sin(time * 2 + m.p)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, m.r, 0, TAU);
        ctx.fill();
      }
    }

    function drawPlat(p: Plat, sy: number) {
      const w = p.w;
      const h = platH * (p.type === 'start' ? 1.15 : 1);
      const x = p.x - w / 2;
      const alpha = p.dead ? clamp(1 - p.fallT / 1.1, 0, 1) : 1;
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.dead) {
        ctx.translate(p.x, sy);
        ctx.rotate(p.fallRot);
        ctx.translate(-p.x, -sy);
      }

      // soft shadow underneath
      ctx.fillStyle = 'rgba(0,0,0,0.13)';
      ctx.beginPath();
      ctx.ellipse(p.x, sy + h + 4, w * 0.44, 4.5, 0, 0, TAU);
      ctx.fill();

      // spring coil sits on top of the slab
      if (p.type === 'spring') {
        const ext = p.springT;
        const coilH = h * (1.45 + ext * 1.5);
        const coilW = w * 0.24;
        const baseY = sy;
        const topY = sy - coilH;
        ctx.strokeStyle = '#ffb020';
        ctx.lineWidth = Math.max(2, h * 0.2);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const zig = 3;
        for (let i = 0; i <= zig * 2; i++) {
          const yy = baseY - (coilH * i) / (zig * 2);
          const xx = p.x + (i % 2 === 0 ? -coilW : coilW) * (i === 0 || i === zig * 2 ? 0.7 : 1);
          if (i === 0) ctx.moveTo(xx, yy);
          else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
        // top cap
        ctx.fillStyle = '#ffd60a';
        roundRectPath(ctx, p.x - w * 0.3, topY - h * 0.55, w * 0.6, h * 0.62, h * 0.3);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        roundRectPath(ctx, p.x - w * 0.24, topY - h * 0.45, w * 0.48, h * 0.2, h * 0.1);
        ctx.fill();
      }

      // slab
      const pal: Record<PlatType, [string, string, string]> = {
        start: ['#7af58c', '#30d158', '#1b8f3c'],
        normal: ['#6cf07f', '#2fcc55', '#1a8c3b'],
        moving: ['#8fe3ff', '#36b5f5', '#1671b8'],
        crumble: ['#f6d39b', '#d79a4c', '#9a6426'],
        spring: ['#6cf07f', '#2fcc55', '#1a8c3b'],
      };
      const c = pal[p.type];
      const grad = ctx.createLinearGradient(0, sy, 0, sy + h);
      grad.addColorStop(0, c[0]);
      grad.addColorStop(0.45, c[1]);
      grad.addColorStop(1, c[2]);
      ctx.fillStyle = grad;
      roundRectPath(ctx, x, sy, w, h, h * 0.5);
      ctx.fill();

      // top gloss
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      roundRectPath(ctx, x + w * 0.06, sy + h * 0.12, w * 0.88, h * 0.26, h * 0.13);
      ctx.fill();

      // bounce glow
      if (p.hitT > 0.02) {
        ctx.strokeStyle = `rgba(255,255,255,${p.hitT * 0.85})`;
        ctx.lineWidth = 2.5;
        roundRectPath(ctx, x - 2, sy - 2, w + 4, h + 4, h * 0.5 + 2);
        ctx.stroke();
      }

      if (p.type === 'moving') {
        // little direction chevrons
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        const d = p.vx >= 0 ? 1 : -1;
        const cx = p.x;
        const cy = sy + h * 0.56;
        const s = h * 0.28;
        for (const off of [-0.28, 0.28]) {
          ctx.beginPath();
          ctx.moveTo(cx + off * w * 0.5 - s * d, cy - s);
          ctx.lineTo(cx + off * w * 0.5 + s * d, cy);
          ctx.lineTo(cx + off * w * 0.5 - s * d, cy + s);
          ctx.strokeStyle = 'rgba(255,255,255,0.8)';
          ctx.lineWidth = Math.max(1.6, h * 0.14);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
        }
      } else if (p.type === 'crumble') {
        // cracks
        ctx.strokeStyle = 'rgba(110,66,22,0.65)';
        ctx.lineWidth = Math.max(1.2, h * 0.11);
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const cx = x + w * (0.26 + i * 0.24);
          ctx.moveTo(cx, sy + h * 0.12);
          ctx.lineTo(cx + h * 0.24, sy + h * 0.42);
          ctx.lineTo(cx - h * 0.16, sy + h * 0.68);
          ctx.lineTo(cx + h * 0.1, sy + h * 0.9);
        }
        ctx.stroke();
      } else if (p.type === 'start') {
        // grass tufts on the wide starting pad
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(x + w * (0.12 + i * 0.19), sy + h * 0.36, h * 0.1, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    function drawPlayer() {
      const x = player.x;
      const y = player.y - camY;
      const r = bodyR;
      const sq = clamp(player.squash, 0, 1);
      const lift = clamp(-player.vy / jumpV, -1, 1);
      const sy = 1 - 0.3 * sq + 0.13 * lift;
      const sx = 1 + 0.26 * sq - 0.11 * lift;
      const blink = state === 'play' && Math.sin(time * 1.35 + 0.6) > 0.975;
      const face = player.face;

      // shadow blob under the hopper (in the air it shrinks)
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.beginPath();
      ctx.ellipse(x, y + r * (1.05 + 0.12 * sq), r * 0.6, r * 0.16, 0, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.translate(x, y + r * 0.82);
      ctx.scale(sx, sy);
      ctx.translate(0, -r * 0.82);

      // feet
      ctx.fillStyle = '#166f31';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * r * 0.42 + lift * 0, r * 0.9, r * 0.28, r * 0.17, s * 0.25, 0, TAU);
        ctx.fill();
      }

      // body
      const g = ctx.createRadialGradient(-r * 0.32, -r * 0.38, r * 0.12, 0, 0, r * 1.12);
      g.addColorStop(0, '#e6ffd0');
      g.addColorStop(0.35, '#8cf58f');
      g.addColorStop(0.75, '#30d158');
      g.addColorStop(1, '#158a38');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.02, r, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(12,86,38,0.4)';
      ctx.lineWidth = Math.max(1.2, r * 0.075);
      ctx.stroke();

      // belly highlight
      ctx.fillStyle = 'rgba(240,255,230,0.6)';
      ctx.beginPath();
      ctx.ellipse(face * r * 0.1, r * 0.36, r * 0.46, r * 0.3, 0, 0, TAU);
      ctx.fill();

      // sprout leaf on top
      const sway = Math.sin(time * 6 + player.x * 0.02) * 0.16 + lift * 0.22;
      ctx.save();
      ctx.translate(r * 0.04, -r * 0.96);
      ctx.rotate(sway);
      ctx.fillStyle = '#27a34a';
      ctx.beginPath();
      ctx.ellipse(r * 0.2, -r * 0.16, r * 0.3, r * 0.15, -0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#5fe37b';
      ctx.beginPath();
      ctx.ellipse(-r * 0.16, -r * 0.2, r * 0.26, r * 0.13, 0.55, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#187f38';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r * 0.26);
      ctx.stroke();
      ctx.restore();

      // cheeks
      ctx.fillStyle = 'rgba(255,120,120,0.32)';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * r * 0.56 + face * r * 0.12, r * 0.14, r * 0.17, 0, TAU);
        ctx.fill();
      }

      // eyes
      for (const s of [-1, 1]) {
        const ex = s * r * 0.32 + face * r * 0.14;
        const ey = -r * 0.14;
        if (sq > 0.55 || blink) {
          ctx.strokeStyle = '#0f4a22';
          ctx.lineWidth = Math.max(1.4, r * 0.09);
          ctx.lineCap = 'round';
          ctx.beginPath();
          if (sq > 0.55) {
            // happy squeezed eyes
            ctx.moveTo(ex - r * 0.14, ey + r * 0.05);
            ctx.lineTo(ex, ey - r * 0.08);
            ctx.lineTo(ex + r * 0.14, ey + r * 0.05);
          } else {
            ctx.moveTo(ex - r * 0.13, ey);
            ctx.lineTo(ex + r * 0.13, ey);
          }
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex, ey, r * 0.21, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#0d2f18';
          ctx.beginPath();
          ctx.arc(ex + face * r * 0.07, ey + r * 0.02, r * 0.115, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.95)';
          ctx.beginPath();
          ctx.arc(ex + face * r * 0.1, ey - r * 0.03, r * 0.045, 0, TAU);
          ctx.fill();
        }
      }

      // mouth
      ctx.strokeStyle = '#0f4a22';
      ctx.lineWidth = Math.max(1.4, r * 0.085);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (sq > 0.55) {
        ctx.arc(face * r * 0.14, r * 0.13, r * 0.2, 0.15, Math.PI - 0.15);
      } else {
        ctx.arc(face * r * 0.14, r * 0.1, r * 0.16, 0.2, Math.PI - 0.2);
      }
      ctx.stroke();

      ctx.restore();
    }

    function drawOverlay(w: number, h: number) {
      if (state !== 'dead' || deadT < 0.18) return;
      const k = easeOutCubic(clamp((deadT - 0.18) / 0.32, 0, 1));
      ctx.fillStyle = `rgba(5,12,30,${0.46 * k})`;
      ctx.fillRect(0, 0, w, h);

      const pw = Math.min(w * 0.8, 380);
      const ph = Math.min(h * 0.56, 250);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2 - (1 - k) * 16;
      const u = Math.min(pw, ph);
      ctx.save();
      ctx.globalAlpha = k;

      roundRectPath(ctx, px, py, pw, ph, Math.min(26, ph * 0.14));
      ctx.fillStyle = 'rgba(10,22,40,0.93)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(48,209,88,0.2)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(150,245,175,0.6)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const cx = w / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#7bf58f';
      ctx.font = `800 ${Math.max(14, u * 0.12)}px ${FONT}`;
      ctx.fillText('YOU FELL', cx, py + ph * 0.2);

      ctx.fillStyle = '#f4fff6';
      ctx.font = `800 ${Math.max(24, u * 0.24)}px ${FONT}`;
      ctx.fillText(`${score} m`, cx, py + ph * 0.45);

      ctx.fillStyle = newBest ? '#ffd166' : 'rgba(205,235,215,0.8)';
      ctx.font = `600 ${Math.max(11, u * 0.078)}px ${FONT}`;
      ctx.fillText(newBest ? '★ New best height!' : `Best ${best} m`, cx, py + ph * 0.63);

      const blink = 0.6 + 0.4 * Math.sin(time * 4.4);
      ctx.fillStyle = `rgba(240,255,245,${blink})`;
      ctx.font = `700 ${Math.max(12, u * 0.085)}px ${FONT}`;
      ctx.fillText('Tap to restart', cx, py + ph * 0.8);

      ctx.fillStyle = 'rgba(205,235,215,0.55)';
      ctx.font = `600 ${Math.max(10, u * 0.062)}px ${FONT}`;
      ctx.fillText('or press Space', cx, py + ph * 0.915);
      ctx.restore();
    }

    /* -------------------------------- frame ------------------------------- */
    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== lw || h !== lh) {
        computeLayout(w, h);
        startRun();
      }

      /* ------------------------------ update ------------------------------ */
      if (state === 'play') {
        const kd = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        const dir = kd !== 0 ? kd : dragDir;
        player.vx = lerp(player.vx, dir * moveSpeed, 1 - Math.exp(-dt * 16));
        player.x = clamp(player.x + player.vx * dt, bodyR * 0.8, lw - bodyR * 0.8);
        if (dir !== 0) player.face = dir;

        const prevBottom = player.y + bodyR;
        player.vy = Math.min(player.vy + grav * dt, 1.7 * lh);
        player.y += player.vy * dt;
        const bottom = player.y + bodyR;

        if (player.vy > 0) {
          for (const p of plats) {
            if (p.dead) continue;
            // the spring cap sits above the slab, so land on the cap
            const top = p.y - (p.type === 'spring' ? platH * 1.45 : 0);
            if (prevBottom <= top + 3 && bottom >= top && Math.abs(player.x - p.x) <= p.w / 2 + bodyR * 0.6) {
              player.y = top - bodyR;
              land(p);
              break;
            }
          }
        }

        // recover from the landing squash
        if (player.squash > 0) player.squash = Math.max(0, player.squash - dt * 5.5);

        // camera only ever climbs
        const targetCam = player.y - lh * 0.46;
        if (targetCam < camY) camY = lerp(camY, targetCam, 1 - Math.exp(-dt * 13));
        ensurePlatforms();

        // moving + crumbling + spring animation
        for (const p of plats) {
          if (p.hitT > 0) p.hitT = Math.max(0, p.hitT - dt * 4.5);
          if (p.springT > 0) p.springT = Math.max(0, p.springT - dt * 2.8);
          if (p.type === 'moving' && !p.dead) {
            p.x += p.vx * dt;
            const lo = p.w / 2 + 6;
            const hi = lw - p.w / 2 - 6;
            if (p.x < lo) {
              p.x = lo;
              p.vx = Math.abs(p.vx);
            } else if (p.x > hi) {
              p.x = hi;
              p.vx = -Math.abs(p.vx);
            }
          }
          if (p.dead) {
            p.fallT += dt;
            p.fallVy += grav * 0.65 * dt;
            p.y += p.fallVy * dt;
            p.fallRot += dt * 2.4 * (p.vx >= 0 ? 1 : -1);
          }
        }

        // prune platforms that scrolled far below the screen
        if (plats.length > 40) {
          plats = plats.filter((p) => p.y < camY + lh + 140);
        }

        // height score
        const up = Math.max(0, startY - player.y);
        if (up > maxUp) maxUp = up;
        const m = Math.floor(maxUp / unitM);
        if (m !== score) {
          score = m;
          api.setScore('Height (m)', score, best || undefined);
        }

        // falling off the bottom ends the run
        if (player.y - bodyR > camY + lh + bodyR * 0.6) die();
      } else {
        deadT += dt;
        if (keys.consume('Space', 'Enter') && deadT > 0.3) startRun();
        // keep moving platforms drifting while the game-over card is up
        for (const p of plats) {
          if (p.type === 'moving' && !p.dead) p.x += p.vx * dt * 0.6;
          if (p.dead) {
            p.fallT += dt;
            p.fallVy += grav * 0.65 * dt;
            p.y += p.fallVy * dt;
          }
        }
      }
      if (shake > 0) shake = Math.max(0, shake - dt * 2.6);
      parts.update(dt);

      /* ------------------------------- draw ------------------------------ */
      const S = currentSky();
      drawSky(S, w, h);

      const shx = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 8 * shake : 0;
      const shy = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 8 * shake : 0;
      ctx.save();
      ctx.translate(shx, shy);

      // platforms
      for (const p of plats) {
        const sy = p.y - camY;
        if (sy < -platH * 5 || sy > lh + 80) continue;
        drawPlat(p, sy);
      }
      if (state === 'play') drawPlayer();
      parts.draw(ctx);
      ctx.restore();

      drawOverlay(w, h);
    });

    api.hint('← → or A / D to steer — on mobile tap the left or right half');
    return {
      destroy() {
        parts.clear();
      },
    };
  },
};

export default game;

import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, seeded, TAU, easeOutCubic, roundRectPath } from '../lib/math';
import { Particles } from '../lib/particles';

type RGB = [number, number, number];

const hexRgb = (hex: string): RGB => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: RGB, b: RGB, k: number): RGB => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const css = (c: RGB, a = 1): string => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

interface Phase {
  skyTop: RGB;
  skyBot: RGB;
  sun: RGB;
  sunGlow: RGB;
  sunY: number;
  sunScale: number;
  hillFar: RGB;
  hillNear: RGB;
  cloud: RGB;
  cloudAlpha: number;
  pipeA: RGB;
  pipeB: RGB;
  pipeCap: RGB;
  groundA: RGB;
  groundB: RGB;
  groundEdge: RGB;
  star: number;
}

const PHASES: Phase[] = [
  {
    // bright day
    skyTop: hexRgb('#3fa9f5'),
    skyBot: hexRgb('#c9f1ff'),
    sun: hexRgb('#fff3b0'),
    sunGlow: hexRgb('#ffe066'),
    sunY: 0.22,
    sunScale: 1,
    hillFar: hexRgb('#8fdcc6'),
    hillNear: hexRgb('#4fc19b'),
    cloud: hexRgb('#ffffff'),
    cloudAlpha: 0.94,
    pipeA: hexRgb('#2fd0bd'),
    pipeB: hexRgb('#0e8792'),
    pipeCap: hexRgb('#9bf7e8'),
    groundA: hexRgb('#66d987'),
    groundB: hexRgb('#2f9a58'),
    groundEdge: hexRgb('#b4f5a6'),
    star: 0,
  },
  {
    // sunset
    skyTop: hexRgb('#3b2a78'),
    skyBot: hexRgb('#ff9b62'),
    sun: hexRgb('#ffd29a'),
    sunGlow: hexRgb('#ff8a4c'),
    sunY: 0.4,
    sunScale: 1.28,
    hillFar: hexRgb('#9a5aa8'),
    hillNear: hexRgb('#5c3487'),
    cloud: hexRgb('#ffd0b0'),
    cloudAlpha: 0.86,
    pipeA: hexRgb('#e0699b'),
    pipeB: hexRgb('#8c2f74'),
    pipeCap: hexRgb('#ffc09a'),
    groundA: hexRgb('#cc6c5a'),
    groundB: hexRgb('#7d3a52'),
    groundEdge: hexRgb('#ffbe92'),
    star: 0.12,
  },
  {
    // starry night
    skyTop: hexRgb('#040822'),
    skyBot: hexRgb('#242c72'),
    sun: hexRgb('#eaf1ff'),
    sunGlow: hexRgb('#8aa8ff'),
    sunY: 0.2,
    sunScale: 0.84,
    hillFar: hexRgb('#2c317c'),
    hillNear: hexRgb('#1a1c54'),
    cloud: hexRgb('#7f8cd6'),
    cloudAlpha: 0.42,
    pipeA: hexRgb('#5a6be0'),
    pipeB: hexRgb('#262e86'),
    pipeCap: hexRgb('#a9bcff'),
    groundA: hexRgb('#3e42a0'),
    groundB: hexRgb('#1d1f5e'),
    groundEdge: hexRgb('#8b97ff'),
    star: 1,
  },
];

function lerpPhase(a: Phase, b: Phase, k: number): Phase {
  return {
    skyTop: mix(a.skyTop, b.skyTop, k),
    skyBot: mix(a.skyBot, b.skyBot, k),
    sun: mix(a.sun, b.sun, k),
    sunGlow: mix(a.sunGlow, b.sunGlow, k),
    sunY: lerp(a.sunY, b.sunY, k),
    sunScale: lerp(a.sunScale, b.sunScale, k),
    hillFar: mix(a.hillFar, b.hillFar, k),
    hillNear: mix(a.hillNear, b.hillNear, k),
    cloud: mix(a.cloud, b.cloud, k),
    cloudAlpha: lerp(a.cloudAlpha, b.cloudAlpha, k),
    pipeA: mix(a.pipeA, b.pipeA, k),
    pipeB: mix(a.pipeB, b.pipeB, k),
    pipeCap: mix(a.pipeCap, b.pipeCap, k),
    groundA: mix(a.groundA, b.groundA, k),
    groundB: mix(a.groundB, b.groundB, k),
    groundEdge: mix(a.groundEdge, b.groundEdge, k),
    star: lerp(a.star, b.star, k),
  };
}

const CYCLE = 13; // seconds each time-of-day holds

interface Pipe {
  x: number;
  gapY: number;
  gapH: number;
  passed: boolean;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;
    const parts = new Particles(200);

    /* ------------------------------ layout ------------------------------ */
    let lw = 0;
    let lh = 0;
    let groundH = 52;
    let groundY = 444;
    let birdX = 288;
    let birdR = 26;
    let speed = 298;
    let pipeW = 70;
    let spacing = 460;

    /* ------------------------------ decor ------------------------------- */
    const stars: { x: number; y: number; r: number; p: number }[] = [];
    const clouds: { x: number; y: number; s: number; p: number }[] = [];
    {
      const rnd = seeded(20261226);
      for (let i = 0; i < 46; i++) stars.push({ x: rnd(), y: rnd() * 0.6, r: 0.6 + rnd() * 1.5, p: rnd() * TAU });
      for (let i = 0; i < 5; i++) clouds.push({ x: rnd(), y: 0.1 + rnd() * 0.32, s: 0.7 + rnd() * 0.7, p: rnd() * TAU });
    }

    /* ------------------------------- state ------------------------------- */
    type St = 'ready' | 'playing' | 'dead';
    let state: St = 'ready';
    const bird = { y: 0, vy: 0, rot: 0, wing: 0, flapT: 0 };
    let pipes: Pipe[] = [];
    let score = 0;
    let best = storage.get<number>('flap-dash:best', 0);
    let newBest = false;
    let deadT = 0;
    let shake = 0;
    let flash = 0;
    let worldX = 0;
    let time = 0;
    let t0 = -1;
    const popups: { x: number; y: number; t: number }[] = [];

    function computeLayout(w: number, h: number) {
      groundH = clamp(h * 0.11, 34, 92);
      groundY = h - groundH;
      birdR = clamp(h * 0.052, 15, 36);
      birdX = w * 0.3;
      speed = clamp(h * 0.6, 170, 460);
      pipeW = clamp(Math.min(w, h) * 0.15, 42, 92);
      spacing = clamp(Math.max(w * 0.48, h * 0.85), 240, 820);
    }

    function gapHFor(s: number) {
      return clamp(lh * 0.29, 108, 300) * clamp(1 - s * 0.006, 0.86, 1);
    }

    function ensurePipes() {
      let guard = 0;
      while (pipes.length && pipes[pipes.length - 1].x < lw + spacing && guard++ < 8) {
        const prev = pipes[pipes.length - 1];
        const gh = gapHFor(score);
        const minC = lh * 0.1 + gh * 0.5 + birdR * 0.4;
        const maxC = groundY - lh * 0.1 - gh * 0.5;
        let c = prev.gapY + rand(-0.24 * lh, 0.24 * lh);
        if (c < minC) c = minC + rand(0, 0.14 * lh);
        if (c > maxC) c = maxC - rand(0, 0.14 * lh);
        pipes.push({ x: prev.x + spacing, gapY: clamp(c, minC, maxC), gapH: gh, passed: false });
      }
    }

    function resetWorld() {
      bird.y = lh * 0.5;
      bird.vy = 0;
      bird.rot = 0;
      bird.flapT = 0;
      pipes = [{ x: lw * 0.84, gapY: lh * 0.5, gapH: gapHFor(0), passed: false }];
      ensurePipes();
      score = 0;
      newBest = false;
      deadT = 0;
      shake = 0;
      flash = 0;
      popups.length = 0;
      parts.clear();
      api.setScore('Score', 0, best || undefined);
    }

    function flap() {
      bird.vy = -0.92 * lh;
      bird.flapT = 1;
      audio.tone(300, 0.09, { type: 'triangle', gain: 0.09, slideTo: 500 });
      audio.noise({ freq: 1500, q: 1.1, dur: 0.08, gain: 0.08 });
      const n = api.reducedMotion ? 2 : 3;
      for (let i = 0; i < n; i++) {
        parts.spawn({
          x: birdX - birdR * 0.5,
          y: bird.y + birdR * (0.4 + i * 0.2),
          vx: -speed * rand(0.25, 0.6),
          vy: rand(40, 130),
          max: rand(0.3, 0.5),
          size: birdR * rand(0.14, 0.24),
          color: 'rgba(255,255,255,0.8)',
          gravity: 240,
          drag: 0.96,
          shape: 'circle',
        });
      }
    }

    function startRun() {
      resetWorld();
      state = 'playing';
      flap();
    }

    function onTap() {
      if (state === 'ready') startRun();
      else if (state === 'playing') flap();
      else if (deadT > 0.45) startRun();
    }

    function die() {
      if (state !== 'playing') return;
      state = 'dead';
      deadT = 0;
      shake = 1;
      flash = 1;
      api.feel.hitStop(0.09);
      api.feel.haptic(24);
      audio.play('thud', { pitch: 0.95 });
      audio.play('error', { pitch: 0.8, gain: 0.1 });
      parts.burst(birdX, bird.y, {
        count: api.reducedMotion ? 8 : 22,
        colors: ['#ffe066', '#ff9f1c', '#ffffff', '#64d2ff'],
        speed: birdR * 11,
        life: 0.7,
        size: birdR * 0.2,
        gravity: 420,
        drag: 0.95,
      });
      if (score > best) {
        best = score;
        newBest = true;
        storage.set('flap-dash:best', best);
      }
      api.setScore('Score', score, best || undefined);
    }

    pointer.onDown = () => {
      onTap();
    };

    /* ------------------------------ drawing ------------------------------ */
    function phaseAt(ct: number): Phase {
      const u = Math.max(0, ct) / CYCLE;
      const idx = Math.floor(u) % PHASES.length;
      const frac = u - Math.floor(u);
      const k = clamp((frac - 0.82) / 0.18, 0, 1);
      const s = k * k * (3 - 2 * k);
      return lerpPhase(PHASES[idx], PHASES[(idx + 1) % PHASES.length], s);
    }

    function drawSky(P: Phase, w: number, h: number) {
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, css(P.skyTop));
      sky.addColorStop(1, css(P.skyBot));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // stars (night only)
      if (P.star > 0.03) {
        for (const s of stars) {
          const tw = 0.55 + 0.45 * Math.sin(time * 2.2 + s.p);
          ctx.fillStyle = `rgba(255,255,255,${clamp(P.star * tw, 0, 1) * 0.92})`;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * groundY, s.r, 0, TAU);
          ctx.fill();
        }
      }

      // sun / moon
      const sunX = w * 0.76;
      const sunY = Math.max(h * 0.1, groundY * P.sunY);
      const sunR = Math.max(16, Math.min(w, h) * 0.078) * P.sunScale;
      const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 4.4);
      glow.addColorStop(0, css(P.sunGlow, 0.55 * (1 - P.star * 0.45)));
      glow.addColorStop(0.4, css(P.sunGlow, 0.18 * (1 - P.star * 0.45)));
      glow.addColorStop(1, css(P.sunGlow, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 4.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = css(P.sun);
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR, 0, TAU);
      ctx.fill();
      if (P.star > 0.05) {
        // eclipse the disc into a crescent moon as night falls
        ctx.fillStyle = css(mix(P.skyTop, P.skyBot, 0.3));
        ctx.beginPath();
        ctx.arc(sunX + sunR * 0.5 * P.star, sunY - sunR * 0.24 * P.star, sunR * 0.94, 0, TAU);
        ctx.fill();
      }

      // clouds
      const span = w + 280;
      for (const c of clouds) {
        const raw = c.x * span + time * 16 * c.s + worldX * 0.06 * (0.4 + c.s);
        const cx = ((raw % span) + span) % span - 140;
        const cy = groundY * c.y;
        const s = c.s * Math.min(w, h) * 0.115;
        ctx.fillStyle = css(P.cloud, P.cloudAlpha);
        ctx.beginPath();
        ctx.arc(cx, cy, s * 0.6, 0, TAU);
        ctx.arc(cx + s * 0.62, cy - s * 0.2, s * 0.5, 0, TAU);
        ctx.arc(cx + s * 1.22, cy + s * 0.04, s * 0.56, 0, TAU);
        ctx.arc(cx + s * 0.62, cy + s * 0.2, s * 0.64, 0, TAU);
        ctx.fill();
      }

      // rolling hills (two parallax layers)
      const drawHill = (col: RGB, amp: number, base: number, freq: number, scroll: number, seed: number) => {
        ctx.fillStyle = css(col);
        ctx.beginPath();
        ctx.moveTo(0, groundY + 2);
        const step = Math.max(8, w / 70);
        for (let x = 0; x <= w + step; x += step) {
          const u = (x + scroll) / freq;
          const y = groundY - base - Math.sin(u + seed) * amp - Math.sin(u * 2.3 + seed * 1.7) * amp * 0.42;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w + step, groundY + 2);
        ctx.closePath();
        ctx.fill();
      };
      drawHill(P.hillFar, h * 0.055, h * 0.1, Math.max(90, w * 0.24), worldX * 0.08 + time * 4, 0.8);
      drawHill(P.hillNear, h * 0.04, h * 0.045, Math.max(70, w * 0.16), worldX * 0.16 + time * 7, 2.6);
    }

    function drawPipe(p: Pipe, P: Phase) {
      const topH = p.gapY - p.gapH * 0.5;
      const botY = p.gapY + p.gapH * 0.5;
      if (p.x > lw + 8 || p.x + pipeW < -8) return;
      const capH = Math.max(10, pipeW * 0.36);
      const body = ctx.createLinearGradient(p.x, 0, p.x + pipeW, 0);
      body.addColorStop(0, css(P.pipeB));
      body.addColorStop(0.3, css(P.pipeA));
      body.addColorStop(0.62, css(P.pipeA));
      body.addColorStop(1, css(P.pipeB));

      // top pillar
      if (topH > 0) {
        ctx.fillStyle = body;
        ctx.fillRect(p.x, 0, pipeW, topH - capH);
        // glossy stripe
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        roundRectPath(ctx, p.x + pipeW * 0.24, 0, pipeW * 0.1, Math.max(0, topH - capH), pipeW * 0.05);
        ctx.fill();
        const cy = topH - capH;
        const capG = ctx.createLinearGradient(p.x - pipeW * 0.09, 0, p.x + pipeW * 1.09, 0);
        capG.addColorStop(0, css(P.pipeB));
        capG.addColorStop(0.32, css(P.pipeCap));
        capG.addColorStop(0.7, css(P.pipeCap));
        capG.addColorStop(1, css(P.pipeB));
        ctx.fillStyle = capG;
        roundRectPath(ctx, p.x - pipeW * 0.09, cy, pipeW * 1.18, capH, capH * 0.34);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        roundRectPath(ctx, p.x + pipeW * 0.06, cy + capH * 0.2, pipeW * 0.24, capH * 0.22, capH * 0.11);
        ctx.fill();
      }
      // bottom pillar
      if (botY < groundY) {
        ctx.fillStyle = body;
        ctx.fillRect(p.x, botY + capH, pipeW, groundY - botY - capH + 2);
        const capG = ctx.createLinearGradient(p.x - pipeW * 0.09, 0, p.x + pipeW * 1.09, 0);
        capG.addColorStop(0, css(P.pipeB));
        capG.addColorStop(0.32, css(P.pipeCap));
        capG.addColorStop(0.7, css(P.pipeCap));
        capG.addColorStop(1, css(P.pipeB));
        ctx.fillStyle = capG;
        roundRectPath(ctx, p.x - pipeW * 0.09, botY, pipeW * 1.18, capH, capH * 0.34);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        roundRectPath(ctx, p.x + pipeW * 0.06, botY + capH * 0.58, pipeW * 0.24, capH * 0.22, capH * 0.11);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        roundRectPath(ctx, p.x + pipeW * 0.24, botY + capH, pipeW * 0.1, Math.max(0, groundY - botY - capH), pipeW * 0.05);
        ctx.fill();
      }
    }

    function drawGround(P: Phase, w: number, h: number) {
      const g = ctx.createLinearGradient(0, groundY, 0, h);
      g.addColorStop(0, css(P.groundA));
      g.addColorStop(1, css(P.groundB));
      ctx.fillStyle = g;
      ctx.fillRect(0, groundY, w, h - groundY);
      // scrolling tiles
      const tile = Math.max(36, groundH * 0.95);
      const off = ((worldX % tile) + tile) % tile;
      ctx.fillStyle = 'rgba(255,255,255,0.11)';
      for (let x = -off - tile; x < w + tile; x += tile) {
        roundRectPath(ctx, x + tile * 0.2, groundY + groundH * 0.42, tile * 0.46, groundH * 0.3, groundH * 0.12);
        ctx.fill();
      }
      // top edge highlight
      ctx.fillStyle = css(P.groundEdge, 0.9);
      ctx.fillRect(0, groundY - 2, w, Math.max(3, groundH * 0.09));
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, groundY + groundH * 0.3, w, 2);
    }

    function drawBird() {
      const r = birdR;
      ctx.save();
      ctx.translate(birdX, bird.y);
      ctx.rotate(bird.rot);

      // tail feathers
      ctx.fillStyle = '#f59318';
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate(-0.46 + i * 0.36);
        ctx.beginPath();
        ctx.ellipse(-r * 0.98, 0, r * 0.44, r * 0.17, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // body
      const stretch = clamp(bird.vy / (lh * 1.5), -0.1, 0.18);
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.36, r * 0.1, 0, 0, r * 1.14);
      g.addColorStop(0, '#fff7bd');
      g.addColorStop(0.42, '#ffd23f');
      g.addColorStop(0.86, '#ff9f1c');
      g.addColorStop(1, '#ef7a10');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (1.02 + stretch), r * (0.94 - stretch * 0.8), 0, 0, TAU);
      ctx.fill();
      // belly
      ctx.fillStyle = 'rgba(255,247,214,0.8)';
      ctx.beginPath();
      ctx.ellipse(r * 0.16, r * 0.34, r * 0.48, r * 0.34, -0.15, 0, TAU);
      ctx.fill();
      // cheek
      ctx.fillStyle = 'rgba(255,110,110,0.34)';
      ctx.beginPath();
      ctx.arc(r * 0.22, r * 0.08, r * 0.17, 0, TAU);
      ctx.fill();

      // beak
      ctx.fillStyle = '#ff6b35';
      ctx.beginPath();
      ctx.ellipse(r * 0.96, r * 0.02, r * 0.34, r * 0.16, 0.08, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#dd4d1d';
      ctx.beginPath();
      ctx.ellipse(r * 0.93, r * 0.15, r * 0.28, r * 0.11, 0.24, 0, TAU);
      ctx.fill();

      // wing (flaps around the shoulder)
      const wa = Math.sin(bird.wing) * 0.72 - 0.22;
      ctx.save();
      ctx.translate(-r * 0.08, r * 0.02);
      ctx.rotate(wa);
      ctx.fillStyle = '#ffb02e';
      ctx.beginPath();
      ctx.ellipse(-r * 0.28, r * 0.06, r * 0.54, r * 0.3, -0.12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,242,190,0.6)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -r * 0.02, r * 0.32, r * 0.13, -0.12, 0, TAU);
      ctx.fill();
      ctx.restore();

      // eye
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.34, -r * 0.28, r * 0.3, 0, TAU);
      ctx.fill();
      if (state === 'dead') {
        ctx.strokeStyle = '#3a2208';
        ctx.lineWidth = Math.max(1.4, r * 0.085);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(r * 0.22, -r * 0.4);
        ctx.lineTo(r * 0.46, -r * 0.16);
        ctx.moveTo(r * 0.46, -r * 0.4);
        ctx.lineTo(r * 0.22, -r * 0.16);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#2a1a0a';
        ctx.beginPath();
        ctx.arc(r * 0.42, -r * 0.27, r * 0.155, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath();
        ctx.arc(r * 0.47, -r * 0.33, r * 0.055, 0, TAU);
        ctx.fill();
      }

      // soft rim
      ctx.strokeStyle = 'rgba(130,62,8,0.22)';
      ctx.lineWidth = Math.max(1, r * 0.055);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (1.02 + stretch), r * (0.94 - stretch * 0.8), 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    function drawOverlay(w: number, h: number) {
      const font = 'system-ui, -apple-system, "Segoe UI", sans-serif';
      if (state === 'ready') {
        const pulse = 0.5 + 0.5 * Math.sin(time * 3.4);
        const fs = Math.max(17, Math.min(w, h) * 0.06);
        const cy = h * 0.24;
        const pw = fs * 7.6;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        roundRectPath(ctx, w / 2 - pw / 2, cy - fs * 1.02, pw, fs * 2.04, fs);
        ctx.fillStyle = 'rgba(8,20,44,0.5)';
        ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${0.3 + pulse * 0.45})`;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${fs}px ${font}`;
        ctx.fillText('TAP TO FLY', w / 2, cy - fs * 0.12);
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.font = `600 ${fs * 0.42}px ${font}`;
        ctx.fillText('Click, tap or press Space', w / 2, cy + fs * 0.62);
        ctx.restore();
        return;
      }
      if (state !== 'dead' || deadT < 0.28) return;
      const k = easeOutCubic(clamp((deadT - 0.28) / 0.3, 0, 1));
      ctx.fillStyle = `rgba(6,10,30,${0.42 * k})`;
      ctx.fillRect(0, 0, w, h);
      const pw = Math.min(w * 0.78, 360);
      const ph = Math.min(h * 0.5, 226);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2 - (1 - k) * 14;
      const unit = Math.min(pw, ph);
      ctx.save();
      ctx.globalAlpha = k;
      roundRectPath(ctx, px, py, pw, ph, Math.min(24, ph * 0.14));
      ctx.fillStyle = 'rgba(12,22,48,0.93)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(100,210,255,0.16)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(150,225,255,0.65)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      const cx = w / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff8095';
      ctx.font = `800 ${Math.max(15, unit * 0.125)}px ${font}`;
      ctx.fillText('GAME OVER', cx, py + ph * 0.22);
      ctx.fillStyle = '#f2fbff';
      ctx.font = `800 ${Math.max(20, unit * 0.2)}px ${font}`;
      ctx.fillText(`${score}`, cx, py + ph * 0.47);
      ctx.fillStyle = newBest ? '#ffd166' : 'rgba(196,225,250,0.75)';
      ctx.font = `600 ${Math.max(11, unit * 0.078)}px ${font}`;
      ctx.fillText(newBest ? '★ New best!' : `Best ${best}`, cx, py + ph * 0.66);
      const blink = 0.62 + 0.38 * Math.sin(time * 4.4);
      ctx.fillStyle = `rgba(240,250,255,${blink})`;
      ctx.font = `700 ${Math.max(11, unit * 0.08)}px ${font}`;
      ctx.fillText('Tap or press Space to restart', cx, py + ph * 0.84);
      ctx.restore();
    }

    /* -------------------------------- frame ------------------------------- */
    api.onFrame((dt, t) => {
      time = t;
      if (t0 < 0) t0 = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== lw || h !== lh) {
        const first = lw === 0;
        lw = w;
        lh = h;
        computeLayout(w, h);
        if (first || state === 'ready') {
          resetWorld();
          state = 'ready';
        }
      }

      /* ------------------------------ update ----------------------------- */
      if (state === 'ready') {
        bird.y = h * 0.5 + Math.sin(t * 2.6) * birdR * 0.34;
        bird.rot = lerp(bird.rot, Math.sin(t * 2.6 + 0.5) * 0.07, 0.18);
        bird.wing += dt * 9;
        bird.vy = 0;
      } else if (state === 'playing') {
        const g = 3.4 * h;
        bird.vy = Math.min(bird.vy + g * dt, 1.25 * h);
        bird.y += bird.vy * dt;
        const rotTarget = clamp(bird.vy / h, -0.45, 1.1);
        bird.rot += (rotTarget - bird.rot) * Math.min(1, dt * 14);
        bird.flapT = Math.max(0, bird.flapT - dt * 5);
        bird.wing += dt * (7 + bird.flapT * 30);
        worldX += speed * dt;
        for (const p of pipes) {
          p.x -= speed * dt;
          if (!p.passed && p.x + pipeW < birdX - birdR * 0.3) {
            p.passed = true;
            score++;
            popups.push({ x: birdX + birdR * 1.2, y: bird.y - birdR * 1.3, t: 0 });
            audio.play('chime', { pitch: 1 + Math.min(0.6, score * 0.035), gain: 0.13 });
            api.setScore('Score', score, best || undefined);
          }
        }
        while (pipes.length && pipes[0].x + pipeW < -40) pipes.shift();
        ensurePipes();

        const r = birdR * 0.86;
        if (bird.y - r <= 0) {
          bird.y = r;
          die();
        } else if (bird.y + r >= groundY) {
          bird.y = groundY - birdR * 0.82;
          die();
        } else {
          for (const p of pipes) {
            if (birdX + r > p.x && birdX - r < p.x + pipeW) {
              const top = p.gapY - p.gapH * 0.5;
              const bot = p.gapY + p.gapH * 0.5;
              if (bird.y - r < top || bird.y + r > bot) {
                die();
                break;
              }
            }
          }
        }
      } else {
        deadT += dt;
        const g = 3.4 * h;
        const floorY = groundY - birdR * 0.82;
        if (bird.y < floorY) {
          bird.vy = Math.min(bird.vy + g * dt, 1.25 * h);
          bird.y += bird.vy * dt;
          if (bird.y >= floorY) {
            bird.y = floorY;
            bird.vy = 0;
            audio.play('thud', { pitch: 1.2, gain: 0.16 });
            if (!api.reducedMotion) shake = Math.max(shake, 0.5);
            parts.burst(birdX, groundY, {
              count: api.reducedMotion ? 4 : 10,
              colors: ['rgba(255,255,255,0.8)', 'rgba(220,235,255,0.6)'],
              speed: birdR * 4,
              life: 0.4,
              size: birdR * 0.16,
              gravity: 120,
              angle: -Math.PI / 2,
              spread: Math.PI * 0.9,
            });
          }
          bird.rot += (1.5 - bird.rot) * Math.min(1, dt * 5);
        } else {
          bird.rot += (1.5 - bird.rot) * Math.min(1, dt * 8);
        }
        bird.wing += dt * 2;
      }
      if (state === 'playing') {
        const tapKey = keys.consume('Space', 'ArrowUp', 'KeyW', 'Enter');
        if (tapKey) flap();
      } else {
        const tapKey = keys.consume('Space', 'ArrowUp', 'KeyW', 'Enter');
        if (tapKey) onTap();
      }
      for (let i = popups.length - 1; i >= 0; i--) {
        popups[i].t += dt;
        if (popups[i].t > 0.9) popups.splice(i, 1);
      }
      if (shake > 0) shake = Math.max(0, shake - dt * 3.4);
      if (flash > 0) flash = Math.max(0, flash - dt * 3.6);
      parts.update(dt);

      /* ------------------------------- draw ------------------------------ */
      const P = phaseAt(t - t0);
      drawSky(P, w, h);
      const shx = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 10 * shake : 0;
      const shy = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 10 * shake : 0;
      ctx.save();
      ctx.translate(shx, shy);
      for (const p of pipes) drawPipe(p, P);
      drawGround(P, w, h);
      // bird drop shadow on the ground
      const distToGround = clamp((groundY - bird.y) / Math.max(1, groundY), 0, 1);
      ctx.fillStyle = `rgba(0,0,0,${0.16 * (1 - distToGround)})`;
      ctx.beginPath();
      ctx.ellipse(birdX, groundY + 5, birdR * (0.9 - distToGround * 0.3), birdR * 0.22, 0, 0, TAU);
      ctx.fill();
      drawBird();
      parts.draw(ctx);
      // floating +1 popups
      for (const p of popups) {
        const k = clamp(p.t / 0.9, 0, 1);
        ctx.save();
        ctx.globalAlpha = 1 - k * k;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.max(15, birdR * 0.78)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(10,24,44,0.6)';
        ctx.strokeText('+1', p.x, p.y - k * birdR * 1.8);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('+1', p.x, p.y - k * birdR * 1.8);
        ctx.restore();
      }
      ctx.restore();
      if (flash > 0.01) {
        ctx.fillStyle = `rgba(255,255,255,${flash * 0.32})`;
        ctx.fillRect(0, 0, w, h);
      }
      drawOverlay(w, h);
    });

    api.hint('Tap, click or press Space to flap');
    return {
      destroy() {
        parts.clear();
      },
    };
  },
};

export default game;

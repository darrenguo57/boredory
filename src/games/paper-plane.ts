import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, TAU, roundRectPath, hexToRgba, seeded, easeOutCubic, angleDiff } from '../lib/math';
import { Particles } from '../lib/particles';

type State = 'ready' | 'aiming' | 'flying' | 'landed';

interface Ring {
  x: number;
  y: number;
  r: number;
  collected: boolean;
  pop: number;
  phase: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  t: number;
}

interface Cloud {
  u: number;
  v: number;
  s: number;
  sp: number;
}

const ACCENT = '#5ac8fa';
const MAX_SPEED_FACTOR = 1.5;
const PX_PER_M_FACTOR = 0.045;
const GRAVITY_FACTOR = 1.45;
const LIFT = 0.9;
const DRAG_C = 0.00062;

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const particles = new Particles(240);

    let layoutW = 0;
    let layoutH = 0;
    let base = 0;
    let padX = 0;
    let padY = 0;
    let groundY = 0;
    let planeSize = 40;
    let planeR = 16;
    let ceilY = 10;

    let plane = { x: 0, y: 0, vx: 0, vy: 0, angle: 0 };
    let state: State = 'ready';
    let aimStartX = 0;
    let aimStartY = 0;
    let aimX = 0;
    let aimY = 0;
    let aimId = -1;

    let rings: Ring[] = [];
    let clouds: Cloud[] = [];
    let streakSeed: { u: number; v: number; len: number; sp: number }[] = [];
    let starSeed: { u: number; v: number; r: number }[] = [];

    let travelPx = 0;
    let ringsThis = 0;
    let score = 0;
    let best = storage.get<number>('paper-plane:best', 0);
    let landedTimer = 0;
    let throwCount = 0;
    let shake = 0;
    let trailAcc = 0;
    let floats: FloatText[] = [];

    /** level progression: clearing every ring in one throw advances the level */
    let level = clamp(storage.get<number>('paper-plane:level', 1), 1, 99);

    function buildRings(lvl: number) {
      const rr = base * clamp(0.086 / (1 + (lvl - 1) * 0.11), 0.052, 0.086);
      const rnd = seeded(0x9e37 + lvl * 7919);
      const n = clamp(3 + Math.floor((lvl - 1) / 2), 3, 5);
      rings = [];
      const topBand = Math.min(0.34, 0.16 + (lvl - 1) * 0.022);
      for (let i = 0; i < n; i++) {
        const x = layoutW * (0.24 + (i / Math.max(1, n - 1)) * 0.6 + (rnd() - 0.5) * 0.08);
        const y = layoutH * (topBand + rnd() * (0.66 - topBand));
        rings.push({ x, y: Math.max(y, layoutH * 0.12), r: rr, collected: false, pop: 0, phase: rnd() * TAU });
      }
      api.setProgress(0);
    }

    function pxPerM() {
      return base * PX_PER_M_FACTOR;
    }

    function windAt(t: number) {
      const windK = 1 + (level - 1) * 0.16;
      return base * windK * (0.09 * Math.sin(t * 0.33) + 0.05 * Math.sin(t * 0.81 + 1.7));
    }

    function restPlaneY() {
      return padY - planeSize * 0.2;
    }

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      base = Math.min(w, h);
      padX = Math.round(w * 0.18);
      padY = Math.round(h * 0.72);
      groundY = Math.round(h * 0.86);
      planeSize = base * 0.17;
      planeR = base * 0.036;
      ceilY = clamp(base * 0.05, 8, 24);
      plane = { x: padX, y: restPlaneY(), vx: 0, vy: 0, angle: 0 };
      state = 'ready';
      travelPx = 0;
      ringsThis = 0;
      score = 0;
      landedTimer = 0;
      floats = [];
      throwCount = 0;
      aimId = -1;

      buildRings(level);

      const crnd = seeded(31337);
      clouds = [];
      for (let i = 0; i < 6; i++) {
        clouds.push({ u: crnd(), v: 0.08 + crnd() * 0.36, s: 0.6 + crnd() * 0.8, sp: 0.006 + crnd() * 0.012 });
      }
      const srnd = seeded(4242);
      streakSeed = [];
      for (let i = 0; i < 10; i++) {
        streakSeed.push({ u: srnd(), v: 0.06 + srnd() * 0.66, len: 0.6 + srnd() * 0.8, sp: 0.7 + srnd() * 0.9 });
      }
      const trnd = seeded(9001);
      starSeed = [];
      for (let i = 0; i < 26; i++) {
        starSeed.push({ u: trnd(), v: 0.03 + trnd() * 0.5, r: 0.8 + trnd() * 1.4 });
      }
      updateScore(true);
    }

    function updateScore(force = false) {
      const s = Math.floor(travelPx / pxPerM()) + ringsThis * 50;
      if (!force && s === score) return;
      score = s;
      api.setScore('Score', score, best > 0 ? best : undefined);
    }

    function resetToPad(quiet = false) {
      state = 'ready';
      plane.x = padX;
      plane.y = restPlaneY();
      plane.vx = 0;
      plane.vy = 0;
      plane.angle = 0;
      travelPx = 0;
      ringsThis = 0;
      landedTimer = 0;
      floats = [];
      for (const r of rings) {
        r.collected = false;
        r.pop = 0;
      }
      if (!quiet) audio.play('drop', { pitch: 1.25, gain: 0.08 });
      updateScore(true);
    }

    function launch(dx: number, dy: number) {
      const len = Math.hypot(dx, dy);
      if (len < 1) return;
      const maxSpeed = base * MAX_SPEED_FACTOR;
      const k = maxSpeed / (base * 0.7);
      const speed = clamp(len * k, base * 0.4, maxSpeed);
      const nx = dx / len;
      const ny = dy / len;
      plane.vx = nx * speed;
      plane.vy = ny * speed;
      plane.angle = Math.atan2(plane.vy, plane.vx);
      state = 'flying';
      travelPx = 0;
      ringsThis = 0;
      landedTimer = 0;
      trailAcc = 0;
      throwCount++;
      for (const r of rings) {
        r.collected = false;
        r.pop = 0;
      }
      audio.play('whoosh', { pitch: 1.05 + clamp(speed / maxSpeed, 0, 1) * 0.3, gain: 0.15 });
      updateScore(true);
    }

    function collect(r: Ring) {
      r.collected = true;
      r.pop = 0;
      ringsThis++;
      audio.play('chime', { pitch: 1 + ringsThis * 0.08, gain: 0.2 });
      const n = api.reducedMotion ? 6 : 14;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-0.2, 0.2);
        const sp = base * rand(0.18, 0.42);
        particles.spawn({
          x: r.x + Math.cos(a) * r.r,
          y: r.y + Math.sin(a) * r.r,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          max: rand(0.35, 0.6),
          size: rand(2.4, 4.6),
          color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ffd60a' : '#ffe873',
          gravity: base * 0.25,
          drag: 0.93,
          shape: i % 2 === 0 ? 'spark' : 'circle',
        });
      }
      floats.push({ x: r.x, y: r.y - r.r * 0.7, text: '+50', t: 0 });
      shake = Math.min(3, shake + 0.8);
      updateScore(true);
      api.setProgress(clamp(ringsThis / Math.max(1, rings.length), 0, 1));
      if (ringsThis >= rings.length) clearLevel();
    }

    function clearLevel() {
      audio.play('success', { pitch: 1.05, gain: 0.16 });
      floats.push({ x: layoutW / 2, y: layoutH * 0.36, text: `LEVEL ${level} CLEARED!`, t: 0 });
      level = Math.min(99, level + 1);
      storage.set('paper-plane:level', level);
      api.hint(`Level ${level}: stronger wind, smaller rings — drag to throw`);
      buildRings(level);
      updateScore(true);
    }

    function land() {
      state = 'landed';
      landedTimer = 0;
      const s = Math.floor(travelPx / pxPerM()) + ringsThis * 50;
      score = s;
      if (score > best) {
        best = score;
        storage.set('paper-plane:best', best);
        audio.play('success', { pitch: 1, gain: 0.12 });
        api.hint(`New best: ${score}! Drag to throw again`);
      } else {
        audio.play('drop', { pitch: 0.8, gain: 0.1 });
        api.hint(`Landed at ${score} — drag anywhere to throw again`);
      }
      api.setScore('Score', score, best > 0 ? best : undefined);
    }

    pointer.onDown = (p) => {
      if (layoutW <= 0) return;
      if (state === 'flying') return;
      if (state === 'landed') resetToPad(true);
      state = 'aiming';
      aimId = p.id;
      aimStartX = p.x;
      aimStartY = p.y;
      aimX = p.x;
      aimY = p.y;
    };

    pointer.onMove = (p) => {
      if (state !== 'aiming' || p.id !== aimId || !p.down) return;
      aimX = p.x;
      aimY = p.y;
    };

    pointer.onUp = (p) => {
      if (state !== 'aiming' || p.id !== aimId) return;
      aimId = -1;
      const dx = p.x - aimStartX;
      const dy = p.y - aimStartY;
      if (Math.hypot(dx, dy) < 14) {
        state = 'ready';
        return;
      }
      launch(dx, dy);
    };

    function update(dt: number, t: number) {
      shake = Math.max(0, shake - dt * 18);
      for (let i = floats.length - 1; i >= 0; i--) {
        floats[i].t += dt;
        if (floats[i].t > 0.95) floats.splice(i, 1);
      }
      for (const r of rings) if (r.collected && r.pop < 1) r.pop = Math.min(1, r.pop + dt / 0.35);

      if (state === 'flying') {
        const w = layoutW;
        const g = base * GRAVITY_FACTOR * (1 + (level - 1) * 0.055);
        const wind = windAt(t);
        const steps = 2;
        const h = dt / steps;
        for (let s = 0; s < steps; s++) {
          const sp = Math.hypot(plane.vx, plane.vy) || 0.0001;
          const ax = -DRAG_C * sp * plane.vx + wind;
          const ay = g - LIFT * Math.max(0, plane.vx) - DRAG_C * sp * plane.vy;
          plane.vx += ax * h;
          plane.vy += ay * h;
          plane.x += plane.vx * h;
          plane.y += plane.vy * h;
        }
        travelPx += Math.abs(plane.vx) * dt;

        // face the direction of travel, with a little smoothing
        const targ = Math.atan2(plane.vy, plane.vx);
        plane.angle += angleDiff(plane.angle, targ) * Math.min(1, dt * 9);

        // wrap around the screen edges
        if (plane.x > w + base * 0.1) plane.x = -base * 0.1;
        else if (plane.x < -base * 0.1) plane.x = w + base * 0.1;

        // ceiling
        if (plane.y < ceilY) {
          plane.y = ceilY;
          if (plane.vy < 0) {
            plane.vy = -plane.vy * 0.35;
            audio.play('tick', { pitch: 1.2, gain: 0.06 });
          }
        }

        // ground
        const floorY = groundY - planeR * 0.35;
        if (plane.y > floorY) {
          plane.y = floorY;
          if (plane.vy > base * 0.45) {
            plane.vy = -plane.vy * 0.36;
            plane.vx *= 0.74;
            audio.play('tick', { pitch: 0.85 + rand(0, 0.15), gain: 0.09 });
            shake = Math.min(3.5, shake + 1);
            for (let i = 0; i < (api.reducedMotion ? 2 : 5); i++) {
              particles.spawn({
                x: plane.x + rand(-base * 0.04, base * 0.04),
                y: groundY - 2,
                vx: rand(-base * 0.22, base * 0.22),
                vy: rand(-base * 0.18, -base * 0.03),
                max: rand(0.25, 0.45),
                size: rand(2, 4),
                color: '#e9e0c8',
                gravity: base * 0.5,
                drag: 0.93,
              });
            }
          } else {
            plane.vy = 0;
            const before = Math.abs(plane.vx);
            plane.vx *= Math.exp(-2.8 * dt);
            travelPx += before * dt * 0.4;
            plane.angle += angleDiff(plane.angle, plane.vx >= 0 ? 0 : Math.PI) * Math.min(1, dt * 8);
            if (Math.abs(plane.vx) < base * 0.14) land();
          }
        }

        // rings
        for (const r of rings) {
          if (r.collected) continue;
          const rr = r.r * 0.92;
          const dx = plane.x - r.x;
          const dy = plane.y - r.y;
          if (dx * dx + dy * dy < rr * rr) collect(r);
        }

        // vapour trail
        trailAcc += dt;
        if (trailAcc > 0.03) {
          trailAcc = 0;
          const ca = Math.cos(plane.angle);
          const sa = Math.sin(plane.angle);
          const tx = plane.x - ca * planeSize * 0.46;
          const ty = plane.y - sa * planeSize * 0.46;
          particles.spawn({
            x: tx + rand(-1.5, 1.5),
            y: ty + rand(-1.5, 1.5),
            vx: -plane.vx * 0.04 + rand(-8, 8),
            vy: -plane.vy * 0.04 + rand(-8, 8),
            max: rand(0.35, 0.6),
            size: base * 0.011,
            color: 'rgba(255,255,255,0.85)',
            drag: 0.94,
            shape: 'circle',
          });
        }

        updateScore();
      } else if (state === 'landed') {
        landedTimer += dt;
        if (landedTimer > 2.2) resetToPad(true);
      }
      particles.update(dt);
    }

    /* ------------------------------- drawing ------------------------------ */

    function drawCloud(x: number, y: number, s: number, dark: boolean) {
      const R = base * 0.055 * s;
      ctx.fillStyle = dark ? 'rgba(210,225,255,0.11)' : 'rgba(255,255,255,0.82)';
      ctx.beginPath();
      ctx.arc(x, y, R, 0, TAU);
      ctx.arc(x + R * 0.95, y - R * 0.32, R * 0.82, 0, TAU);
      ctx.arc(x + R * 1.85, y + R * 0.06, R * 0.66, 0, TAU);
      ctx.arc(x - R * 0.8, y + R * 0.18, R * 0.62, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + R * 0.7, y + R * 0.45, R * 1.75, R * 0.42, 0, 0, TAU);
      ctx.fill();
    }

    function drawSky(w: number, h: number, dark: boolean, t: number) {
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      if (dark) {
        sky.addColorStop(0, '#081428');
        sky.addColorStop(0.55, '#132e52');
        sky.addColorStop(1, '#2b4f78');
      } else {
        sky.addColorStop(0, '#5fbeff');
        sky.addColorStop(0.55, '#a5dcff');
        sky.addColorStop(1, '#fff0d2');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // stars (dark theme only)
      if (dark) {
        for (let i = 0; i < starSeed.length; i++) {
          const s = starSeed[i];
          const a = 0.35 + 0.35 * Math.sin(t * 1.8 + i * 1.3);
          ctx.fillStyle = `rgba(230,240,255,${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.u * w, s.v * h, s.r, 0, TAU);
          ctx.fill();
        }
      }

      // sun / moon
      const sx = w * 0.82;
      const sy = h * 0.2;
      const sr = base * 0.075;
      const glow = ctx.createRadialGradient(sx, sy, sr * 0.3, sx, sy, sr * 4.4);
      if (dark) {
        glow.addColorStop(0, 'rgba(210,228,255,0.35)');
        glow.addColorStop(1, 'rgba(210,228,255,0)');
      } else {
        glow.addColorStop(0, 'rgba(255,244,190,0.85)');
        glow.addColorStop(1, 'rgba(255,244,190,0)');
      }
      ctx.fillStyle = glow;
      ctx.fillRect(sx - sr * 4.4, sy - sr * 4.4, sr * 8.8, sr * 8.8);
      ctx.fillStyle = dark ? '#e6eeff' : '#fff6cc';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
      if (dark) {
        ctx.fillStyle = '#132e52';
        ctx.beginPath();
        ctx.arc(sx + sr * 0.38, sy - sr * 0.22, sr * 0.86, 0, TAU);
        ctx.fill();
      }

      // clouds drifting with the wind
      const wind = windAt(t);
      const wSign = wind >= 0 ? 1 : -1;
      const windN = clamp(Math.abs(wind) / (base * 0.14), 0, 1);
      for (const c of clouds) {
        const span = w + base * 0.6;
        const xx = ((((c.u + t * (0.004 + windN * 0.012) * c.sp * 18 * wSign) % 1) + 1) % 1) * span - base * 0.3;
        drawCloud(xx, c.v * h, c.s, dark);
      }

      // wind streaks
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < streakSeed.length; i++) {
        const st = streakSeed[i];
        const span = w + base * 0.3;
        const xx = ((((st.u + t * (0.018 + windN * 0.05) * st.sp * wSign) % 1) + 1) % 1) * span - base * 0.15;
        const yy = st.v * h + Math.sin(t * 1.2 + i) * base * 0.01;
        const len = base * (0.05 + st.len * 0.06) * (0.4 + windN * 0.9);
        ctx.strokeStyle = dark ? `rgba(200,225,255,${0.1 + windN * 0.14})` : `rgba(255,255,255,${0.28 + windN * 0.3})`;
        ctx.lineWidth = Math.max(1.4, base * 0.005);
        ctx.beginPath();
        ctx.moveTo(xx, yy);
        ctx.lineTo(xx + len * wSign, yy);
        ctx.stroke();
      }
      ctx.restore();

      // hills
      ctx.fillStyle = dark ? '#1b4a58' : '#9bd9cf';
      ctx.beginPath();
      ctx.moveTo(0, groundY + 2);
      for (let x = 0; x <= w; x += 10) {
        const y = groundY - (base * 0.11 + Math.sin(x * 0.006 + 1.2) * base * 0.05 + Math.sin(x * 0.013 + 0.4) * base * 0.025);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, groundY + 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = dark ? '#1d5a44' : '#74cb8c';
      ctx.beginPath();
      ctx.moveTo(0, groundY + 2);
      for (let x = 0; x <= w; x += 10) {
        const y = groundY - (base * 0.055 + Math.sin(x * 0.009 + 3.1) * base * 0.035 + Math.sin(x * 0.019 + 1) * base * 0.014);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, groundY + 2);
      ctx.closePath();
      ctx.fill();

      // ground strip
      const gg = ctx.createLinearGradient(0, groundY, 0, h);
      if (dark) {
        gg.addColorStop(0, '#245f40');
        gg.addColorStop(1, '#10321f');
      } else {
        gg.addColorStop(0, '#86d98a');
        gg.addColorStop(1, '#4fae63');
      }
      ctx.fillStyle = gg;
      ctx.fillRect(0, groundY, w, h - groundY);
      // grass blades
      ctx.strokeStyle = dark ? 'rgba(120,220,160,0.22)' : 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      const step = clamp(base * 0.055, 14, 30);
      for (let x = step * 0.5, i = 0; x < w; x += step, i++) {
        const sway = Math.sin(t * 1.6 + i * 0.9) * base * 0.008;
        const y0 = groundY + clamp(base * 0.02, 4, 10);
        ctx.beginPath();
        ctx.moveTo(x, y0 + base * 0.012);
        ctx.lineTo(x + sway, y0 - base * 0.012);
        ctx.stroke();
      }
      ctx.fillStyle = dark ? 'rgba(255,230,170,0.16)' : 'rgba(255,255,255,0.5)';
      ctx.fillRect(0, groundY - 1.5, w, 3);
    }

    function drawPad(dark: boolean, t: number) {
      const pw = base * 0.17;
      const leftP = padX - pw / 2;
      const ph = groundY - padY + base * 0.015;
      const pg = ctx.createLinearGradient(leftP, 0, leftP + pw, 0);
      if (dark) {
        pg.addColorStop(0, '#8a5a30');
        pg.addColorStop(0.5, '#a86f3d');
        pg.addColorStop(1, '#6e4624');
      } else {
        pg.addColorStop(0, '#c98a4e');
        pg.addColorStop(0.5, '#e0a462');
        pg.addColorStop(1, '#a86b36');
      }
      roundRectPath(ctx, leftP, padY, pw, ph, base * 0.02);
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.35)' : 'rgba(100,60,20,0.35)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // plank lines
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.26)' : 'rgba(110,65,25,0.24)';
      ctx.lineWidth = 1;
      const plankH = clamp(base * 0.05, 12, 28);
      for (let y = padY + plankH; y < padY + ph - 2; y += plankH) {
        ctx.beginPath();
        ctx.moveTo(leftP + 2, Math.round(y) + 0.5);
        ctx.lineTo(leftP + pw - 2, Math.round(y) + 0.5);
        ctx.stroke();
      }
      // top deck
      ctx.fillStyle = dark ? '#d99a55' : '#f4c88e';
      roundRectPath(ctx, leftP - 4, padY - base * 0.026, pw + 8, base * 0.032, base * 0.012);
      ctx.fill();
      ctx.fillStyle = dark ? 'rgba(0,0,0,0.3)' : 'rgba(110,65,25,0.24)';
      ctx.fillRect(leftP - 2, padY + base * 0.004, pw + 4, 2);

      // flag pole on the left corner
      const fx = leftP + base * 0.012;
      const topY = padY - base * 0.2;
      ctx.strokeStyle = dark ? '#d8c9b0' : '#7a5a3a';
      ctx.lineWidth = Math.max(2, base * 0.007);
      ctx.beginPath();
      ctx.moveTo(fx, padY - base * 0.02);
      ctx.lineTo(fx, topY);
      ctx.stroke();
      const wave = Math.sin(t * 5) * base * 0.012;
      const fw = base * 0.085;
      const fh = base * 0.055;
      ctx.fillStyle = ACCENT;
      ctx.beginPath();
      ctx.moveTo(fx, topY);
      ctx.quadraticCurveTo(fx + fw * 0.5, topY - fh * 0.2 + wave, fx + fw, topY + fh * 0.32 + wave * 0.6);
      ctx.quadraticCurveTo(fx + fw * 0.5, topY + fh * 0.68 + wave, fx, topY + fh);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.arc(fx + fw * 0.34, topY + fh * 0.48 + wave * 0.4, fh * 0.16, 0, TAU);
      ctx.fill();
    }

    function drawRing(r: Ring, t: number, dark: boolean) {
      const yy = r.y + Math.sin(t * 1.5 + r.phase) * base * 0.012;
      const pop = r.collected ? easeOutCubic(clamp(r.pop, 0, 1)) : 0;
      const alpha = r.collected ? 0.3 - pop * 0.06 : 1;
      const rr = r.r * (1 + pop * 0.35);
      ctx.save();
      ctx.globalAlpha = alpha;
      // soft glow
      const glow = ctx.createRadialGradient(r.x, yy, rr * 0.5, r.x, yy, rr * 1.7);
      glow.addColorStop(0, 'rgba(255,214,10,0.22)');
      glow.addColorStop(1, 'rgba(255,214,10,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(r.x, yy, rr * 1.7, 0, TAU);
      ctx.fill();
      // inner tint
      ctx.fillStyle = dark ? 'rgba(255,214,10,0.06)' : 'rgba(255,236,150,0.2)';
      ctx.beginPath();
      ctx.arc(r.x, yy, rr, 0, TAU);
      ctx.fill();
      // gold band
      const bg = ctx.createLinearGradient(r.x - rr, yy - rr, r.x + rr, yy + rr);
      bg.addColorStop(0, '#fff3a8');
      bg.addColorStop(0.35, '#ffd60a');
      bg.addColorStop(0.7, '#f0a800');
      bg.addColorStop(1, '#c97f00');
      ctx.strokeStyle = bg;
      ctx.lineWidth = Math.max(4, rr * 0.24);
      ctx.beginPath();
      ctx.arc(r.x, yy, rr, 0, TAU);
      ctx.stroke();
      // rim
      ctx.strokeStyle = 'rgba(120,70,0,0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(r.x, yy, rr + Math.max(2, rr * 0.12), 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r.x, yy, rr - Math.max(2, rr * 0.12), 0, TAU);
      ctx.stroke();
      // sparkle highlight
      const sa = t * 1.4 + r.phase;
      const hx = r.x + Math.cos(sa - 2.2) * rr;
      const hy = yy + Math.sin(sa - 2.2) * rr;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(hx, hy, Math.max(1.8, rr * 0.09), 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawPlane(t: number, dark: boolean) {
      const S = planeSize;
      const bob = state === 'ready' || state === 'aiming' ? Math.sin(t * 2.4) * base * 0.006 : 0;
      const px = plane.x;
      const py = plane.y + bob;

      // ground shadow while airborne
      const alt = clamp(1 - (groundY - py) / (base * 0.62), 0, 1);
      if (alt > 0.02) {
        ctx.fillStyle = dark ? `rgba(0,0,0,${0.26 * alt})` : `rgba(40,80,40,${0.2 * alt})`;
        ctx.beginPath();
        ctx.ellipse(clamp(px, 0, layoutW), groundY + base * 0.014, S * 0.34 * (0.5 + alt * 0.5), S * 0.07 * (0.5 + alt * 0.5), 0, 0, TAU);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(px, py);
      const ang = state === 'ready' ? -0.06 + Math.sin(t * 2.4) * 0.02 : state === 'aiming' ? lerp(plane.angle, -0.28, 0.5) : plane.angle;
      ctx.rotate(ang);

      // keel fin (bottom)
      ctx.beginPath();
      ctx.moveTo(S * 0.12, S * 0.02);
      ctx.lineTo(-S * 0.3, S * 0.04);
      ctx.lineTo(-S * 0.22, S * 0.17);
      ctx.closePath();
      ctx.fillStyle = dark ? '#7fa9d6' : '#a9c9ea';
      ctx.fill();

      // lower wing
      ctx.beginPath();
      ctx.moveTo(S * 0.5, 0);
      ctx.lineTo(-S * 0.42, S * 0.2);
      ctx.lineTo(-S * 0.32, S * 0.0);
      ctx.closePath();
      const wg2 = ctx.createLinearGradient(0, 0, -S * 0.42, S * 0.2);
      wg2.addColorStop(0, '#ffffff');
      wg2.addColorStop(1, dark ? '#a8c6e6' : '#c6dcf3');
      ctx.fillStyle = wg2;
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,90,150,0.4)';
      ctx.lineWidth = Math.max(1, S * 0.018);
      ctx.stroke();

      // upper wing
      ctx.beginPath();
      ctx.moveTo(S * 0.5, 0);
      ctx.lineTo(-S * 0.5, -S * 0.22);
      ctx.lineTo(-S * 0.32, S * 0.0);
      ctx.closePath();
      const wg = ctx.createLinearGradient(S * 0.5, 0, -S * 0.5, -S * 0.22);
      wg.addColorStop(0, '#ffffff');
      wg.addColorStop(0.6, dark ? '#e4effb' : '#f4faff');
      wg.addColorStop(1, dark ? '#b9d3ee' : '#d5e8fa');
      ctx.fillStyle = wg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,90,150,0.42)';
      ctx.lineWidth = Math.max(1, S * 0.018);
      ctx.stroke();

      // accent stripe on the upper wing
      ctx.beginPath();
      ctx.moveTo(S * 0.3, -S * 0.024);
      ctx.lineTo(-S * 0.08, -S * 0.115);
      ctx.lineTo(-S * 0.04, -S * 0.045);
      ctx.closePath();
      ctx.fillStyle = hexToRgba(ACCENT, 0.6);
      ctx.fill();

      // centre crease
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = Math.max(1.4, S * 0.03);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(S * 0.48, 0);
      ctx.lineTo(-S * 0.34, S * 0.005);
      ctx.stroke();

      // nose highlight
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(S * 0.46, 0, S * 0.03, 0, TAU);
      ctx.fill();
      ctx.restore();

      // ready invite ring
      if (state === 'ready') {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
        ctx.save();
        ctx.strokeStyle = hexToRgba(ACCENT, 0.35 + pulse * 0.4);
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 7]);
        ctx.lineDashOffset = -t * 26;
        ctx.beginPath();
        ctx.arc(px, py, S * (0.62 + pulse * 0.05), 0, TAU);
        ctx.stroke();
        ctx.restore();
        // small "drag" chevrons up-right
        const fs = clamp(base * 0.036, 10, 14);
        const label = 'Drag to throw';
        ctx.font = `800 ${fs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
        const tw = ctx.measureText(label).width + fs * 1.6;
        const ph = fs * 2.0;
        const lx = clamp(padX, tw / 2 + 6, layoutW - tw / 2 - 6);
        const ly = clamp(py - S * 0.85 - ph * 0.6, ph / 2 + 4, groundY);
        roundRectPath(ctx, lx - tw / 2, ly - ph / 2, tw, ph, ph / 2);
        ctx.fillStyle = dark ? 'rgba(10,30,55,0.8)' : 'rgba(255,255,255,0.9)';
        ctx.fill();
        ctx.strokeStyle = hexToRgba(ACCENT, 0.7);
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = dark ? '#bfe8ff' : '#0b5d86';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx, ly + 1);
      }
    }

    function drawAiming(t: number) {
      if (state !== 'aiming') return;
      const dx = aimX - aimStartX;
      const dy = aimY - aimStartY;
      const len = Math.hypot(dx, dy);
      // drag tether
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(aimStartX, aimStartY);
      ctx.lineTo(aimX, aimY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(aimStartX, aimStartY, 5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(ACCENT, 0.9);
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(aimX, aimY, 10, 0, TAU);
      ctx.stroke();
      ctx.restore();

      if (len < 12) return;
      const nx = dx / len;
      const ny = dy / len;
      const maxDrag = base * 0.7;
      const power = clamp(len / maxDrag, 0, 1);
      const L = base * (0.14 + 0.44 * power);
      const sx = plane.x;
      const sy = plane.y - planeSize * 0.2;
      const ex = sx + nx * L;
      const ey = sy + ny * L;
      const col = power > 0.85 ? '#ffd60a' : ACCENT;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = hexToRgba(col, 0.95);
      ctx.lineWidth = Math.max(3, base * 0.011);
      ctx.setLineDash([3, 10]);
      ctx.lineDashOffset = -t * 60;
      ctx.beginPath();
      ctx.moveTo(sx + nx * planeSize * 0.4, sy + ny * planeSize * 0.4);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);
      // arrow head
      const ah = base * 0.05;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(ex + nx * ah, ey + ny * ah);
      ctx.lineTo(ex - ny * ah * 0.62 - nx * ah * 0.2, ey + nx * ah * 0.62 - ny * ah * 0.2);
      ctx.lineTo(ex + ny * ah * 0.62 - nx * ah * 0.2, ey - nx * ah * 0.62 - ny * ah * 0.2);
      ctx.closePath();
      ctx.fill();
      // power pill at arrow tip
      const fs = clamp(base * 0.036, 10, 15);
      const text = `${Math.round(power * 100)}%`;
      ctx.font = `800 ${fs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      const tw = ctx.measureText(text).width + fs * 1.4;
      const ph = fs * 1.9;
      const cx = clamp(ex + nx * ah * 1.6, tw / 2 + 6, layoutW - tw / 2 - 6);
      const cy = clamp(ey + ny * ah * 1.6, ph / 2 + 6, layoutH - ph / 2 - 6);
      roundRectPath(ctx, cx - tw / 2, cy - ph / 2, tw, ph, ph / 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.fillStyle = '#0b2030';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, cx, cy + 1);
      ctx.restore();
    }

    function draw(w: number, h: number, t: number, dark: boolean) {
      drawSky(w, h, dark, t);
      drawPad(dark, t);
      for (const r of rings) drawRing(r, t, dark);

      const sh = api.reducedMotion ? 0 : shake;
      ctx.save();
      if (sh > 0.05) ctx.translate(rand(-sh, sh) * 0.6, rand(-sh, sh) * 0.6);
      drawPlane(t, dark);
      ctx.restore();

      particles.draw(ctx);
      ctx.globalAlpha = 1;

      drawAiming(t);

      // floating +50 labels
      for (const f of floats) {
        const k = clamp(f.t / 0.95, 0, 1);
        const fs = clamp(base * 0.075, 18, 34);
        ctx.save();
        ctx.globalAlpha = 1 - k * k;
        ctx.font = `900 ${fs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const yy = f.y - easeOutCubic(k) * base * 0.13;
        ctx.lineWidth = Math.max(3, fs * 0.16);
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(70,40,0,0.85)';
        ctx.strokeText(f.text, f.x, yy);
        ctx.fillStyle = '#ffd60a';
        ctx.fillText(f.text, f.x, yy);
        ctx.restore();
      }

      // "drag to throw again" pill after landing
      if (state === 'landed') {
        const fs = clamp(base * 0.04, 11, 16);
        const label = 'Drag anywhere to throw again';
        ctx.save();
        ctx.font = `800 ${fs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
        const tw = Math.min(w - 16, ctx.measureText(label).width + fs * 1.8);
        const ph = fs * 2.1;
        const cx = clamp(plane.x, tw / 2 + 8, w - tw / 2 - 8);
        const cy = clamp(plane.y - base * 0.13, ph / 2 + 8, groundY - ph);
        const pulse = 0.5 + 0.5 * Math.sin(t * 4);
        roundRectPath(ctx, cx - tw / 2, cy - ph / 2, tw, ph, ph / 2);
        ctx.fillStyle = dark ? 'rgba(10,30,55,0.86)' : 'rgba(255,255,255,0.94)';
        ctx.fill();
        ctx.strokeStyle = hexToRgba(ACCENT, 0.55 + pulse * 0.4);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = dark ? '#c8ecff' : '#0b5d86';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, cy + 1, tw - fs);
        ctx.restore();
      }

      // vignette
      const vig = ctx.createRadialGradient(w / 2, h / 2, base * 0.45, w / 2, h / 2, Math.max(w, h) * 0.8);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, dark ? 'rgba(0,0,10,0.42)' : 'rgba(20,60,90,0.14)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    }

    api.onFrame((dt, t) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      if (api.keys.consume('KeyR')) resetToPad();
      update(dt, t);
      draw(w, h, t, api.palette().dark);
    });

    api.hint('Drag in the direction you want to throw — longer drag, more power');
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

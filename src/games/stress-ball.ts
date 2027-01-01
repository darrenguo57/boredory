import type { GameApi, GameModule } from './types';
import { clamp, rand, TAU, angleDiff, hexToRgba, easeOutCubic, seeded } from '../lib/math';
import { Particles } from '../lib/particles';

const ACCENT = '#ff6b9d';
const SPRING_K = 185;
const SPRING_C = 3.9;
const JELLY_K = 74;
const JELLY_C = 2.7;

interface Ripple {
  x: number;
  y: number;
  max: number;
  t: number;
  color: string;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const particles = new Particles(220);
    const ripples: Ripple[] = [];

    // decorative drifting bokeh
    const rnd = seeded(11);
    const bokeh = Array.from({ length: 9 }, (_, i) => ({
      x: rnd(),
      y: rnd(),
      r: 0.018 + rnd() * 0.034,
      sp: 0.006 + rnd() * 0.014,
      accent: i % 2 === 0,
    }));

    let layoutW = 0;
    let layoutH = 0;
    let cx = 0;
    let cy = 0;
    let R = 90;

    let pressing = false;
    let holdT = 0;
    let rot = 0; // 0 = pressed from straight above; rotates with the pointer direction
    let targetRot = 0;
    let sq = 0; // squash spring: positive = squashed along the press axis
    let sqV = 0;
    let jl = 0; // secondary jelly wobble
    let jlV = 0;
    let peakSq = 0;
    let dustCd = 0;
    let squeaked = false;
    let squeezes = 0;
    let best = storage.get<number>('stress-ball:best', 0);

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      cx = w / 2;
      cy = h / 2;
      R = Math.min(w * 0.3, h * 0.31);
    }

    function updateScore() {
      api.setScore('Squeezes', squeezes, best > 0 ? best : undefined);
    }

    function spawnBurst(power: number) {
      const count = api.reducedMotion ? 5 : Math.round(10 + power * 16);
      const colors = ['#ffe066', '#fff3b0', '#ffd6e0', '#9bd8ff', '#ffffff'];
      for (let i = 0; i < count; i++) {
        const a = rand(0, TAU);
        const rad = R * rand(0.7, 1.05);
        const sp = R * (1.1 + power * 2.3) * rand(0.55, 1.1);
        particles.spawn({
          x: cx + Math.cos(a) * rad,
          y: cy + Math.sin(a) * rad * 0.85,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - R * 0.55,
          gravity: R * 2.3,
          drag: 0.95,
          max: rand(0.65, 1.1),
          size: R * rand(0.045, 0.085),
          color: colors[i % colors.length],
          shape: i % 4 === 0 ? 'spark' : i % 3 === 0 ? 'square' : 'circle',
          rot: rand(0, TAU),
          vr: rand(-8, 8),
        });
      }
    }

    function startPress(x: number, y: number) {
      pressing = true;
      holdT = 0;
      peakSq = sq;
      squeaked = false;
      const dx = cx - x;
      const dy = cy - y;
      if (Math.hypot(dx, dy) >= R * 0.22) targetRot = Math.atan2(dy, dx) - Math.PI / 2;
      audio.tone(215, 0.11, { type: 'sine', slideTo: 135, gain: 0.12 });
      ripples.push({ x, y, max: R * 0.85, t: 0, color: '#ffffff' });
    }

    function endPress() {
      if (!pressing) return;
      pressing = false;
      const power = clamp(sq, 0, 0.5);
      if (peakSq > 0.12 || sq > 0.1) {
        squeezes++;
        if (squeezes > best) best = storage.best('stress-ball:best', squeezes);
        updateScore();
      }
      if (power > 0.06) {
        jl = power * 0.95;
        jlV = 0.4;
        audio.play('boing', { pitch: 0.82 + power * 0.7 + rand(-0.03, 0.03), gain: 0.24 + power * 0.26 });
        audio.play('pop', { pitch: 0.85 + power * 0.4, gain: 0.11 });
        spawnBurst(power);
        ripples.push({ x: cx, y: cy, max: R * 1.5, t: 0, color: '#ffd6e4' });
        // game-feel: proportional shake on release — hard squeezes visibly thump
        api.feel.burst(power > 0.3 ? 'medium' : 'small');
      } else {
        audio.play('tick', { pitch: 0.82, gain: 0.07 });
      }
    }

    pointer.onDown = (p) => {
      startPress(p.x, p.y);
    };

    pointer.onMove = (p) => {
      if (!p.down || !pressing) return;
      const dx = cx - p.x;
      const dy = cy - p.y;
      if (Math.hypot(dx, dy) >= R * 0.22) targetRot = Math.atan2(dy, dx) - Math.PI / 2;
    };

    pointer.onUp = () => {
      endPress();
    };

    function drawBall(e: number, j: number, sx: number, sy: number, hop: number, t: number) {
      const drawCy = cy + hop;
      // shadow on the floor
      const shR = R * 1.32 * (1 + Math.max(0, e) * 0.32 - Math.max(0, j) * 0.12);
      ctx.save();
      ctx.translate(cx, cy + R * 1.12);
      ctx.scale(1, 0.22);
      const sg = ctx.createRadialGradient(0, 0, R * 0.15, 0, 0, shR);
      sg.addColorStop(0, api.palette().dark ? 'rgba(0,0,0,0.5)' : 'rgba(120, 40, 80, 0.28)');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(0, 0, shR, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, drawCy);
      ctx.rotate(rot + clamp(jlV * 0.022, -0.09, 0.09));
      ctx.scale(R * sx, R * sy);

      // soft body
      const bodyG = ctx.createRadialGradient(-0.36, -0.42, 0.05, -0.05, -0.05, 1.18);
      bodyG.addColorStop(0, '#fff3f8');
      bodyG.addColorStop(0.22, '#ffc6da');
      bodyG.addColorStop(0.58, '#ff8fb3');
      bodyG.addColorStop(0.86, '#ef5f8f');
      bodyG.addColorStop(1, '#c63a6c');
      ctx.fillStyle = bodyG;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150, 35, 78, 0.38)';
      ctx.lineWidth = 0.035;
      ctx.stroke();

      // bounce light on the lower curve (clipped to the body)
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, TAU);
      ctx.clip();
      const bl = ctx.createRadialGradient(0.28, 0.62, 0.05, 0.28, 0.62, 0.78);
      bl.addColorStop(0, 'rgba(255, 228, 240, 0.45)');
      bl.addColorStop(1, 'rgba(255, 228, 240, 0)');
      ctx.fillStyle = bl;
      ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
      ctx.restore();

      // blush
      const blushA = 0.34 + clamp(e, 0, 0.5) * 0.55;
      ctx.fillStyle = `rgba(255, 86, 128, ${blushA})`;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * 0.52, 0.17, 0.17, 0.1, 0, 0, TAU);
        ctx.fill();
      }

      // eyes: open ovals that squeeze into happy ^ ^ arcs
      const eyeX = 0.3;
      const eyeY = -0.1;
      const squint = clamp((e - 0.13) / 0.13, 0, 1);
      const openK = clamp(1 - Math.max(0, e) * 1.75 + Math.max(0, -e) * 0.55, 0.2, 1.4);
      if (openK > 0.3) {
        ctx.globalAlpha = 1 - squint;
        for (const s of [-1, 1]) {
          ctx.fillStyle = '#3b1f30';
          ctx.beginPath();
          ctx.ellipse(s * eyeX, eyeY, 0.095, 0.125 * openK, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.beginPath();
          ctx.arc(s * eyeX - 0.03, eyeY - 0.045, 0.037, 0, TAU);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(s * eyeX + 0.028, eyeY + 0.042, 0.018, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      if (squint > 0.02) {
        ctx.globalAlpha = squint;
        ctx.strokeStyle = '#3b1f30';
        ctx.lineWidth = 0.052;
        ctx.lineCap = 'round';
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(s * eyeX, eyeY + 0.06, 0.105, Math.PI * 1.14, Math.PI * 1.86);
          ctx.stroke();
        }
        ctx.lineCap = 'butt';
        ctx.globalAlpha = 1;
      }

      // mouth: smile → open squeak while squeezed → little "o" while stretched tall
      const openM = clamp((e - 0.1) / 0.16, 0, 1);
      const surprise = clamp((-e - 0.06) / 0.16, 0, 1) * (1 - openM);
      const smileA = 1 - Math.max(openM, surprise);
      if (smileA > 0.02) {
        ctx.globalAlpha = smileA;
        ctx.strokeStyle = '#3b1f30';
        ctx.lineWidth = 0.05;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0.17, 0.15, Math.PI * 0.18, Math.PI * 0.82);
        ctx.stroke();
        ctx.lineCap = 'butt';
        ctx.globalAlpha = 1;
      }
      if (openM > 0.02) {
        ctx.globalAlpha = openM;
        const mrx = 0.095 + e * 0.06;
        const mry = 0.045 + e * 0.17;
        ctx.fillStyle = '#5c2138';
        ctx.beginPath();
        ctx.ellipse(0, 0.28, mrx, mry, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ff8fa9';
        ctx.beginPath();
        ctx.ellipse(0, 0.28 + mry * 0.52, mrx * 0.72, mry * 0.45, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (surprise > 0.02) {
        ctx.globalAlpha = surprise;
        ctx.fillStyle = '#5c2138';
        ctx.beginPath();
        ctx.ellipse(0, 0.27, 0.075, 0.095, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ff8fa9';
        ctx.beginPath();
        ctx.ellipse(0, 0.315, 0.05, 0.04, 0, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // glossy highlight
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.beginPath();
      ctx.ellipse(-0.42, -0.5, 0.27, 0.155, -0.52, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(-0.08, -0.73, 0.055, 0, TAU);
      ctx.fill();

      ctx.restore();
      void t;
    }

    api.onFrame((dt, t) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();

      // ---------- springs ----------
      let target: number;
      if (pressing) {
        holdT += dt;
        target = Math.min(0.44, 0.17 + holdT * 0.46);
        rot += angleDiff(rot, targetRot) * Math.min(1, dt * 14);
      } else {
        target = 0.018 + 0.012 * Math.sin(t * 2.1);
        rot += angleDiff(rot, targetRot) * Math.min(1, dt * 9);
      }
      const sub = 2;
      const hstep = dt / sub;
      for (let i = 0; i < sub; i++) {
        sqV += (SPRING_K * (target - sq) - SPRING_C * sqV) * hstep;
        sq += sqV * hstep;
      }
      sq = clamp(sq, -0.42, 0.55);
      for (let i = 0; i < sub; i++) {
        jlV += (-JELLY_K * jl - JELLY_C * jlV) * hstep;
        jl += jlV * hstep;
      }
      jl = clamp(jl, -0.6, 0.6);

      if (pressing) {
        if (sq > peakSq) peakSq = sq;
        if (!squeaked && sq > 0.3) {
          squeaked = true;
          audio.play('boing', { pitch: 0.58 + rand(-0.03, 0.03), gain: 0.1 });
        }
        // sweat drops flying off the sides while squeezed hard
        if (sq > 0.14) {
          dustCd -= dt;
          if (dustCd <= 0) {
            dustCd = 0.085;
            const side = Math.random() < 0.5 ? -1 : 1;
            const n = api.reducedMotion ? 1 : 2;
            for (let i = 0; i < n; i++) {
              const vy = -R * rand(0.6, 1.3);
              particles.spawn({
                x: cx + side * R * (0.72 + sq * 0.5) + rand(-R * 0.1, R * 0.1),
                y: cy - R * 0.3 + rand(-R * 0.2, R * 0.2),
                vx: side * R * rand(0.5, 1.3),
                vy,
                gravity: R * 3.4,
                drag: 0.98,
                max: rand(0.45, 0.7),
                size: R * rand(0.035, 0.06),
                color: i === 0 ? '#a5dcff' : '#ffffff',
                shape: 'circle',
              });
            }
            if (!api.reducedMotion && Math.random() < 0.5) {
              particles.spawn({
                x: cx + rand(-R * 0.7, R * 0.7),
                y: cy - R * (0.7 + sq * 0.3),
                vx: rand(-R * 0.8, R * 0.8),
                vy: -R * rand(0.7, 1.3),
                gravity: R * 1.6,
                drag: 0.97,
                max: rand(0.5, 0.8),
                size: R * rand(0.05, 0.075),
                color: '#ffe066',
                shape: 'square',
                rot: rand(0, TAU),
                vr: rand(-7, 7),
              });
            }
          }
        }
      } else {
        dustCd = 0;
      }

      const e = sq;
      const j = jl;
      const sx = (1 + e * 0.8) * (1 - j * 0.07);
      const sy = (1 - e * 0.95) * (1 + j * 0.16);
      const hop = -Math.max(0, j) * R * 0.1;

      // ---------- background ----------
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (pal.dark) {
        bg.addColorStop(0, '#1c1019');
        bg.addColorStop(1, '#2a1422');
      } else {
        bg.addColorStop(0, '#fff5f9');
        bg.addColorStop(1, '#ffe2ed');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // drifting bokeh dots
      const ms = Math.min(w, h);
      for (const b of bokeh) {
        const yy = (((b.y - t * b.sp) % 1) + 1) % 1;
        ctx.fillStyle = b.accent
          ? hexToRgba(ACCENT, pal.dark ? 0.1 : 0.16)
          : pal.dark
            ? 'rgba(255,255,255,0.05)'
            : 'rgba(255,255,255,0.6)';
        ctx.beginPath();
        ctx.arc(b.x * w, yy * h, b.r * ms, 0, TAU);
        ctx.fill();
      }

      // warm glow behind the character
      const glowR = R * 2.3;
      const glow = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, glowR);
      glow.addColorStop(0, hexToRgba(ACCENT, pal.dark ? 0.26 : 0.2));
      glow.addColorStop(1, hexToRgba(ACCENT, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(cx - glowR, cy - glowR, glowR * 2, glowR * 2);

      // ground line accent
      ctx.save();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.06)' : 'rgba(180, 90, 130, 0.14)';
      ctx.lineWidth = Math.max(1.5, R * 0.014);
      ctx.beginPath();
      ctx.ellipse(cx, cy + R * 1.14, R * 1.9, R * 0.32, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();

      drawBall(e, j, sx, sy, hop, t);

      // press ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.t += dt;
        const k = rp.t / 0.55;
        if (k >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.55;
        ctx.strokeStyle = rp.color;
        ctx.lineWidth = Math.max(1.5, R * 0.03) * (1 - k) + 1;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.max * easeOutCubic(k), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      particles.update(dt);
      particles.draw(ctx);
      ctx.globalAlpha = 1;
    });

    updateScore();
    api.hint('Press and hold to squeeze — let go for a wobbly boing');
  },
};

export default game;

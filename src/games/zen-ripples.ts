import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, TAU, easeOutCubic } from '../lib/math';
import { Particles } from '../lib/particles';

const PENTA = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];

interface Ripple {
  x: number;
  y: number;
  age: number;
  life: number;
  maxR: number;
  rad: number;
  strength: number;
  warm: number;
}

interface Mote {
  x: number;
  y: number;
  ph: number;
  sp: number;
  size: number;
  warm: boolean;
}

interface Wave {
  y: number;
  amp: number;
  len: number;
  sp: number;
  ph: number;
  alpha: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  ph: number;
  sp: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio } = api;
    const P = () => api.palette();
    const parts = new Particles(160);
    let ripples: Ripple[] = [];
    let motes: Mote[] = [];
    let waves: Wave[] = [];
    let stars: Star[] = [];

    let layoutW = 0;
    let layoutH = 0;
    let horizonY = 0;
    let sunX = 0;
    let sunR = 0;
    let time = 0;
    let count = 0;
    let idleT = 0;
    let lastSoundAt = -10;
    let lastTrailX = 0;
    let lastTrailY = 0;

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      horizonY = h * (h > w ? 0.4 : 0.42);
      sunX = w * 0.5;
      sunR = clamp(Math.min(w, h) * 0.105, 22, 56);
      ripples = [];
      parts.clear();
      motes = [];
      for (let i = 0; i < 16; i++) {
        motes.push({
          x: rand(0, w),
          y: horizonY + rand(0.03, 0.97) * (h - horizonY),
          ph: rand(0, TAU),
          sp: rand(0.3, 0.8) * (Math.random() < 0.5 ? -1 : 1),
          size: rand(1.2, 2.8),
          warm: i % 3 === 0,
        });
      }
      waves = [];
      for (let i = 0; i < 7; i++) {
        waves.push({
          y: horizonY + ((i + 0.7) / 7.6) * (h - horizonY),
          amp: rand(1.8, 5.5),
          len: rand(0.014, 0.028),
          sp: rand(0.5, 1.1),
          ph: rand(0, TAU),
          alpha: rand(0.05, 0.1),
        });
      }
      stars = [];
      const sn = Math.round(clamp((w * horizonY) / 5200, 18, 60));
      for (let i = 0; i < sn; i++) {
        stars.push({ x: rand(0, w), y: rand(0, horizonY * 0.86), r: rand(0.6, 1.7), ph: rand(0, TAU), sp: rand(0.6, 2.2) });
      }
      api.setScore('Ripples', count);
    }

    function noteFor(x: number) {
      const idx = clamp(Math.floor((x / Math.max(1, layoutW)) * PENTA.length), 0, PENTA.length - 1);
      return PENTA[idx];
    }

    function playNote(x: number, strength: number) {
      const f = noteFor(x);
      audio.tone(f, 1.1, { type: 'sine', gain: 0.15 * strength + 0.05, attack: 0.008 });
      audio.tone(f * 2, 0.5, { type: 'sine', gain: 0.04 * strength + 0.015, attack: 0.006 });
    }

    function addRipple(x: number, y: number, strength: number, withSound: boolean, countIt = true) {
      const minY = horizonY + Math.min(10, (layoutH - horizonY) * 0.05);
      const ry = clamp(y, minY, layoutH - 4);
      const rx = clamp(x, 0, layoutW);
      const s = Math.min(layoutW, layoutH);
      ripples.push({
        x: rx,
        y: ry,
        age: 0,
        life: rand(2.6, 3.4) * (0.85 + strength * 0.15),
        maxR: clamp(s * rand(0.17, 0.25) * (0.7 + 0.3 * strength), 46, 150),
        rad: 0,
        strength,
        warm: 1 - clamp(Math.hypot(rx - sunX, (ry - horizonY) * 1.4) / (sunR * 4.2), 0, 1),
      });
      if (ripples.length > 44) ripples.shift();
      if (countIt) {
        count++;
        api.setScore('Ripples', count);
      }
      const nDrops = api.reducedMotion ? 2 : 5;
      for (let i = 0; i < nDrops; i++) {
        parts.spawn({
          x: rx + rand(-6, 6),
          y: ry + rand(-4, 4),
          vx: rand(-26, 26),
          vy: rand(-54, -14),
          max: rand(0.45, 1.0),
          size: rand(1.4, 3),
          color: i % 2 === 0 ? 'rgba(205,232,255,0.95)' : 'rgba(255,222,180,0.95)',
          gravity: 36,
          drag: 0.95,
          shape: 'circle',
        });
      }
      if (withSound) {
        playNote(rx, strength);
        lastSoundAt = time;
      }
    }

    pointer.onDown = (p) => {
      addRipple(p.x, p.y, 1, true);
      lastTrailX = p.x;
      lastTrailY = p.y;
      idleT = 0;
    };

    pointer.onMove = (p) => {
      if (!p.down) return;
      const steps = Math.max(1, Math.ceil(Math.hypot(p.x - p.px, p.y - p.py) / 10));
      const spacing = clamp(Math.min(layoutW, layoutH) * 0.06, 20, 38);
      for (let i = 1; i <= steps; i++) {
        const ix = p.px + ((p.x - p.px) * i) / steps;
        const iy = p.py + ((p.y - p.py) * i) / steps;
        if (Math.hypot(ix - lastTrailX, iy - lastTrailY) >= spacing) {
          const due = time - lastSoundAt >= 0.11;
          addRipple(ix, iy, 0.68, due);
          lastTrailX = ix;
          lastTrailY = iy;
          idleT = 0;
        }
      }
    };

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();
      const waterH = h - horizonY;

      // update ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.age += dt;
        const k = clamp(r.age / r.life, 0, 1);
        r.rad = r.maxR * (1 - Math.pow(1 - k, 2.4));
        if (r.age >= r.life) ripples.splice(i, 1);
      }
      // quiet idle drops keep the pond alive
      idleT += dt;
      if (idleT > 3.4) {
        idleT = 0;
        addRipple(rand(w * 0.12, w * 0.88), horizonY + rand(0.18, 0.85) * waterH, 0.5, false, false);
      }

      // ---- sky ----
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      if (pal.dark) {
        sky.addColorStop(0, '#060a22');
        sky.addColorStop(0.45, '#1b1642');
        sky.addColorStop(0.8, '#5a2b62');
        sky.addColorStop(1, '#c65a5e');
      } else {
        sky.addColorStop(0, '#141d4a');
        sky.addColorStop(0.45, '#3d3277');
        sky.addColorStop(0.8, '#8f4a7f');
        sky.addColorStop(1, '#f08a6a');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // stars
      ctx.save();
      ctx.fillStyle = '#fdf6e3';
      for (const s of stars) {
        const tw = 0.5 + 0.5 * Math.sin(t * s.sp + s.ph);
        ctx.globalAlpha = clamp(0.2 + 0.65 * tw, 0, 1) * (1 - s.y / (horizonY * 1.02));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // sun glow + disc
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(sunX, horizonY, sunR * 0.2, sunX, horizonY, sunR * 5.2);
      glow.addColorStop(0, 'rgba(255,170,110,0.5)');
      glow.addColorStop(0.35, 'rgba(255,120,96,0.2)');
      glow.addColorStop(1, 'rgba(255,90,80,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sunX - sunR * 5.2, 0, sunR * 10.4, horizonY + 1);
      ctx.beginPath();
      ctx.rect(sunX - sunR * 2, 0, sunR * 4, horizonY);
      ctx.clip();
      const disc = ctx.createLinearGradient(0, horizonY - sunR, 0, horizonY);
      disc.addColorStop(0, '#fff1c9');
      disc.addColorStop(0.6, '#ffcf8a');
      disc.addColorStop(1, '#ff8a5c');
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(sunX, horizonY, sunR, 0, TAU);
      ctx.fill();
      ctx.restore();

      // thin drifting clouds
      ctx.save();
      for (let i = 0; i < 4; i++) {
        const cy = horizonY * (0.34 + i * 0.13);
        const cx = (((i * 0.37 + 0.18 + t * 0.004 * (i % 2 ? 1 : -1)) % 1.2) + 1.2) % 1.2 * w - w * 0.1;
        const cw = w * (0.16 + (i % 3) * 0.05);
        const g = ctx.createLinearGradient(cx - cw, 0, cx + cw, 0);
        g.addColorStop(0, 'rgba(255,170,150,0)');
        g.addColorStop(0.5, i % 2 ? 'rgba(255,170,150,0.17)' : 'rgba(200,160,255,0.13)');
        g.addColorStop(1, 'rgba(255,170,150,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cw, Math.max(2.5, horizonY * 0.012), 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // distant hills
      ctx.fillStyle = pal.dark ? '#1d1740' : '#3a2c66';
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 1);
      for (let i = 0; i <= 24; i++) {
        const x = (i / 24) * w;
        const y = horizonY + 1 - (Math.sin(i * 0.4 + 4.1) * 0.5 + 0.5) * horizonY * 0.045;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, horizonY + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.dark ? '#120f2e' : '#2a2050';
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 1);
      for (let i = 0; i <= 24; i++) {
        const x = (i / 24) * w;
        const y = horizonY + 1 - (Math.sin(i * 0.55 + 1.2) * 0.5 + 0.5) * horizonY * 0.075 - Math.sin(i * 0.23) * horizonY * 0.028;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, horizonY + 1);
      ctx.closePath();
      ctx.fill();

      // ---- water ----
      const water = ctx.createLinearGradient(0, horizonY, 0, h);
      if (pal.dark) {
        water.addColorStop(0, '#3c2a5c');
        water.addColorStop(0.18, '#1c2148');
        water.addColorStop(0.6, '#0b1029');
        water.addColorStop(1, '#05070f');
      } else {
        water.addColorStop(0, '#5a3f82');
        water.addColorStop(0.18, '#2a2f66');
        water.addColorStop(0.6, '#131a3d');
        water.addColorStop(1, '#070a18');
      }
      ctx.fillStyle = water;
      ctx.fillRect(0, horizonY, w, waterH + 1);

      // ---- sun reflection column (wobbles as ripples pass) ----
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const rows = 22;
      const rowH = waterH / rows;
      for (let i = 0; i < rows; i++) {
        const f = i / (rows - 1);
        const y = horizonY + (i + 0.5) * rowH;
        const baseW = sunR * lerp(1.2, 0.42, f) * (0.75 + 0.25 * Math.sin(t * 1.8 + i * 0.85));
        let xoff = Math.sin(t * 2.3 + i * 1.35) * sunR * 0.24 * (0.4 + f);
        let boost = 0;
        for (const rp of ripples) {
          const dy = y - rp.y;
          if (Math.abs(dy) > rp.maxR + 16) continue;
          const d = Math.abs(Math.hypot(sunX - rp.x, dy) - rp.rad);
          if (d < 16) {
            const k = (1 - d / 16) * (1 - clamp(rp.age / rp.life, 0, 1)) * rp.strength;
            xoff += Math.sin(y * 0.35 + rp.x * 0.03 + rp.age * 6) * 18 * k;
            boost += k * 0.45;
          }
        }
        const a = (0.09 + 0.32 * (1 - f * 0.7)) * (0.65 + 0.35 * Math.sin(t * 2.8 + i * 1.9)) + boost;
        if (a <= 0.012) continue;
        ctx.fillStyle = `rgba(255,${Math.round(lerp(198, 150, f))},${Math.round(lerp(132, 96, f))},${clamp(a, 0, 0.85)})`;
        ctx.beginPath();
        ctx.ellipse(sunX + xoff, y, Math.max(2, baseW * (1 + boost * 0.9)), Math.max(1.2, rowH * 0.3), 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // shimmer wave lines
      ctx.save();
      ctx.lineWidth = 1.2;
      for (const wv of waves) {
        ctx.strokeStyle = `rgba(190,212,255,${wv.alpha})`;
        ctx.beginPath();
        const stepX = Math.max(14, w / 42);
        for (let x = 0; x <= w + stepX; x += stepX) {
          const yy = wv.y + Math.sin(x * wv.len + t * wv.sp + wv.ph) * wv.amp + Math.sin(x * wv.len * 2.3 - t * wv.sp * 0.7) * wv.amp * 0.4;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      // drifting highlights
      for (const m of motes) {
        m.x += m.sp * dt * 14;
        if (m.x < -12) m.x = w + 12;
        else if (m.x > w + 12) m.x = -12;
        const tw = 0.5 + 0.5 * Math.sin(t * 1.6 + m.ph);
        ctx.fillStyle = m.warm ? `rgba(255,214,170,${0.14 + 0.34 * tw})` : `rgba(190,225,255,${0.16 + 0.4 * tw})`;
        ctx.beginPath();
        ctx.ellipse(m.x, m.y + Math.sin(t * 0.7 + m.ph) * 2.5, m.size * (2.2 + tw), m.size * 0.6, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // ---- ripples ----
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const r of ripples) {
        const k = clamp(r.age / r.life, 0, 1);
        const fade = Math.pow(1 - k, 1.6) * r.strength;
        for (let ring = 0; ring < 3; ring++) {
          const rr = r.rad * (1 - ring * 0.23);
          if (rr < 2) continue;
          const ra = fade * (ring === 0 ? 0.62 : ring === 1 ? 0.34 : 0.2);
          const cr = Math.round(lerp(176, 255, r.warm));
          const cg = Math.round(lerp(214, 224, r.warm));
          const cb = Math.round(lerp(255, 190, r.warm));
          ctx.strokeStyle = `rgba(${cr},${cg},${cb},${clamp(ra, 0, 1)})`;
          ctx.lineWidth = (ring === 0 ? 2.6 : 1.6) * (1 - k * 0.55) + 0.4;
          ctx.beginPath();
          ctx.arc(r.x, r.y, rr, 0, TAU);
          ctx.stroke();
        }
        if (k < 0.22) {
          const f = 1 - k / 0.22;
          const g = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, r.maxR * 0.32);
          g.addColorStop(0, `rgba(220,238,255,${0.42 * f * r.strength})`);
          g.addColorStop(1, 'rgba(220,238,255,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.maxR * 0.32, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();

      // droplets
      parts.update(dt);
      ctx.save();
      parts.draw(ctx);
      ctx.restore();
    });

    api.hint('Tap or drag on the water — each ripple plays a note');
    return {
      destroy() {
        ripples = [];
        parts.clear();
      },
    };
  },
};

export default game;

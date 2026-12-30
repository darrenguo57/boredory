import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, seeded, TAU, easeOutCubic, roundRectPath } from '../lib/math';
import { Particles } from '../lib/particles';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const MAX_LEAN = (65 * Math.PI) / 180; // fall past ~65 degrees

interface Bldg {
  x: number;
  w: number;
  h: number;
  c: number;
  lit: number;
  rows: number;
  cols: number;
}

interface Prop {
  x: number;
  kind: number; // 0 tree, 1 lamp, 2 bush
  s: number;
  hue: number;
}

interface Streak {
  y: number;
  len: number;
  off: number;
  sp: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;
    const parts = new Particles(220);

    /* ------------------------------ layout ------------------------------ */
    let lw = 0;
    let lh = 0;
    let groundY = 380;
    let horizonY = 300;
    let curbY = 420;
    let curbH = 10;
    let charH = 160;
    let charX = 340;
    let baseSpeed = 170;
    let pxPerMeter = 36;
    let meterR = 60;
    let meterY = 180;

    const TILE = 1600;
    const PROP_TILE = 1150;

    const buildings: Bldg[] = [];
    const props: Prop[] = [];
    const streaks: Streak[] = [];
    const clouds: { x: number; y: number; s: number; sp: number }[] = [];
    {
      const rnd = seeded(918273);
      let x = 10;
      while (x < TILE - 40) {
        const w = 84 + rnd() * 110;
        const h = 0.15 + rnd() * 0.22;
        buildings.push({ x, w, h, c: Math.floor(rnd() * 3), lit: rnd(), rows: 3 + Math.floor(rnd() * 4), cols: 2 + Math.floor(rnd() * 3) });
        x += w + 14 + rnd() * 76;
      }
      let px = 40;
      while (px < PROP_TILE - 60) {
        props.push({ x: px, kind: Math.floor(rnd() * 3), s: 0.82 + rnd() * 0.42, hue: rnd() });
        px += 150 + rnd() * 190;
      }
      for (let i = 0; i < 9; i++) streaks.push({ y: 0.08 + rnd() * 0.56, len: 50 + rnd() * 130, off: rnd() * 1, sp: 0.7 + rnd() * 0.8 });
      for (let i = 0; i < 4; i++) clouds.push({ x: rnd(), y: 0.06 + rnd() * 0.22, s: 0.7 + rnd() * 0.6, sp: 0.6 + rnd() * 0.6 });
    }

    /* ------------------------------- state ------------------------------- */
    type St = 'play' | 'dead';
    let state: St = 'play';
    let best = storage.get<number>('drunk-walk:best', 0);
    let newBest = false;
    let score = 0;
    let theta = 0; // lean angle, + = forward (right)
    let omega = 0;
    let walked = 0;
    let runT = 0;
    let deadT = 0;
    let diedDir = 1;
    let time = 0;
    let wind = 0;
    let windStrength = 0;
    let windDir = 1;
    let nextGust = 3.0;
    let walkPhase = 0;
    let shake = 0;
    let flash = 0;
    let dusty = 0;
    let pointerActive = false;
    let controlX = 0;

    function computeLayout(w: number, h: number) {
      lw = w;
      lh = h;
      charH = clamp(h * 0.335, 84, 300);
      groundY = h * 0.8;
      curbY = groundY + charH * 0.1;
      curbH = clamp(charH * 0.06, 5, 15);
      horizonY = groundY - charH * 0.34;
      charX = w * 0.36;
      baseSpeed = h * 0.36;
      pxPerMeter = Math.max(8, h * 0.075);
      meterR = Math.max(30, charH * 0.4);
      meterY = groundY - charH * 1.24;
    }

    function startRun() {
      state = 'play';
      theta = 0;
      omega = 0;
      walked = 0;
      runT = 0;
      deadT = 0;
      newBest = false;
      score = 0;
      wind = 0;
      windStrength = 0;
      windDir = 1;
      nextGust = 3.0;
      walkPhase = 0;
      shake = 0;
      flash = 0;
      dusty = 0;
      parts.clear();
      api.setProgress(null);
      api.setScore('Distance (m)', 0, best || undefined);
    }

    function die() {
      if (state !== 'play') return;
      state = 'dead';
      deadT = 0;
      diedDir = theta >= 0 ? 1 : -1;
      flash = 1;
      if (!api.reducedMotion) shake = 1;
      audio.play('thud', { pitch: 0.85, gain: 0.32 });
      audio.play('error', { pitch: 0.7, gain: 0.1 });
      parts.burst(charX + diedDir * charH * 0.24, groundY, {
        count: api.reducedMotion ? 8 : 20,
        colors: ['rgba(255,255,255,0.8)', 'rgba(214,200,255,0.7)', 'rgba(160,150,200,0.6)'],
        speed: charH * 2.2,
        angle: diedDir > 0 ? 0 : Math.PI,
        spread: Math.PI * 0.9,
        life: 0.65,
        size: charH * 0.045,
        gravity: 120,
        drag: 0.93,
      });
      if (score > best) {
        best = score;
        newBest = true;
        storage.set('drunk-walk:best', best);
      }
      api.setScore('Distance (m)', score, best || undefined);
    }

    /* ------------------------------- input ------------------------------- */
    pointer.onDown = (p) => {
      if (state === 'dead') {
        if (deadT > 0.35) startRun();
        return;
      }
      controlX = p.x;
      pointerActive = true;
    };
    pointer.onMove = (p) => {
      if (p.down) {
        controlX = p.x;
        pointerActive = true;
      }
    };
    pointer.onHover = (x) => {
      controlX = x;
      pointerActive = true;
    };
    pointer.onUp = (p) => {
      if (p.type === 'touch') pointerActive = false;
    };

    /* ------------------------------ drawing ------------------------------ */
    function fillBands(w: number, h: number) {
      // sky
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, '#6aa9f2');
      sky.addColorStop(0.55, '#b9c6ff');
      sky.addColorStop(1, '#ffd9c2');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // sun
      const sx = w * 0.8;
      const sy = h * 0.15;
      const sr = Math.max(16, Math.min(w, h) * 0.075);
      const glow = ctx.createRadialGradient(sx, sy, sr * 0.3, sx, sy, sr * 4.2);
      glow.addColorStop(0, 'rgba(255,236,170,0.8)');
      glow.addColorStop(0.45, 'rgba(255,210,150,0.25)');
      glow.addColorStop(1, 'rgba(255,210,150,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 4.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff4c9';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();

      // clouds
      for (const c of clouds) {
        const span = w + 260;
        const cx = ((c.x * span + time * 9 * c.sp + walked * 0.03) % span) - 130;
        const cy = horizonY * c.y;
        const s = c.s * Math.min(w, h) * 0.1;
        ctx.fillStyle = 'rgba(255,255,255,0.82)';
        ctx.beginPath();
        ctx.arc(cx, cy, s * 0.6, 0, TAU);
        ctx.arc(cx + s * 0.62, cy - s * 0.2, s * 0.5, 0, TAU);
        ctx.arc(cx + s * 1.22, cy + s * 0.04, s * 0.56, 0, TAU);
        ctx.arc(cx + s * 0.62, cy + s * 0.2, s * 0.64, 0, TAU);
        ctx.fill();
      }
    }

    function drawBuildings() {
      const mod = ((walked * 0.2) % TILE + TILE) % TILE;
      const cols = [
        ['#8776e6', '#6a5cc4'],
        ['#6f86e8', '#566bc9'],
        ['#9a7de0', '#7a60c0'],
      ];
      const reps = Math.ceil(lw / TILE) + 1;
      for (let rep = -1; rep <= reps; rep++) {
        const ox = rep * TILE - mod;
        for (const b of buildings) {
          const bx = ox + b.x;
          if (bx + b.w < -12 || bx > lw + 12) continue;
          const bh = b.h * lh + charH * 0.2;
          const by = horizonY - bh;
          const g = ctx.createLinearGradient(0, by, 0, horizonY);
          g.addColorStop(0, cols[b.c][0]);
          g.addColorStop(1, cols[b.c][1]);
          ctx.fillStyle = g;
          roundRectPath(ctx, bx, by, b.w, bh + 8, Math.min(8, b.w * 0.12));
          ctx.fill();
          // roof cap
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          roundRectPath(ctx, bx + 4, by + 3, b.w - 8, Math.max(3, b.w * 0.045), 3);
          ctx.fill();
          // windows
          const padX = b.w * 0.14;
          const cw = (b.w - padX * 2) / b.cols;
          const chh = (bh - padX) / b.rows;
          const ww = cw * 0.56;
          const wh = Math.min(chh * 0.5, cw * 0.7);
          for (let r = 0; r < b.rows; r++) {
            for (let c = 0; c < b.cols; c++) {
              const k = (r * 7 + c * 13 + Math.floor(b.lit * 100)) % 5;
              const lit = k < 3;
              ctx.fillStyle = lit ? 'rgba(255,224,130,0.82)' : 'rgba(70,64,140,0.5)';
              const wx = bx + padX + c * cw + (cw - ww) / 2;
              const wy = by + padX * 0.6 + r * chh + chh * 0.26;
              roundRectPath(ctx, wx, wy, ww, wh, Math.min(3, ww * 0.25));
              ctx.fill();
            }
          }
        }
      }
    }

    function drawStreet() {
      // sidewalk
      const sw = ctx.createLinearGradient(0, horizonY, 0, curbY);
      sw.addColorStop(0, '#b7aee0');
      sw.addColorStop(1, '#d9d2f4');
      ctx.fillStyle = sw;
      ctx.fillRect(0, horizonY, lw, curbY - horizonY);

      // sidewalk joints scrolling
      const jointGap = Math.max(54, charH * 0.42);
      const jOff = ((walked * 0.86) % jointGap + jointGap) % jointGap;
      ctx.strokeStyle = 'rgba(110,98,170,0.35)';
      ctx.lineWidth = Math.max(1.5, charH * 0.012);
      for (let x = -jOff; x < lw + jointGap; x += jointGap) {
        ctx.beginPath();
        ctx.moveTo(x, horizonY);
        ctx.lineTo(x - charH * 0.12, curbY);
        ctx.stroke();
      }
      // horizon soft shadow
      ctx.fillStyle = 'rgba(70,58,128,0.22)';
      ctx.fillRect(0, horizonY, lw, Math.max(2, charH * 0.02));

      // curb
      const cg = ctx.createLinearGradient(0, curbY, 0, curbY + curbH);
      cg.addColorStop(0, '#f2eefc');
      cg.addColorStop(0.5, '#c9c0e8');
      cg.addColorStop(1, '#8f85bf');
      ctx.fillStyle = cg;
      ctx.fillRect(0, curbY, lw, curbH);
      // curb joints
      const cGap = Math.max(80, charH * 0.62);
      const cOff = ((walked * 0.95) % cGap + cGap) % cGap;
      ctx.fillStyle = 'rgba(90,78,150,0.3)';
      for (let x = -cOff; x < lw + cGap; x += cGap) {
        ctx.fillRect(x, curbY, Math.max(2, charH * 0.016), curbH);
      }

      // road
      const ry = curbY + curbH;
      const rg = ctx.createLinearGradient(0, ry, 0, lh);
      rg.addColorStop(0, '#4d4670');
      rg.addColorStop(1, '#2a2545');
      ctx.fillStyle = rg;
      ctx.fillRect(0, ry, lw, lh - ry);

      // lane dashes
      const laneY = ry + (lh - ry) * 0.62;
      const dashW = Math.max(34, lh * 0.075);
      const dashGap = dashW * 1.8;
      const dOff = ((walked * 1.08) % dashGap + dashGap) % dashGap;
      ctx.fillStyle = 'rgba(255,224,130,0.78)';
      const dashH = Math.max(4, lh * 0.014);
      for (let x = -dOff; x < lw + dashGap; x += dashGap) {
        roundRectPath(ctx, x, laneY, dashW, dashH, dashH / 2);
        ctx.fill();
      }
      // purple neon edge on the road
      ctx.fillStyle = 'rgba(191,90,242,0.28)';
      ctx.fillRect(0, ry, lw, Math.max(2, lh * 0.006));
    }

    function drawProps() {
      const mod = ((walked * 0.82) % PROP_TILE + PROP_TILE) % PROP_TILE;
      const baseY = horizonY + (groundY - horizonY) * 0.62;
      const reps = Math.ceil(lw / PROP_TILE) + 1;
      for (let rep = -1; rep <= reps; rep++) {
        const ox = rep * PROP_TILE - mod;
        for (const p of props) {
          const x = ox + p.x;
          if (x < -charH || x > lw + charH) continue;
          const s = p.s * charH;
          if (p.kind === 1) {
            // lamp post
            ctx.strokeStyle = '#4a4272';
            ctx.lineWidth = Math.max(2.5, s * 0.045);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(x, baseY);
            ctx.lineTo(x, baseY - s * 0.82);
            ctx.quadraticCurveTo(x, baseY - s * 0.94, x + s * 0.12, baseY - s * 0.94);
            ctx.stroke();
            const lx = x + s * 0.14;
            const ly = baseY - s * 0.9;
            const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, s * 0.34);
            lg.addColorStop(0, 'rgba(255,238,170,0.8)');
            lg.addColorStop(1, 'rgba(255,238,170,0)');
            ctx.fillStyle = lg;
            ctx.beginPath();
            ctx.arc(lx, ly, s * 0.34, 0, TAU);
            ctx.fill();
            ctx.fillStyle = '#ffe9a3';
            ctx.beginPath();
            ctx.ellipse(lx, ly + s * 0.02, s * 0.07, s * 0.05, 0, 0, TAU);
            ctx.fill();
          } else {
            // tree or bush
            const th = p.kind === 0 ? s * 0.62 : s * 0.28;
            if (p.kind === 0) {
              ctx.strokeStyle = '#6b4a3a';
              ctx.lineWidth = Math.max(3, s * 0.07);
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(x, baseY);
              ctx.lineTo(x, baseY - th);
              ctx.stroke();
            }
            const cy = baseY - th - s * 0.16;
            const r = p.kind === 0 ? s * 0.3 : s * 0.2;
            const g = ctx.createRadialGradient(x - r * 0.3, cy - r * 0.35, r * 0.15, x, cy, r * 1.15);
            if (p.hue > 0.5) {
              g.addColorStop(0, '#9ef0a8');
              g.addColorStop(0.6, '#4fbf6c');
              g.addColorStop(1, '#2c8a50');
            } else {
              g.addColorStop(0, '#ffd6a0');
              g.addColorStop(0.6, '#f0a45c');
              g.addColorStop(1, '#b86b32');
            }
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, cy, r, 0, TAU);
            ctx.arc(x - r * 0.6, cy + r * 0.3, r * 0.72, 0, TAU);
            ctx.arc(x + r * 0.62, cy + r * 0.26, r * 0.68, 0, TAU);
            ctx.fill();
          }
        }
      }
    }

    function drawWind(w: number, h: number) {
      if (windStrength < 0.25) return;
      const amt = clamp(windStrength / 3.6, 0, 1);
      ctx.save();
      ctx.lineCap = 'round';
      for (const s of streaks) {
        const speed = 520 + s.sp * 480;
        const span = w + 320;
        let x = (s.off * span + windDir * time * speed * s.sp) % span;
        if (x < 0) x += span;
        x -= 160;
        const y = s.y * horizonY + Math.sin(time * 2 + s.off * 9) * 8;
        const len = s.len * (0.5 + amt * 0.9);
        ctx.strokeStyle = `rgba(255,255,255,${0.16 + amt * 0.42})`;
        ctx.lineWidth = Math.max(1.5, h * 0.004);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + windDir * len * 0.5, y - 7, x + windDir * len, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawCharacter() {
      const H = charH;
      const dead = state === 'dead';
      // ground shadow
      ctx.save();
      ctx.fillStyle = 'rgba(30,20,60,0.3)';
      ctx.beginPath();
      ctx.ellipse(charX, groundY + H * 0.03, H * 0.24, H * 0.055, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(charX, groundY);
      ctx.rotate(theta);

      const stride = dead ? 0 : Math.sin(walkPhase) * H * 0.115;
      const liftL = dead ? 0 : Math.max(0, Math.cos(walkPhase)) * H * 0.06;
      const liftR = dead ? 0 : Math.max(0, -Math.cos(walkPhase)) * H * 0.06;

      // legs
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#3a1d5e';
      ctx.lineWidth = Math.max(5, H * 0.085);
      ctx.beginPath();
      ctx.moveTo(-H * 0.065, -H * 0.4);
      ctx.lineTo(stride - H * 0.02, -liftR - H * 0.055);
      ctx.moveTo(H * 0.065, -H * 0.4);
      ctx.lineTo(-stride + H * 0.02, -liftL - H * 0.055);
      ctx.stroke();
      // shoes
      ctx.fillStyle = '#231040';
      for (const s of [-1, 1]) {
        const fx = s * stride * -1;
        const fy = -(s > 0 ? liftL : liftR) - H * 0.04;
        ctx.beginPath();
        ctx.ellipse(fx, fy, H * 0.085, H * 0.045, 0, 0, TAU);
        ctx.fill();
      }

      // arms (behind the torso edges)
      const flail = clamp(omega * 0.24, -0.9, 0.9) + Math.sin(walkPhase * 0.5) * 0.12;
      const armRaise = clamp(Math.abs(theta) / 0.7, 0, 1);
      const handL = { x: -H * (0.42 + armRaise * 0.1), y: -H * 0.66 - flail * H * 0.16 - armRaise * H * 0.1 };
      const handR = { x: H * (0.42 + armRaise * 0.1), y: -H * 0.66 + flail * H * 0.16 - armRaise * H * 0.1 };
      ctx.strokeStyle = '#8a3fe0';
      ctx.lineWidth = Math.max(5, H * 0.078);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-H * 0.155, -H * 0.66);
      ctx.quadraticCurveTo(-H * 0.3, -H * 0.7 - flail * H * 0.05, handL.x, handL.y);
      ctx.moveTo(H * 0.155, -H * 0.66);
      ctx.quadraticCurveTo(H * 0.3, -H * 0.7 + flail * H * 0.05, handR.x, handR.y);
      ctx.stroke();
      // hands
      ctx.fillStyle = '#ffd9bd';
      for (const hd of [handL, handR]) {
        ctx.beginPath();
        ctx.arc(hd.x, hd.y, H * 0.052, 0, TAU);
        ctx.fill();
      }

      // torso (hoodie)
      const tg = ctx.createLinearGradient(-H * 0.18, -H * 0.8, H * 0.18, -H * 0.34);
      tg.addColorStop(0, '#e0b3ff');
      tg.addColorStop(0.42, '#bf5af2');
      tg.addColorStop(1, '#7a2fd0');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.ellipse(0, -H * 0.56, H * 0.18, H * 0.235, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(58,20,104,0.5)';
      ctx.lineWidth = Math.max(1.5, H * 0.016);
      ctx.stroke();
      // belly pocket
      ctx.strokeStyle = 'rgba(58,20,104,0.45)';
      ctx.lineWidth = Math.max(1.5, H * 0.018);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -H * 0.44, H * 0.1, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
      // highlight
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.beginPath();
      ctx.ellipse(-H * 0.07, -H * 0.63, H * 0.05, H * 0.12, 0.25, 0, TAU);
      ctx.fill();

      // hood collar
      ctx.fillStyle = '#9a45e6';
      ctx.beginPath();
      ctx.ellipse(0, -H * 0.75, H * 0.125, H * 0.06, 0, 0, TAU);
      ctx.fill();

      // head
      const hy = -H * 0.88;
      const hr = H * 0.14;
      const hg = ctx.createRadialGradient(hr * 0.3, hy - hr * 0.35, hr * 0.15, 0, hy, hr * 1.15);
      hg.addColorStop(0, '#fff0e0');
      hg.addColorStop(0.55, '#ffd4b0');
      hg.addColorStop(1, '#eaa97e');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, hy, hr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,66,44,0.42)';
      ctx.lineWidth = Math.max(1.4, H * 0.014);
      ctx.stroke();

      // hair swoop
      ctx.fillStyle = '#3d2458';
      ctx.beginPath();
      ctx.arc(0, hy - hr * 0.12, hr * 0.98, Math.PI * 1.04, Math.PI * 1.96);
      ctx.quadraticCurveTo(hr * 0.5, hy - hr * 0.72, hr * 0.1, hy - hr * 0.62);
      ctx.quadraticCurveTo(-hr * 0.3, hy - hr * 0.5, -hr * 0.96, hy - hr * 0.12);
      ctx.closePath();
      ctx.fill();

      // ear
      ctx.fillStyle = '#f7c29b';
      ctx.beginPath();
      ctx.arc(-hr * 0.92, hy + hr * 0.08, hr * 0.24, 0, TAU);
      ctx.fill();

      // cheeks
      ctx.fillStyle = 'rgba(255,120,120,0.36)';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(s * hr * 0.48 + hr * 0.1, hy + hr * 0.34, hr * 0.22, hr * 0.15, 0, 0, TAU);
        ctx.fill();
      }

      // eyes (looking forward-right)
      const wide = clamp((Math.abs(theta) - 0.45) / 0.4, 0, 1);
      const er = hr * (0.17 + wide * 0.05);
      for (const s of [-1, 1]) {
        const ex = s * hr * 0.36 + hr * 0.16;
        const ey = hy - hr * 0.06;
        if (dead) {
          ctx.strokeStyle = '#3a2030';
          ctx.lineWidth = Math.max(2, hr * 0.12);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ex - er, ey - er);
          ctx.lineTo(ex + er, ey + er);
          ctx.moveTo(ex + er, ey - er);
          ctx.lineTo(ex - er, ey + er);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex, ey, er * 1.25, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#2b1a3a';
          ctx.beginPath();
          ctx.arc(ex + hr * 0.08, ey + er * 0.1, er * 0.72, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath();
          ctx.arc(ex + hr * 0.05, ey - er * 0.14, er * 0.28, 0, TAU);
          ctx.fill();
          // worried brow
          ctx.strokeStyle = '#3d2458';
          ctx.lineWidth = Math.max(1.6, hr * 0.1);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ex - s * er * 0.9, ey - er * 1.75 - wide * er * 0.3);
          ctx.lineTo(ex + s * er * 1.05, ey - er * 1.35);
          ctx.stroke();
        }
      }

      // mouth
      ctx.strokeStyle = '#5a2e20';
      ctx.lineWidth = Math.max(2, hr * 0.13);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (dead) {
        ctx.arc(hr * 0.18, hy + hr * 0.46, hr * 0.2, Math.PI * 1.1, Math.PI * 1.9);
      } else if (wide > 0.35) {
        ctx.ellipse(hr * 0.18, hy + hr * 0.46, hr * 0.16, hr * 0.2, 0, 0, TAU);
      } else {
        ctx.moveTo(hr * 0.02, hy + hr * 0.46);
        ctx.quadraticCurveTo(hr * 0.16, hy + hr * 0.58, hr * 0.3, hy + hr * 0.46);
        ctx.quadraticCurveTo(hr * 0.42, hy + hr * 0.36, hr * 0.54, hy + hr * 0.44);
      }
      ctx.stroke();

      // sweat drop when struggling
      if (!dead && wide > 0.3) {
        ctx.fillStyle = 'rgba(140,210,255,0.9)';
        const dx = -hr * 1.15;
        const dy = hy - hr * 0.45 + Math.sin(time * 5) * hr * 0.12;
        ctx.beginPath();
        ctx.moveTo(dx, dy - hr * 0.34);
        ctx.quadraticCurveTo(dx + hr * 0.24, dy + hr * 0.06, dx, dy + hr * 0.2);
        ctx.quadraticCurveTo(dx - hr * 0.24, dy + hr * 0.06, dx, dy - hr * 0.34);
        ctx.fill();
      }

      ctx.restore();
    }

    function drawMeter() {
      const cx = charX;
      const cy = meterY;
      const R = meterR;
      const a0 = -Math.PI / 2;
      ctx.save();
      ctx.lineCap = 'round';

      // backing arc
      ctx.strokeStyle = 'rgba(24,16,52,0.45)';
      ctx.lineWidth = Math.max(7, R * 0.17);
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0 - MAX_LEAN, a0 + MAX_LEAN);
      ctx.stroke();

      // coloured zones
      const zones: [number, number, string][] = [
        [-1, -0.6, '#ff453a'],
        [-0.6, -0.32, '#ffd60a'],
        [-0.32, 0.32, '#30d158'],
        [0.32, 0.6, '#ffd60a'],
        [0.6, 1, '#ff453a'],
      ];
      ctx.lineWidth = Math.max(4, R * 0.09);
      for (const [za, zb, col] of zones) {
        ctx.strokeStyle = col;
        ctx.beginPath();
        ctx.arc(cx, cy, R, a0 + za * MAX_LEAN, a0 + zb * MAX_LEAN);
        ctx.stroke();
      }

      // ticks at the danger angles
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = Math.max(1.5, R * 0.035);
      for (const s of [-1, 1]) {
        const a = a0 + s * MAX_LEAN;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * R * 1.08, cy + Math.sin(a) * R * 1.08);
        ctx.lineTo(cx + Math.cos(a) * R * 1.3, cy + Math.sin(a) * R * 1.3);
        ctx.stroke();
      }

      // needle
      const th = clamp(theta, -MAX_LEAN * 1.1, MAX_LEAN * 1.1);
      const na = a0 + th;
      const nx = cx + Math.cos(na) * R * 0.9;
      const ny = cy + Math.sin(na) * R * 0.9;
      ctx.strokeStyle = Math.abs(theta) > MAX_LEAN * 0.72 ? '#ff6b61' : '#ffffff';
      ctx.lineWidth = Math.max(3, R * 0.075);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(na) * R * 0.18, cy + Math.sin(na) * R * 0.18);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.13, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2a1d4d';
      ctx.beginPath();
      ctx.arc(cx, cy, R * 0.065, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawGustTag(w: number) {
      if (windStrength < 0.6 || state !== 'play') return;
      const a = clamp(windStrength / 3, 0, 1) * 0.9;
      const fs = Math.max(12, Math.min(w, lh) * 0.03);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${fs}px ${FONT}`;
      const label = windDir > 0 ? 'GUST  →' : '←  GUST';
      const gx = w / 2;
      const gy = Math.max(fs * 1.6, lh * 0.085);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(30,18,66,0.6)';
      ctx.strokeText(label, gx, gy);
      ctx.fillStyle = '#fff3c4';
      ctx.fillText(label, gx, gy);
      ctx.restore();
    }

    function drawOverlay(w: number, h: number) {
      if (state !== 'dead' || deadT < 0.2) return;
      const k = easeOutCubic(clamp((deadT - 0.2) / 0.3, 0, 1));
      ctx.fillStyle = `rgba(16,10,40,${0.46 * k})`;
      ctx.fillRect(0, 0, w, h);

      const pw = Math.min(w * 0.8, 380);
      const ph = Math.min(h * 0.58, 256);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2 - (1 - k) * 16;
      const u = Math.min(pw, ph);
      ctx.save();
      ctx.globalAlpha = k;

      roundRectPath(ctx, px, py, pw, ph, Math.min(26, ph * 0.14));
      ctx.fillStyle = 'rgba(20,13,46,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(191,90,242,0.22)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(220,170,255,0.65)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const cx = w / 2;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = '#d9a6ff';
      ctx.font = `800 ${Math.max(14, u * 0.12)}px ${FONT}`;
      ctx.fillText('WIPEOUT!', cx, py + ph * 0.19);

      ctx.fillStyle = '#faf5ff';
      ctx.font = `800 ${Math.max(24, u * 0.25)}px ${FONT}`;
      ctx.fillText(`${score} m`, cx, py + ph * 0.44);

      ctx.fillStyle = newBest ? '#ffd166' : 'rgba(228,214,250,0.8)';
      ctx.font = `600 ${Math.max(11, u * 0.078)}px ${FONT}`;
      ctx.fillText(newBest ? '★ New best distance!' : `Best ${best} m`, cx, py + ph * 0.62);

      const blink = 0.6 + 0.4 * Math.sin(time * 4.4);
      ctx.fillStyle = `rgba(246,240,255,${blink})`;
      ctx.font = `700 ${Math.max(12, u * 0.085)}px ${FONT}`;
      ctx.fillText('Tap to restart', cx, py + ph * 0.79);

      ctx.fillStyle = 'rgba(228,214,250,0.55)';
      ctx.font = `600 ${Math.max(10, u * 0.062)}px ${FONT}`;
      ctx.fillText('or press Space', cx, py + ph * 0.91);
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
        runT += dt;
        const metersF = walked / pxPerMeter;
        const diff = clamp(metersF / 170, 0, 1);
        const grace = clamp((runT - 2.4) / 1.6, 0, 1);
        const graceS = grace * grace * (3 - 2 * grace);

        // input: keys take priority, then pointer, else auto-balance
        let off: number | null = null;
        const kd = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        if (kd !== 0) off = kd;
        else if (pointerActive) off = clamp((controlX - lw * 0.5) / (lw * 0.5), -1, 1);

        // gusts
        nextGust -= dt;
        if (nextGust <= 0 && runT > 2.6) {
          const mag = lerp(1.5, 4.5, diff) * rand(0.78, 1.22);
          windDir = Math.random() < 0.5 ? -1 : 1;
          wind = windDir * mag;
          windStrength = mag;
          nextGust = rand(1.05, 2.1) * lerp(1.12, 0.78, diff);
          audio.play('whoosh', { pitch: rand(0.8, 1.2), gain: 0.15 });
        }
        wind *= Math.exp(-dt * 2.1);
        windStrength *= Math.exp(-dt * 2.3);

        const noiseAmp = lerp(0.45, 2.3, diff);
        const noise = (Math.sin(time * 3.1 + 0.5) + Math.sin(time * 1.73 + 2.2) * 0.62 + Math.sin(time * 4.7 + 1.1) * 0.3) * noiseAmp;

        let K: number;
        let G: number;
        let target: number;
        if (off !== null) {
          target = off * 0.62;
          K = lerp(27, 17, diff);
          G = lerp(6.5, 8.5, diff);
        } else {
          // gentle auto-balance for the opening seconds, then it fades and the wobble wins
          K = lerp(30, 4.2, graceS);
          G = lerp(2.2, 7.5, graceS);
          target = clamp(-wind * 0.16 + Math.sin(time * 1.9) * 0.07, -0.4, 0.4) * (1 - graceS * 0.55);
        }
        const disturb = (wind + noise) * lerp(0.25, 1, graceS);
        const acc = -K * (theta - target) + G * Math.sin(theta) + disturb - 5.5 * omega;
        omega += acc * dt;
        theta += omega * dt;

        // walking scroll
        const speedK = clamp(0.55 + 0.75 * theta, 0.22, 1.4);
        const step = baseSpeed * speedK * dt;
        walked += step;
        walkPhase += dt * (4.4 + 6.2 * speedK);

        // foot dust
        dusty += dt;
        if (dusty > 0.13 && !api.reducedMotion) {
          dusty = 0;
          parts.spawn({
            x: charX - charH * 0.12 + rand(-charH * 0.06, charH * 0.06),
            y: groundY - charH * 0.01,
            vx: -baseSpeed * rand(0.35, 0.7),
            vy: -rand(6, 30),
            max: rand(0.35, 0.6),
            size: charH * rand(0.025, 0.045),
            color: 'rgba(236,230,255,0.55)',
            gravity: -20,
            drag: 0.93,
            shape: 'circle',
          });
        }
        // sweat droplets when over-leaning
        if (Math.abs(theta) > 0.72 && Math.random() < dt * 9) {
          parts.spawn({
            x: charX + Math.sin(theta) * charH * 0.95 + rand(-charH * 0.08, charH * 0.08),
            y: groundY - Math.cos(theta) * charH * 0.95,
            vx: -baseSpeed * rand(0.4, 0.9) + (theta > 0 ? charH * 0.6 : -charH * 0.6),
            vy: -rand(40, 140),
            max: rand(0.35, 0.5),
            size: charH * 0.028,
            color: 'rgba(140,210,255,0.9)',
            gravity: 420,
            drag: 0.97,
            shape: 'circle',
          });
        }

        // score
        const m = Math.floor(metersF);
        if (m !== score) {
          score = m;
          api.setScore('Distance (m)', score, best || undefined);
        }

        if (Math.abs(theta) > MAX_LEAN) die();
      } else {
        deadT += dt;
        theta = lerp(theta, diedDir * Math.PI * 0.47, 1 - Math.exp(-dt * 11));
        omega = 0;
        if (deadT > 0.35 && keys.consume('Space', 'Enter')) startRun();
      }
      if (shake > 0) shake = Math.max(0, shake - dt * 3.2);
      if (flash > 0) flash = Math.max(0, flash - dt * 3.4);
      parts.update(dt);

      /* ------------------------------- draw ------------------------------ */
      fillBands(w, h);
      drawBuildings();
      drawStreet();
      drawProps();
      drawWind(w, h);

      const shx = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 12 * shake : 0;
      const shy = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 12 * shake : 0;
      ctx.save();
      ctx.translate(shx, shy);
      drawCharacter();
      parts.draw(ctx);
      ctx.restore();

      drawMeter();
      drawGustTag(w);

      if (flash > 0.01) {
        ctx.fillStyle = `rgba(255,255,255,${flash * 0.28})`;
        ctx.fillRect(0, 0, w, h);
      }
      drawOverlay(w, h);
    });

    api.hint('Move mouse or finger left / right of centre — or use ← → to keep your balance');
    return {
      destroy() {
        parts.clear();
      },
    };
  },
};

export default game;

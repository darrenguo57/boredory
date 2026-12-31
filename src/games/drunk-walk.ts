import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, seeded, TAU, easeOutCubic, roundRectPath } from '../lib/math';
import { Particles } from '../lib/particles';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const MAX_LEAN = (65 * Math.PI) / 180; // fall past ~65 degrees

/** World-space depth that maps to the horizon (px). */
const VIEW = 3400;
const PATTERN = 4600;

interface Bldg {
  z: number;
  side: number; // -1 left, +1 right
  w: number;
  h: number;
  c: number;
  lit: number;
  rows: number;
  cols: number;
}

interface Lamp {
  z: number;
  side: number;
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
    const parts = new Particles(240);

    /* ------------------------------ layout ------------------------------ */
    let lw = 0;
    let lh = 0;
    let vx = 200; // vanishing point x
    let vy = 100; // horizon y
    let bottomY = 400;
    let roadHalfB = 180; // half width of the road at the bottom edge
    let charH = 160;
    let baseSpeed = 170;
    let pxPerMeter = 36;
    let meterR = 60;
    let meterY = 80;

    const buildings: Bldg[] = [];
    const lamps: Lamp[] = [];
    const streaks: Streak[] = [];
    const clouds: { x: number; y: number; s: number; sp: number }[] = [];
    {
      const rnd = seeded(918273);
      let z = 0;
      while (z < PATTERN) {
        for (const side of [-1, 1]) {
          if (rnd() < 0.72) {
            buildings.push({
              z: z + rnd() * 120,
              side,
              w: 220 + rnd() * 260,
              h: 420 + rnd() * 720,
              c: Math.floor(rnd() * 3),
              lit: rnd(),
              rows: 4 + Math.floor(rnd() * 5),
              cols: 3 + Math.floor(rnd() * 3),
            });
          }
        }
        z += 260 + rnd() * 180;
      }
      for (let zz = 180; zz < PATTERN; zz += 560) {
        lamps.push({ z: zz, side: (zz / 560) % 2 < 1 ? -1 : 1 });
        lamps.push({ z: zz + 280, side: (zz / 560) % 2 < 1 ? 1 : -1 });
      }
      for (let i = 0; i < 9; i++) streaks.push({ y: 0.08 + rnd() * 0.6, len: 50 + rnd() * 130, off: rnd(), sp: 0.7 + rnd() * 0.8 });
      for (let i = 0; i < 4; i++) clouds.push({ x: rnd(), y: 0.05 + rnd() * 0.16, s: 0.7 + rnd() * 0.6, sp: 0.6 + rnd() * 0.6 });
    }

    /* ------------------------------- state ------------------------------- */
    type St = 'play' | 'dead';
    let state: St = 'play';
    let best = storage.get<number>('drunk-walk:best', 0);
    let newBest = false;
    let score = 0;
    let theta = 0; // lean angle, + = forward/right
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
      vy = h * 0.3;
      vx = w * 0.5;
      bottomY = h * 1.04;
      roadHalfB = w * 0.52;
      charH = clamp(h * 0.33, 88, 300);
      baseSpeed = h * 0.36;
      pxPerMeter = Math.max(8, h * 0.075);
      meterR = Math.max(28, Math.min(charH * 0.4, w * 0.11));
      meterY = vy * 0.42 + meterR * 0.4;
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
      api.feel.hitStop(0.08);
      api.feel.haptic(24);
      audio.play('thud', { pitch: 0.85, gain: 0.32 });
      audio.play('error', { pitch: 0.7, gain: 0.1 });
      parts.burst(vx + diedDir * charH * 0.24, lh * 0.86, {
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

    /** depth factor for an object `dist` world px ahead: 1 = at the camera, 0 = horizon */
    function depthAt(dist: number) {
      return clamp(1 - dist / VIEW, 0, 1);
    }
    function screenY(d: number) {
      return vy + (bottomY - vy) * d;
    }

    function drawSky(w: number, h: number) {
      const sky = ctx.createLinearGradient(0, 0, 0, vy + 4);
      sky.addColorStop(0, '#153a72');
      sky.addColorStop(0.45, '#3f6fb5');
      sky.addColorStop(0.78, '#8d6fc0');
      sky.addColorStop(1, '#f0a58a');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // sun low on the horizon
      const sx = w * 0.72;
      const sy = vy * 0.92;
      const sr = Math.max(14, Math.min(w, h) * 0.06);
      const glow = ctx.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 5.5);
      glow.addColorStop(0, 'rgba(255,232,168,0.85)');
      glow.addColorStop(0.3, 'rgba(255,186,128,0.35)');
      glow.addColorStop(1, 'rgba(255,168,120,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 5.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();

      // clouds
      for (const c of clouds) {
        const span = w + 300;
        const cx = ((c.x * span + time * 8 * c.sp) % span) - 150;
        const cy = vy * c.y * 1.5 + 16;
        const s = c.s * Math.min(w, h) * 0.085;
        ctx.fillStyle = 'rgba(255,238,236,0.42)';
        ctx.beginPath();
        ctx.arc(cx, cy, s * 0.6, 0, TAU);
        ctx.arc(cx + s * 0.62, cy - s * 0.2, s * 0.5, 0, TAU);
        ctx.arc(cx + s * 1.22, cy + s * 0.04, s * 0.56, 0, TAU);
        ctx.arc(cx + s * 0.62, cy + s * 0.2, s * 0.64, 0, TAU);
        ctx.fill();
      }

      // distant skyline silhouette
      const rnd = seeded(4242);
      ctx.fillStyle = 'rgba(46, 38, 86, 0.72)';
      let bx = -20;
      while (bx < w + 20) {
        const bw = 14 + rnd() * 34;
        const bh = 10 + rnd() * 46;
        ctx.fillRect(bx, vy - bh, bw, bh + 3);
        bx += bw + 3 + rnd() * 8;
      }
      // haze band at the horizon
      const haze = ctx.createLinearGradient(0, vy - 26, 0, vy + 12);
      haze.addColorStop(0, 'rgba(255, 190, 160, 0)');
      haze.addColorStop(1, 'rgba(255, 200, 170, 0.5)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, vy - 26, w, 40);
    }

    function drawGround() {
      // ground plane
      const g = ctx.createLinearGradient(0, vy, 0, lh);
      g.addColorStop(0, '#4a3f7a');
      g.addColorStop(0.35, '#332b5c');
      g.addColorStop(1, '#211a3f');
      ctx.fillStyle = g;
      ctx.fillRect(0, vy, lw, lh - vy);

      // road (perspective wedge to the vanishing point)
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      ctx.lineTo(vx - roadHalfB, bottomY);
      ctx.lineTo(vx + roadHalfB, bottomY);
      ctx.closePath();
      const rg = ctx.createLinearGradient(0, vy, 0, lh);
      rg.addColorStop(0, '#3b3466');
      rg.addColorStop(0.45, '#292347');
      rg.addColorStop(1, '#161230');
      ctx.fillStyle = rg;
      ctx.fill();

      // sidewalks on both sides
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.lineTo(vx + side * roadHalfB, bottomY);
        ctx.lineTo(vx + side * roadHalfB * 1.36, bottomY);
        ctx.closePath();
        const sg = ctx.createLinearGradient(0, vy, 0, lh);
        sg.addColorStop(0, '#514683');
        sg.addColorStop(1, '#2d2654');
        ctx.fillStyle = sg;
        ctx.fill();
        // curb highlight
        ctx.strokeStyle = 'rgba(214,196,255,0.55)';
        ctx.lineWidth = Math.max(1.2, lh * 0.0022);
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.lineTo(vx + side * roadHalfB, bottomY);
        ctx.stroke();
      }

      // cross seams (motion cue)
      const seamGap = 300;
      const first = Math.ceil(walked / seamGap) * seamGap;
      for (let s = 0; s < 9; s++) {
        const dist = first + s * seamGap - walked;
        const d = depthAt(dist);
        if (d <= 0.02) continue;
        const y = screenY(d);
        const half = roadHalfB * d;
        ctx.strokeStyle = `rgba(190,170,255,${0.05 + d * 0.16})`;
        ctx.lineWidth = Math.max(0.8, 1.4 * d);
        ctx.beginPath();
        ctx.moveTo(vx - half, y);
        ctx.lineTo(vx + half, y);
        ctx.stroke();
      }

      // lane dashes
      const dashGap = 240;
      const dashLen = 96;
      const firstDash = Math.ceil(walked / dashGap) * dashGap;
      for (let i = 0; i < 12; i++) {
        const dist = firstDash + i * dashGap - walked;
        const dNear = depthAt(dist);
        const dFar = depthAt(dist + dashLen);
        if (dNear <= 0.02) continue;
        const y0 = screenY(dNear);
        const y1 = screenY(dFar);
        const wNear = Math.max(1, 7 * dNear);
        const wFar = Math.max(0.6, 7 * Math.max(dFar, 0.001));
        ctx.fillStyle = `rgba(255,224,130,${0.25 + dNear * 0.55})`;
        ctx.beginPath();
        ctx.moveTo(vx - wFar, y1);
        ctx.lineTo(vx + wFar, y1);
        ctx.lineTo(vx + wNear, y0);
        ctx.lineTo(vx - wNear, y0);
        ctx.closePath();
        ctx.fill();
      }
    }

    function drawBuildings() {
      const cols = [
        ['#8f7df0', '#4c3f9e'],
        ['#5f7ce8', '#33489c'],
        ['#a06fe0', '#57369c'],
      ];
      // draw far ones first so near ones overlap correctly
      const list: { b: Bldg; dist: number }[] = [];
      for (const b of buildings) {
        const dist = (((b.z - walked) % PATTERN) + PATTERN) % PATTERN;
        if (dist > VIEW * 0.995) continue;
        list.push({ b, dist });
      }
      list.sort((a, c) => c.dist - a.dist);
      for (const { b, dist } of list) {
        const d = depthAt(dist);
        if (d <= 0.012) continue;
        const gy = screenY(d);
        const groundX = vx + b.side * (roadHalfB * 1.34) * d;
        const bw = b.w * d * 0.9;
        const bh = b.h * d * 0.52;
        const bx = b.side < 0 ? groundX - bw : groundX;
        const by = gy - bh;
        if (bx > lw + 40 || bx + bw < -40) continue;

        // facade
        const g = ctx.createLinearGradient(bx, by, bx + bw * 0.4, by + bh);
        g.addColorStop(0, cols[b.c][0]);
        g.addColorStop(1, cols[b.c][1]);
        ctx.fillStyle = g;
        ctx.fillRect(bx, by, bw, bh);
        // rim light (sun is on the right)
        ctx.fillStyle = b.side < 0 ? 'rgba(255,190,150,0.16)' : 'rgba(255,214,170,0.3)';
        ctx.fillRect(b.side < 0 ? bx + bw - bw * 0.1 : bx, by, bw * 0.1, bh);
        // roof cap
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(bx, by, bw, Math.max(1.5, bh * 0.03));

        // windows
        const padX = bw * 0.16;
        const cellW = (bw - padX * 2) / b.cols;
        const cellH = (bh - padX) / b.rows;
        const ww = cellW * 0.56;
        const wh = Math.min(cellH * 0.5, ww * 1.2);
        if (ww > 0.8 && wh > 0.8) {
          for (let r = 0; r < b.rows; r++) {
            for (let c = 0; c < b.cols; c++) {
              const k = (r * 7 + c * 13 + Math.floor(b.lit * 100)) % 5;
              const lit = k < 3;
              ctx.fillStyle = lit
                ? `rgba(255,224,130,${0.35 + d * 0.5})`
                : `rgba(40,34,92,${0.35 + d * 0.25})`;
              const wx = bx + padX + c * cellW + (cellW - ww) / 2;
              const wy = by + padX * 0.6 + r * cellH + cellH * 0.26;
              ctx.fillRect(wx, wy, ww, wh);
            }
          }
        }
      }
    }

    function drawLamps() {
      for (const lp of lamps) {
        const dist = (((lp.z - walked) % PATTERN) + PATTERN) % PATTERN;
        if (dist > VIEW) continue;
        const d = depthAt(dist);
        if (d <= 0.03) continue;
        const gy = screenY(d);
        const x = vx + lp.side * roadHalfB * 1.16 * d;
        const hgt = 300 * d;
        ctx.strokeStyle = 'rgba(28,22,60,0.92)';
        ctx.lineWidth = Math.max(1.2, 7 * d);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x, gy - hgt);
        ctx.quadraticCurveTo(x, gy - hgt * 1.12, x + lp.side * -hgt * 0.13, gy - hgt * 1.12);
        ctx.stroke();
        const lx = x + lp.side * -hgt * 0.15;
        const ly = gy - hgt * 1.1;
        const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, hgt * 0.55);
        lg.addColorStop(0, 'rgba(255,232,160,0.75)');
        lg.addColorStop(1, 'rgba(255,232,160,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly, hgt * 0.55, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff2c4';
        ctx.beginPath();
        ctx.arc(lx, ly, Math.max(1, hgt * 0.055), 0, TAU);
        ctx.fill();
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
        const y = s.y * vy * 1.2 + Math.sin(time * 2 + s.off * 9) * 8;
        const len = s.len * (0.5 + amt * 0.9);
        ctx.strokeStyle = `rgba(255,255,255,${0.14 + amt * 0.4})`;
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
      const groundY = lh * 0.845;
      const cx = vx + clamp(theta, -1.2, 1.2) * lw * 0.16;
      const leanRot = dead ? lerp(theta, diedDir * Math.PI * 0.45, clamp(deadT / 0.35, 0, 1)) : theta * 0.62;

      // ground shadow
      ctx.save();
      ctx.fillStyle = 'rgba(10,6,28,0.42)';
      ctx.beginPath();
      ctx.ellipse(cx, groundY + H * 0.012, H * 0.26, H * 0.06, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, groundY);
      ctx.rotate(leanRot);

      const stride = dead ? 0 : Math.sin(walkPhase) * H * 0.1;
      const liftL = dead ? 0 : Math.max(0, Math.cos(walkPhase)) * H * 0.055;
      const liftR = dead ? 0 : Math.max(0, -Math.cos(walkPhase)) * H * 0.055;

      /* ---- legs (back view): trouser legs + sneakers ---- */
      for (const s of [-1, 1]) {
        const footY = -(s < 0 ? liftL : liftR);
        const footX = s * H * 0.085 + (s < 0 ? stride : -stride) * 0.5;
        const g = ctx.createLinearGradient(-H * 0.1, -H * 0.44, H * 0.1, 0);
        g.addColorStop(0, '#4a3f7a');
        g.addColorStop(0.5, '#312a56');
        g.addColorStop(1, '#201a3c');
        ctx.fillStyle = g;
        roundRectPath(ctx, footX - H * 0.062, -H * 0.44, H * 0.124, H * 0.42 - footY, H * 0.05);
        ctx.fill();
        // sneaker
        ctx.fillStyle = '#f2f4fb';
        roundRectPath(ctx, footX - H * 0.075, -H * 0.062 - footY, H * 0.15, H * 0.062, H * 0.03);
        ctx.fill();
        ctx.fillStyle = 'rgba(90,80,140,0.5)';
        roundRectPath(ctx, footX - H * 0.075, -H * 0.03 - footY, H * 0.15, H * 0.03, H * 0.02);
        ctx.fill();
      }

      /* ---- arms out for balance ---- */
      const flail = clamp(omega * 0.22, -0.8, 0.8);
      const armRaise = clamp(Math.abs(theta) / 0.72, 0, 1);
      const armSpread = H * (0.3 + armRaise * 0.16);
      const armDrop = H * (0.56 + armRaise * 0.06) - flail * H * 0.08;
      for (const s of [-1, 1]) {
        const hx = s * armSpread;
        const hy = -armDrop + (s > 0 ? flail : -flail) * H * 0.12;
        ctx.strokeStyle = '#9a5ef0';
        ctx.lineWidth = Math.max(4, H * 0.068);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s * H * 0.15, -H * 0.64);
        ctx.quadraticCurveTo(s * H * 0.3, -H * 0.66 + armRaise * H * 0.04, hx, hy);
        ctx.stroke();
        // sleeve cuff + hand
        ctx.fillStyle = '#ffd7b8';
        ctx.beginPath();
        ctx.arc(hx, hy, H * 0.048, 0, TAU);
        ctx.fill();
      }

      /* ---- torso: hoodie back ---- */
      const tg = ctx.createLinearGradient(-H * 0.19, -H * 0.82, H * 0.19, -H * 0.32);
      tg.addColorStop(0, '#e6bcff');
      tg.addColorStop(0.4, '#b95cf2');
      tg.addColorStop(1, '#6624b8');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.ellipse(0, -H * 0.56, H * 0.19, H * 0.245, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(38,12,74,0.5)';
      ctx.lineWidth = Math.max(1.4, H * 0.015);
      ctx.stroke();
      // shoulder light (sun from the right)
      ctx.fillStyle = 'rgba(255,220,190,0.22)';
      ctx.beginPath();
      ctx.ellipse(H * 0.1, -H * 0.66, H * 0.07, H * 0.16, -0.25, 0, TAU);
      ctx.fill();

      /* ---- backpack ---- */
      const bpY = -H * 0.62;
      const bpH = H * 0.3;
      const bpW = H * 0.25;
      const bpg = ctx.createLinearGradient(-bpW / 2, bpY, bpW / 2, bpY + bpH);
      bpg.addColorStop(0, '#ffb35c');
      bpg.addColorStop(0.45, '#ee8a2e');
      bpg.addColorStop(1, '#9b4f10');
      ctx.fillStyle = bpg;
      roundRectPath(ctx, -bpW / 2, bpY, bpW, bpH, H * 0.07);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,32,4,0.45)';
      ctx.lineWidth = Math.max(1.2, H * 0.012);
      ctx.stroke();
      // flap + pocket
      ctx.fillStyle = 'rgba(255,225,180,0.4)';
      roundRectPath(ctx, -bpW / 2 + bpW * 0.08, bpY + bpH * 0.07, bpW * 0.84, bpH * 0.3, H * 0.04);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,32,4,0.4)';
      roundRectPath(ctx, -bpW * 0.3, bpY + bpH * 0.5, bpW * 0.6, bpH * 0.36, H * 0.035);
      ctx.stroke();
      // straps
      ctx.strokeStyle = '#c9731c';
      ctx.lineWidth = Math.max(2.5, H * 0.03);
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * bpW * 0.46, bpY + bpH * 0.1);
        ctx.quadraticCurveTo(s * H * 0.17, -H * 0.78, s * H * 0.09, -H * 0.8);
        ctx.stroke();
      }

      /* ---- head (back view) ---- */
      const hy = -H * 0.9;
      const hr = H * 0.145;
      // neck
      ctx.fillStyle = '#e9b48f';
      roundRectPath(ctx, -hr * 0.34, hy + hr * 0.5, hr * 0.68, hr * 0.6, hr * 0.24);
      ctx.fill();
      // hair
      const hg = ctx.createRadialGradient(-hr * 0.3, hy - hr * 0.4, hr * 0.15, 0, hy, hr * 1.2);
      hg.addColorStop(0, '#6a4a8e');
      hg.addColorStop(0.55, '#3b2358');
      hg.addColorStop(1, '#1f1133');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, hy, hr, 0, TAU);
      ctx.fill();
      // hair sheen
      ctx.fillStyle = 'rgba(220,190,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(hr * 0.34, hy - hr * 0.42, hr * 0.34, hr * 0.18, -0.5, 0, TAU);
      ctx.fill();
      // ears
      ctx.fillStyle = '#f3c19b';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * hr * 0.98, hy + hr * 0.06, hr * 0.22, 0, TAU);
        ctx.fill();
      }
      // hood collar bunched at the neck
      ctx.fillStyle = '#9a45e6';
      ctx.beginPath();
      ctx.ellipse(0, hy + hr * 0.78, hr * 1.02, hr * 0.42, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.ellipse(-hr * 0.28, hy + hr * 0.68, hr * 0.4, hr * 0.16, 0.2, 0, TAU);
      ctx.fill();

      ctx.restore();
    }

    function drawMeter() {
      const cx = vx;
      const cy = meterY;
      const R = meterR;
      const a0 = -Math.PI / 2;
      ctx.save();
      ctx.lineCap = 'round';

      // backing plate for legibility against the sky
      ctx.fillStyle = 'rgba(12,8,32,0.42)';
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.34, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(24,16,52,0.55)';
      ctx.lineWidth = Math.max(6, R * 0.17);
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0 - MAX_LEAN, a0 + MAX_LEAN);
      ctx.stroke();

      const zones: [number, number, string][] = [
        [-1, -0.6, '#ff453a'],
        [-0.6, -0.32, '#ffd60a'],
        [-0.32, 0.32, '#30d158'],
        [0.32, 0.6, '#ffd60a'],
        [0.6, 1, '#ff453a'],
      ];
      ctx.lineWidth = Math.max(3.5, R * 0.09);
      for (const [za, zb, col] of zones) {
        ctx.strokeStyle = col;
        ctx.beginPath();
        ctx.arc(cx, cy, R, a0 + za * MAX_LEAN, a0 + zb * MAX_LEAN);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = Math.max(1.4, R * 0.035);
      for (const s of [-1, 1]) {
        const a = a0 + s * MAX_LEAN;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * R * 1.08, cy + Math.sin(a) * R * 1.08);
        ctx.lineTo(cx + Math.cos(a) * R * 1.3, cy + Math.sin(a) * R * 1.3);
        ctx.stroke();
      }

      const th = clamp(theta, -MAX_LEAN * 1.1, MAX_LEAN * 1.1);
      const na = a0 + th;
      const nx = cx + Math.cos(na) * R * 0.9;
      const ny = cy + Math.sin(na) * R * 0.9;
      ctx.strokeStyle = Math.abs(theta) > MAX_LEAN * 0.72 ? '#ff6b61' : '#ffffff';
      ctx.lineWidth = Math.max(2.5, R * 0.075);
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
      const fs = Math.max(12, Math.min(w, lh) * 0.028);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${fs}px ${FONT}`;
      const label = windDir > 0 ? 'GUST  →' : '←  GUST';
      const gx = w / 2;
      const gy = meterY + meterR * 1.8;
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
            x: vx + theta * lw * 0.16 + rand(-charH * 0.1, charH * 0.1),
            y: lh * 0.845,
            vx: rand(-40, 40),
            vy: -rand(6, 26),
            max: rand(0.35, 0.6),
            size: charH * rand(0.025, 0.045),
            color: 'rgba(236,230,255,0.45)',
            gravity: -20,
            drag: 0.93,
            shape: 'circle',
          });
        }
        // sweat droplets when over-leaning
        if (Math.abs(theta) > 0.72 && Math.random() < dt * 9) {
          parts.spawn({
            x: vx + theta * lw * 0.16 + Math.sin(theta) * charH * 0.45,
            y: lh * 0.845 - charH * 0.95,
            vx: (theta > 0 ? charH * 0.9 : -charH * 0.9) + rand(-40, 40),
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
      const camShift = -clamp(theta, -1, 1) * w * 0.045;
      ctx.save();
      ctx.translate(camShift, 0);

      drawSky(w, h);
      drawGround();
      drawBuildings();
      drawLamps();
      drawWind(w, h);

      const shx = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 12 * shake : 0;
      const shy = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 12 * shake : 0;
      ctx.save();
      ctx.translate(shx, shy);
      parts.draw(ctx);
      drawCharacter();
      ctx.restore();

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

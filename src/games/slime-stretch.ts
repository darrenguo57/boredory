import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, TAU, hexToRgba } from '../lib/math';
import { Particles } from '../lib/particles';

const ACCENT = '#4ade80';
const SNAP_K = 58; // elastic snap-back spring
const SNAP_C = 2.5;
const WOBBLE_K = 120; // blob jelly wobble
const WOBBLE_C = 2.7;
const CM_PER_PX = 0.16; // 1 cm = R * CM_PER_PX pixels

interface Drip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface Splat {
  x: number;
  y: number;
  r: number;
  t: number;
  max: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const particles = new Particles(240);
    const drips: Drip[] = [];
    const splats: Splat[] = [];

    let layoutW = 0;
    let layoutH = 0;
    let bx = 0;
    let by = 0;
    let R = 90;
    let ax = 0;
    let ay = 0;
    let floorY = 0;

    let dragging = false;
    let snapping = false;
    let tipX = 0;
    let tipY = 0;
    let tipVX = 0;
    let tipVY = 0;
    let snapT = 0;
    let absorbed = false;

    let wob = 0;
    let wobV = 0;

    let best = storage.get<number>('slime-stretch:best', 0);
    let lastScoreText = '';

    let dripCd = 0;
    let squishCd = 0;
    let sparkleCd = 0;
    let idleCd = 0;

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      R = Math.min(w * 0.215, h * 0.255);
      bx = w / 2;
      by = h * 0.57;
      ax = bx;
      ay = by - R * 0.05;
      floorY = by + R * 0.86;
    }

    const cmPerPx = () => R * CM_PER_PX;

    function showCm(v: number, force = false) {
      const txt = `${v.toFixed(1)} cm`;
      if (!force && txt === lastScoreText) return;
      lastScoreText = txt;
      api.setScore('Stretch', txt, best > 0 ? `${best.toFixed(1)} cm` : undefined);
    }

    function sparkle(x: number, y: number, n: number, speed: number, gravity: number, life: number) {
      const colors = ['#f0ffd9', '#ffffff', '#a6f58a', '#ffe066'];
      const count = api.reducedMotion ? Math.max(1, Math.ceil(n / 3)) : n;
      for (let i = 0; i < count; i++) {
        const a = rand(0, TAU);
        const sp = speed * rand(0.35, 1);
        particles.spawn({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - speed * 0.2,
          gravity,
          drag: 0.95,
          max: life * rand(0.7, 1.25),
          size: R * rand(0.04, 0.085),
          color: colors[i % colors.length],
          shape: i % 3 === 0 ? 'spark' : 'circle',
        });
      }
    }

    function strandPoint(s: number, tx: number, ty: number) {
      const sag = clamp((Math.hypot(tx - ax, ty - ay) - R * 0.9) * 0.24, 0, R * 1.5);
      const cx1 = (ax + tx) / 2;
      const cy1 = (ay + ty) / 2 + sag;
      const ms = 1 - s;
      return {
        x: ms * ms * ax + 2 * ms * s * cx1 + s * s * tx,
        y: ms * ms * ay + 2 * ms * s * cy1 + s * s * ty,
      };
    }

    function releaseStretch() {
      dragging = false;
      const ox = tipX - ax;
      const oy = tipY - ay;
      const L = Math.hypot(ox, oy);
      snapping = true;
      snapT = 0;
      absorbed = false;
      tipVX = 0;
      tipVY = 0;

      const power = clamp(L / (R * 4), 0, 1);
      wob = power * 1.1; // rebounds tall and narrow first, then wobbles

      if (L > R * 0.55) {
        const cm = L / cmPerPx();
        let gotBest = false;
        if (cm > best) {
          best = Math.round(cm * 10) / 10;
          storage.set('slime-stretch:best', best);
          gotBest = true;
        }
        showCm(cm, true);
        if (gotBest) api.hint(`New longest stretch: ${best.toFixed(1)} cm — pull again to beat it!`);
      }

      if (L > R * 0.6) {
        audio.play('boing', { pitch: clamp(1.4 - power * 0.55, 0.72, 1.42), gain: 0.24 + power * 0.16 });
        audio.noise({ freq: 440, q: 1.3, dur: 0.16, gain: 0.12 + power * 0.1, type: 'bandpass' });
        sparkle(tipX, tipY, 8 + Math.round(power * 10), R * (1.2 + power * 1.8), R * 2.4, 0.75);
        // game-feel: long stretches snap back with a visible thump
        api.feel.burst(power > 0.5 ? 'medium' : 'small');
        // a few droplets fly off the tip on release
        const drops = api.reducedMotion ? 2 : Math.round(3 + power * 4);
        for (let i = 0; i < drops; i++) {
          const a = rand(0, TAU);
          drips.push({
            x: tipX + rand(-R * 0.1, R * 0.1),
            y: tipY + rand(-R * 0.1, R * 0.1),
            vx: Math.cos(a) * R * rand(0.4, 1.6),
            vy: Math.sin(a) * R * rand(0.2, 1.2) - R * 0.8,
            r: R * rand(0.05, 0.085),
          });
        }
      }
    }

    pointer.onDown = (p) => {
      if (Math.hypot(p.x - bx, p.y - by) > R * 1.38) return;
      if (dragging) return;
      dragging = true;
      if (!snapping) {
        tipX = p.x;
        tipY = p.y;
      }
      snapping = false;
      tipVX = 0;
      tipVY = 0;
      wobV -= 0.5;
      audio.noise({ freq: 520, q: 1.1, dur: 0.12, gain: 0.12, type: 'bandpass' });
      audio.play('drop', { pitch: 0.68, gain: 0.1 });
    };

    pointer.onMove = (p) => {
      if (!p.down || !dragging) return;
      tipX = p.x;
      tipY = p.y;
    };

    pointer.onUp = () => {
      if (!dragging) return;
      releaseStretch();
    };

    function drawBlob(pull: number, dirAng: number, wobble: number, t: number, pal: ReturnType<typeof P>) {
      const idle = !dragging && !snapping;
      const breath = idle ? Math.sin(t * 2.1) * 0.018 : 0;
      const sx = clamp(1 + pull * 0.34 + wobble * 0.14 + breath, 0.5, 1.85);
      const sy = clamp(1 - pull * 0.2 - wobble * 0.22 - breath * 0.6, 0.42, 1.7);
      const ang = dragging || snapping ? dirAng : 0;
      const liftY = -(sy - 1) * R * 0.86;

      ctx.save();
      ctx.translate(bx, by + liftY);
      ctx.rotate(ang);
      ctx.scale(R * sx, R * sy);

      const blobPath = () => {
        ctx.beginPath();
        ctx.moveTo(-1.04, 0.3);
        ctx.bezierCurveTo(-1.1, -0.34, -0.66, -0.86, 0, -0.86);
        ctx.bezierCurveTo(0.66, -0.86, 1.1, -0.34, 1.04, 0.3);
        ctx.bezierCurveTo(1.0, 0.64, 0.66, 0.8, 0.34, 0.82);
        ctx.bezierCurveTo(0.18, 0.92, -0.02, 0.86, -0.12, 0.8);
        ctx.bezierCurveTo(-0.24, 0.9, -0.5, 0.88, -0.58, 0.8);
        ctx.bezierCurveTo(-0.82, 0.78, -1.0, 0.64, -1.04, 0.3);
        ctx.closePath();
      };

      // contour
      blobPath();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = pal.dark ? '#0a2a1a' : '#0f6a3a';
      ctx.lineWidth = 0.08;
      ctx.stroke();

      // glossy gradient body
      const g = ctx.createLinearGradient(-0.9, -0.95, 0.95, 0.95);
      g.addColorStop(0, '#f0ffd9');
      g.addColorStop(0.18, '#b4f57e');
      g.addColorStop(0.5, '#57df6a');
      g.addColorStop(0.82, '#22b653');
      g.addColorStop(1, '#0f8445');
      ctx.fillStyle = g;
      blobPath();
      ctx.fill();

      // inner depth
      const depth = ctx.createRadialGradient(0.18, 0.42, 0.05, 0.18, 0.42, 0.98);
      depth.addColorStop(0, 'rgba(6, 92, 48, 0.44)');
      depth.addColorStop(0.62, 'rgba(6, 92, 48, 0.12)');
      depth.addColorStop(1, 'rgba(6, 92, 48, 0)');
      ctx.fillStyle = depth;
      blobPath();
      ctx.fill();

      // trapped jelly bubbles
      const bubbles: [number, number, number][] = [
        [0.34, 0.16, 0.1],
        [-0.18, 0.42, 0.065],
        [0.58, -0.1, 0.06],
        [-0.58, 0.14, 0.05],
      ];
      for (const [ux, uy, br] of bubbles) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.arc(ux, uy, br, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.34)';
        ctx.lineWidth = 0.024;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath();
        ctx.arc(ux - br * 0.32, uy - br * 0.34, br * 0.27, 0, TAU);
        ctx.fill();
      }

      // glossy highlights
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(-0.38, -0.46, 0.3, 0.155, -0.55, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.beginPath();
      ctx.arc(0.04, -0.66, 0.075, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0.26, -0.56, 0.04, 0, TAU);
      ctx.fill();

      // bottom rim light
      ctx.strokeStyle = 'rgba(232,255,214,0.42)';
      ctx.lineWidth = 0.06;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(0, 0.12, 0.86, 0.66, 0, Math.PI * 0.16, Math.PI * 0.56);
      ctx.stroke();
      ctx.lineCap = 'butt';

      ctx.restore();
    }

    function drawStrand(tx: number, ty: number, L: number, pal: ReturnType<typeof P>) {
      const thin = clamp((L / R - 1.8) / 3.2, 0, 1);
      const sag = clamp((L - R * 0.9) * 0.24, 0, R * 1.5) * (1 - thin * 0.25);
      const cx1 = (ax + tx) / 2;
      const cy1 = (ay + ty) / 2 + sag;
      const w0 = R * 0.46;
      const w1 = R * (0.25 - thin * 0.085);
      const N = 22;
      const lx: number[] = [];
      const ly: number[] = [];
      const rx: number[] = [];
      const ry: number[] = [];
      const hx: number[] = [];
      const hy: number[] = [];
      for (let i = 0; i <= N; i++) {
        const s = i / N;
        const ms = 1 - s;
        const px = ms * ms * ax + 2 * ms * s * cx1 + s * s * tx;
        const py = ms * ms * ay + 2 * ms * s * cy1 + s * s * ty;
        let dx = 2 * ms * (cx1 - ax) + 2 * s * (tx - cx1);
        let dy = 2 * ms * (cy1 - ay) + 2 * s * (ty - cy1);
        const dl = Math.hypot(dx, dy) || 1;
        dx /= dl;
        dy /= dl;
        const nx = -dy;
        const ny = dx;
        let hw = lerp(w0, w1, Math.pow(s, 0.85));
        hw *= 1 - thin * 0.42 * Math.sin(Math.PI * s);
        hw = Math.max(hw, R * 0.032);
        lx.push(px + nx * hw);
        ly.push(py + ny * hw);
        rx.push(px - nx * hw);
        ry.push(py - ny * hw);
        const up = ny > 0 ? -1 : 1; // highlight on the side facing upward
        hx.push(px + nx * up * hw * 0.42);
        hy.push(py + ny * up * hw * 0.42);
      }

      const bandPath = () => {
        ctx.beginPath();
        ctx.moveTo(lx[0], ly[0]);
        for (let i = 1; i <= N; i++) ctx.lineTo(lx[i], ly[i]);
        for (let i = N; i >= 0; i--) ctx.lineTo(rx[i], ry[i]);
        ctx.closePath();
      };

      // contour
      bandPath();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = pal.dark ? '#0a2a1a' : '#0f6a3a';
      ctx.lineWidth = Math.max(2.5, R * 0.065);
      ctx.stroke();

      // glossy gradient fill
      const g = ctx.createLinearGradient(ax, ay, tx, ty);
      g.addColorStop(0, '#9df27e');
      g.addColorStop(0.45, '#57df6a');
      g.addColorStop(1, '#1fb251');
      ctx.fillStyle = g;
      bandPath();
      ctx.fill();

      // soft top highlight line along the band
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.62)';
      ctx.lineWidth = Math.max(2, R * 0.07 * (1 - thin * 0.35));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      const i0 = 2;
      const i1 = N - 3;
      ctx.moveTo(hx[i0], hy[i0]);
      for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(hx[i], hy[i]);
      ctx.stroke();
      // thin secondary glint
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = Math.max(1.2, R * 0.028);
      ctx.beginPath();
      ctx.moveTo((lx[i0] + rx[i0]) / 2, (ly[i0] + ry[i0]) / 2);
      for (let i = i0 + 1; i <= i1; i++) ctx.lineTo((lx[i] + rx[i]) / 2, (ly[i] + ry[i]) / 2);
      ctx.stroke();
      ctx.restore();

      // tip bulb (slime wrapped around the pointer)
      const tipR = w1 * 1.18 + R * 0.04 * thin;
      // fingertip halo
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.lineWidth = Math.max(2, R * 0.03);
      ctx.beginPath();
      ctx.arc(tx, ty, tipR * 1.3, 0, TAU);
      ctx.stroke();
      // contour
      ctx.fillStyle = pal.dark ? '#0a2a1a' : '#0f6a3a';
      ctx.beginPath();
      ctx.arc(tx, ty, tipR + Math.max(2, R * 0.028), 0, TAU);
      ctx.fill();
      // body
      const tg = ctx.createRadialGradient(tx - tipR * 0.34, ty - tipR * 0.38, tipR * 0.06, tx, ty, tipR * 1.08);
      tg.addColorStop(0, '#f4ffe6');
      tg.addColorStop(0.3, '#a8f586');
      tg.addColorStop(0.72, '#3fd35f');
      tg.addColorStop(1, '#15964a');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(tx, ty, tipR, 0, TAU);
      ctx.fill();
      // specular
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.beginPath();
      ctx.ellipse(tx - tipR * 0.3, ty - tipR * 0.38, tipR * 0.34, tipR * 0.2, -0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.arc(tx + tipR * 0.2, ty - tipR * 0.5, tipR * 0.09, 0, TAU);
      ctx.fill();
    }

    api.onFrame((dt, t) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();

      // ---------- physics ----------
      const sub = 2;
      const hs = dt / sub;
      if (snapping) {
        snapT += dt;
        for (let i = 0; i < sub; i++) {
          const ox = tipX - ax;
          const oy = tipY - ay;
          tipVX += (-SNAP_K * ox - SNAP_C * tipVX) * hs;
          tipVY += (-SNAP_K * oy - SNAP_C * tipVY) * hs;
          tipX += tipVX * hs;
          tipY += tipVY * hs;
        }
        const ox = tipX - ax;
        const oy = tipY - ay;
        const dd = Math.hypot(ox, oy);
        const vv = Math.hypot(tipVX, tipVY);
        if ((dd < R * 0.16 && vv < R * 1.3) || snapT > 2.5) {
          snapping = false;
          tipX = ax;
          tipY = ay;
          tipVX = 0;
          tipVY = 0;
          if (!absorbed) {
            absorbed = true;
            wobV += 1.4;
            audio.play('pop', { pitch: 1.22 + rand(-0.08, 0.08), gain: 0.13 });
            sparkle(ax, ay, 5, R * 1.1, R * 1.6, 0.5);
          }
        }
      }
      for (let i = 0; i < sub; i++) {
        wobV += (-WOBBLE_K * wob - WOBBLE_C * wobV) * hs;
        wob += wobV * hs;
      }
      wob = clamp(wob, -2.2, 2.2);

      const ox = tipX - ax;
      const oy = tipY - ay;
      const L = Math.hypot(ox, oy);
      const active = (dragging || snapping) && L > R * 0.45;
      const dirAng = dragging || snapping ? Math.atan2(oy, ox) : 0;
      const pull = active ? clamp(L / (R * 2.2), 0, 1) : 0;

      // live readout + stretch sounds + drips + sparkles while pulling
      if (dragging) {
        showCm(L / cmPerPx());
        squishCd -= dt;
        if (L > R * 1.1 && squishCd <= 0) {
          squishCd = 0.3;
          audio.noise({ freq: 480 + (L / R) * 90, q: 1.3, dur: 0.1, gain: 0.07, type: 'bandpass' });
        }
        sparkleCd -= dt;
        if (active && L > R * 1.2 && sparkleCd <= 0) {
          sparkleCd = 0.075;
          const s = rand(0.2, 0.85);
          const pt = strandPoint(s, tipX, tipY);
          sparkle(pt.x + rand(-R * 0.12, R * 0.12), pt.y + rand(-R * 0.12, R * 0.12), 1, R * 0.5, -R * 0.4, 0.7);
        }
      } else if (!snapping) {
        // idle shimmer
        idleCd -= dt;
        if (idleCd <= 0) {
          idleCd = 0.9;
          sparkle(bx + rand(-R * 0.7, R * 0.7), by - R * rand(0.3, 0.8), 1, R * 0.35, -R * 0.3, 0.9);
        }
      }

      const sagNow = active ? clamp((L - R * 0.9) * 0.24, 0, R * 1.5) * (1 - clamp((L / R - 1.8) / 3.2, 0, 1) * 0.25) : 0;
      // drips fall when the strand is stretched far
      if (active && L > R * 1.9) {
        dripCd -= dt;
        if (dripCd <= 0 && drips.length < 26) {
          dripCd = 0.11;
          const pt = strandPoint(rand(0.42, 0.68), tipX, tipY);
          drips.push({
            x: pt.x + rand(-R * 0.1, R * 0.1),
            y: pt.y + sagNow * 0.2 + R * rand(0.04, 0.12),
            vx: rand(-R * 0.14, R * 0.14),
            vy: R * rand(0.25, 0.65),
            r: R * rand(0.05, 0.085),
          });
          if (Math.random() < 0.6) audio.play('drop', { pitch: 0.55 + rand(0, 0.6), gain: 0.06 });
        }
      } else {
        dripCd = 0;
      }

      // drips integrate + splat on the floor
      for (let i = drips.length - 1; i >= 0; i--) {
        const d = drips[i];
        d.vy += R * 9 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.y >= floorY) {
          if (splats.length >= 28) splats.shift();
          splats.push({
            x: clamp(d.x, bx - R * 2.4, bx + R * 2.4),
            y: floorY + rand(-R * 0.06, R * 0.12),
            r: d.r * rand(1.6, 2.2),
            t: 0,
            max: rand(2.2, 3.2),
          });
          audio.play('drop', { pitch: 0.5 + rand(0, 0.5), gain: 0.07 });
          drips.splice(i, 1);
        }
      }
      for (let i = splats.length - 1; i >= 0; i--) {
        splats[i].t += dt;
        if (splats[i].t >= splats[i].max) splats.splice(i, 1);
      }

      // ---------- background ----------
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (pal.dark) {
        bg.addColorStop(0, '#07150f');
        bg.addColorStop(1, '#0c2318');
      } else {
        bg.addColorStop(0, '#f2fff6');
        bg.addColorStop(1, '#d8f7e4');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // glow behind the slime
      const glowR = R * 3;
      const glow = ctx.createRadialGradient(bx, by, R * 0.3, bx, by, glowR);
      glow.addColorStop(0, hexToRgba(ACCENT, pal.dark ? 0.24 : 0.22));
      glow.addColorStop(1, hexToRgba(ACCENT, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(bx - glowR, by - glowR, glowR * 2, glowR * 2);

      // floor mat
      ctx.save();
      const mat = ctx.createRadialGradient(bx, floorY, R * 0.1, bx, floorY, R * 2.5);
      mat.addColorStop(0, pal.dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.75)');
      mat.addColorStop(0.55, pal.dark ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.3)');
      mat.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.translate(bx, floorY);
      ctx.scale(1, 0.3);
      ctx.fillStyle = mat;
      ctx.beginPath();
      ctx.arc(0, 0, R * 2.5, 0, TAU);
      ctx.fill();
      ctx.restore();

      // splats on the floor
      for (const sp of splats) {
        const a = sp.t < sp.max * 0.6 ? 0.92 : Math.max(0, 0.92 * (1 - (sp.t - sp.max * 0.6) / (sp.max * 0.4)));
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = '#3ecb5e';
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, sp.r, sp.r * 0.36, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(190, 255, 190, 0.6)';
        ctx.beginPath();
        ctx.ellipse(sp.x - sp.r * 0.28, sp.y - sp.r * 0.08, sp.r * 0.42, sp.r * 0.12, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // blob shadow
      const shW = R * (1.28 + wob * 0.08);
      ctx.save();
      ctx.translate(bx, floorY + R * 0.02);
      ctx.scale(1, 0.26);
      const sh = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, shW);
      sh.addColorStop(0, pal.dark ? 'rgba(0,0,0,0.55)' : 'rgba(20, 90, 55, 0.3)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(0, 0, shW, 0, TAU);
      ctx.fill();
      ctx.restore();

      // blob, strand, tip
      drawBlob(pull, dirAng, wob, t, pal);
      if (active) drawStrand(tipX, tipY, L, pal);

      // falling drips
      for (const d of drips) {
        ctx.fillStyle = '#63df68';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(d.x - d.r * 0.72, d.y - d.r * 0.3);
        ctx.lineTo(d.x, d.y - d.r * 2);
        ctx.lineTo(d.x + d.r * 0.72, d.y - d.r * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.beginPath();
        ctx.arc(d.x - d.r * 0.3, d.y - d.r * 0.25, d.r * 0.3, 0, TAU);
        ctx.fill();
      }

      particles.update(dt);
      particles.draw(ctx);
      ctx.globalAlpha = 1;
    });

    api.setScore('Stretch', '0.0 cm', best > 0 ? `${best.toFixed(1)} cm` : undefined);
    api.hint('Press the slime and drag to stretch it — let go to watch it snap back');
  },
};

export default game;

import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, TAU, hexToRgba, easeOutBack, roundRectPath } from '../lib/math';
import { Particles } from '../lib/particles';

const ACCENT = '#5e5ce6';
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const MAX_OMEGA = 46; // rad/s (~440 RPM)
const MIN_SPIN = 2.6; // below this the pen slips off the finger
const DAMP = 0.45; // angular damping per second
const GRAV_DECEL = 3.4; // extra deceleration from gravity at low speed
const REST_ANGLE = -0.52;
const FRONT = 0.54; // pen length in front of the pivot (× L)
const BACK = 0.46; // pen length behind the pivot (× L)

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const particles = new Particles(200);

    let layoutW = 0;
    let layoutH = 0;
    let cx = 0;
    let cy = 0;
    let L = 300;
    let pr = 11;
    let fingerW = 80;

    let angle = REST_ANGLE;
    let omega = 0;
    let state: 'ready' | 'spinning' | 'falling' = 'ready';

    // falling animation
    let fallT = 0;
    let fallX = 0;
    let fallY = 0;
    let fallVX = 0;
    let fallVY = 0;
    let fallAng = 0;
    let fallVA = 0;
    let fallMsg = 0;

    // grabbing / flicking
    let holding = false;
    let grabRX = 0;
    let grabRY = 0;
    let lastMoveT = 0;
    let energyT = 0;
    let flickOmega = 0;
    let lastPtrX = 0;
    let lastPtrY = 0;

    // scoring
    let rotAcc = 0;
    let spins = 0;
    let shownSpins = -1;
    let bestStreak = storage.get<number>('pen-spin:best', 0);
    let totalRot = 0;
    let spinPop = 0;
    let spawnPop = 0;
    let pulse = 0;

    // audio / fx timers
    let tickAcc = 0;
    let tickCd = 0;
    let sparkCd = 0;
    let time = 0;

    api.setProgress(0);
    api.setScore('Spins', 0, bestStreak > 0 ? bestStreak : undefined);

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      cx = w / 2;
      L = clamp(Math.min(w * 0.62, h * 0.66), 140, 332);
      pr = L * 0.036;
      fingerW = L * 0.26;
      cy = clamp(h * 0.46, L * 0.62, h - fingerW * 1.15);
    }

    function updateScore(force = false) {
      if (force || spins !== shownSpins) {
        shownSpins = spins;
        api.setScore('Spins', spins, bestStreak > 0 ? bestStreak : undefined);
      }
    }

    function grabPointAt(px: number, py: number) {
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const s = clamp((px - cx) * dx + (py - cy) * dy, -BACK * L, FRONT * L);
      grabRX = s * dx;
      grabRY = s * dy;
      // always keep a usable lever arm even if the pointer lands near the pivot
      if (Math.hypot(grabRX, grabRY) < L * 0.18) {
        const side = s >= 0 ? 1 : -1;
        grabRX = side * L * 0.22 * dx;
        grabRY = side * L * 0.22 * dy;
      }
    }

    function emitBurst(strength: number) {
      const count = api.reducedMotion ? 5 : Math.round(8 + strength * 16);
      const dir = omega >= 0 ? 1 : -1;
      const colors = ['#ffffff', '#c7c5ff', '#8f8dff', '#ffe08a'];
      for (let i = 0; i < count; i++) {
        const phi = rand(0, TAU);
        const r = L * rand(0.38, 0.56);
        const ox = Math.cos(phi);
        const oy = Math.sin(phi);
        const tx = -Math.sin(phi) * dir;
        const ty = Math.cos(phi) * dir;
        const sp = (90 + strength * 240) * rand(0.5, 1.1);
        particles.spawn({
          x: cx + ox * r,
          y: cy + oy * r,
          vx: tx * sp + ox * 40,
          vy: ty * sp + oy * 40,
          max: rand(0.35, 0.75),
          size: rand(2, 4.6),
          color: colors[i % colors.length],
          gravity: 80,
          drag: 0.94,
          shape: i % 3 === 0 ? 'spark' : 'circle',
        });
      }
    }

    function startFall() {
      state = 'falling';
      fallT = 0;
      fallX = 0;
      fallY = 0;
      fallAng = angle;
      const dir = omega >= 0 ? 1 : -1;
      fallVX = dir * L * 0.85;
      fallVY = -L * 0.5;
      fallVA = dir * rand(1.6, 2.6);
      omega = 0;
      rotAcc = 0;
      spins = 0;
      fallMsg = 1;
      holding = false;
      updateScore();
      api.setProgress(0);
      audio.play('thud', { pitch: 1.15, gain: 0.16 });
      audio.play('drop', { pitch: 0.7, gain: 0.1 });
      // little puff where the pen slipped
      particles.burst(cx, cy, {
        count: api.reducedMotion ? 4 : 10,
        colors: ['#ffffff', '#c7c5ff', '#8f8dff'],
        speed: L * 1.4,
        life: 0.45,
        size: 3.2,
        gravity: 120,
        drag: 0.94,
        shape: 'circle',
      });
    }

    pointer.onDown = (p) => {
      if (state === 'falling') return;
      holding = true;
      grabPointAt(p.x, p.y);
      const now = performance.now();
      lastMoveT = now;
      energyT = now;
      lastPtrX = p.x;
      lastPtrY = p.y;
      flickOmega = omega;
      pulse = 1;
      audio.play('click', { pitch: 1.15, gain: 0.06 });
    };

    pointer.onMove = (p) => {
      if (!p.down || !holding || state === 'falling') return;
      const now = performance.now();
      const dtm = clamp((now - lastMoveT) / 1000, 0.004, 0.06);
      lastMoveT = now;
      const vx = (p.x - lastPtrX) / dtm;
      const vy = (p.y - lastPtrY) / dtm;
      lastPtrX = p.x;
      lastPtrY = p.y;

      // torque = r × v around the pivot
      const torque = grabRX * vy - grabRY * vx;
      const denom = grabRX * grabRX + grabRY * grabRY + L * L * 0.09;
      let sample = clamp((torque / denom) * 0.82, -MAX_OMEGA, MAX_OMEGA);

      // momentum envelope: fresh samples fade over ~0.12s
      const age = Math.max(0, (now - energyT) / 1000);
      flickOmega *= Math.exp(-age / 0.12);
      if (Math.abs(sample) > Math.abs(flickOmega)) flickOmega = sample;
      energyT = now;
      omega = lerp(omega, flickOmega, 0.5);

      if (Math.abs(omega) >= MIN_SPIN) {
        if (state === 'ready') state = 'spinning';
      }

      // small drag sparks while flicking fast
      if (Math.abs(sample) > 16 && sparkCd <= 0) {
        sparkCd = 0.04;
        const dir = Math.sign(sample);
        const gx = cx + grabRX;
        const gy = cy + grabRY;
        const rr = Math.hypot(grabRX, grabRY) || 1;
        const tx = (-grabRY / rr) * dir;
        const ty = (grabRX / rr) * dir;
        const n = api.reducedMotion ? 1 : 2;
        for (let i = 0; i < n; i++) {
          const sp = 70 + rand(0, 110);
          particles.spawn({
            x: gx + rand(-5, 5),
            y: gy + rand(-5, 5),
            vx: tx * sp + rand(-24, 24),
            vy: ty * sp + rand(-24, 24),
            max: rand(0.24, 0.46),
            size: rand(2, 4),
            color: i === 0 ? '#ffffff' : '#c7c5ff',
            gravity: 40,
            drag: 0.93,
            shape: 'spark',
          });
        }
      }
    };

    pointer.onUp = () => {
      if (!holding) return;
      holding = false;
      if (state === 'falling') return;
      const now = performance.now();
      const age = Math.max(0, (now - energyT) / 1000);
      const released = flickOmega * Math.exp(-age / 0.13);
      if (Math.abs(released) > Math.abs(omega)) omega = released;
      omega = clamp(omega, -MAX_OMEGA, MAX_OMEGA);
      if (Math.abs(omega) >= MIN_SPIN) {
        if (state === 'ready') state = 'spinning';
        const strength = clamp(Math.abs(omega) / MAX_OMEGA, 0, 1);
        audio.play('whoosh', { pitch: 0.75 + strength * 0.7, gain: 0.08 + strength * 0.12 });
        emitBurst(strength);
      }
    };

    function drawBackdrop(pal: ReturnType<typeof P>, w: number, h: number, t: number) {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (pal.dark) {
        bg.addColorStop(0, '#0d0c22');
        bg.addColorStop(0.55, '#16143a');
        bg.addColorStop(1, '#0b0a1c');
      } else {
        bg.addColorStop(0, '#f1f2ff');
        bg.addColorStop(0.55, '#e6e8fb');
        bg.addColorStop(1, '#dcdff7');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // spotlight behind the pivot
      const gr = Math.max(w, h) * 0.62;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, gr);
      glow.addColorStop(0, hexToRgba(ACCENT, pal.dark ? 0.36 : 0.2));
      glow.addColorStop(0.5, hexToRgba(ACCENT, pal.dark ? 0.1 : 0.06));
      glow.addColorStop(1, hexToRgba(ACCENT, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // faint spin guides around the pivot
      ctx.save();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.07)' : 'rgba(60,50,150,0.11)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, L * FRONT, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([4, 10]);
      ctx.lineDashOffset = -t * 9;
      ctx.beginPath();
      ctx.arc(cx, cy, L * BACK, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    function drawFinger(t: number) {
      const fw = fingerW;
      const bottom = layoutH + 24;
      const active = holding || state === 'spinning';

      /* ---------- plump tapered finger with knuckle bulge and round tip ----------
         cy is the fingertip center (the pivot the pen rests on). The finger
         hangs down from cy toward bottom, with:
           tip (at cy)            : 0.95 r rounded ball pad
           upper phalanx (below)  : 0.80 r
           first knuckle          : 0.92 r bulge
           base (near bottom)     : 0.62 r tapered wrist */
      const r = fw / 2;
      const tipHalf = r * 0.95;
      const tipCY = cy;                    // rounded tip center (pivot point)
      const upperHalf = r * 0.78;
      const upperCY = cy + fw * 0.28;      // second phalanx
      const midHalf = r * 1.0;             // knuckle bulge (wide)
      const knuckleCY = cy + fw * 0.62;    // first knuckle (closer to tip)
      const baseHalf = r * 0.55;           // tapered wrist

      // outline: smooth curve from bottom (wrist) up over the tip and back down
      ctx.beginPath();
      ctx.moveTo(cx - baseHalf, bottom);
      // base -> mid knuckle (bulge out)
      ctx.bezierCurveTo(
        cx - baseHalf * 1.1, bottom - fw * 0.2,
        cx - midHalf * 1.05, knuckleCY + fw * 0.18,
        cx - midHalf, knuckleCY
      );
      // mid knuckle -> upper phalanx (taper in)
      ctx.bezierCurveTo(
        cx - midHalf * 1.02, knuckleCY - fw * 0.22,
        cx - upperHalf * 1.05, upperCY + fw * 0.18,
        cx - upperHalf, upperCY
      );
      // upper phalanx -> rounded fingertip (tapering to the ball)
      ctx.bezierCurveTo(
        cx - upperHalf * 1.02, upperCY - fw * 0.2,
        cx - tipHalf * 1.05, tipCY + fw * 0.12,
        cx - tipHalf, tipCY
      );
      // rounded tip cap (top of finger)
      ctx.arc(cx, tipCY, tipHalf, Math.PI, 0, true);
      // mirror down the right side
      ctx.bezierCurveTo(
        cx + tipHalf * 1.05, tipCY + fw * 0.12,
        cx + upperHalf * 1.02, upperCY - fw * 0.2,
        cx + upperHalf, upperCY
      );
      ctx.bezierCurveTo(
        cx + upperHalf * 1.05, upperCY + fw * 0.18,
        cx + midHalf * 1.02, knuckleCY - fw * 0.22,
        cx + midHalf, knuckleCY
      );
      ctx.bezierCurveTo(
        cx + midHalf * 1.05, knuckleCY + fw * 0.18,
        cx + baseHalf * 1.1, bottom - fw * 0.2,
        cx + baseHalf, bottom
      );
      ctx.closePath();

      // skin gradient — lit from upper-left, shaded on the right
      const bodyG = ctx.createLinearGradient(cx - fw * 0.45, tipCY, cx + fw * 0.5, bottom);
      bodyG.addColorStop(0, '#f8d7b0');    // lit fingertip
      bodyG.addColorStop(0.3, '#f0c49a');  // upper phalanx
      bodyG.addColorStop(0.65, '#e0a876');// knuckle
      bodyG.addColorStop(1, '#b07a4a');   // shadowed base
      ctx.fillStyle = bodyG;
      ctx.fill();

      // soft left-side highlight
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      const hl = ctx.createLinearGradient(cx - fw * 0.5, tipCY, cx - fw * 0.1, tipCY);
      hl.addColorStop(0, 'rgba(255,250,240,0.5)');
      hl.addColorStop(1, 'rgba(255,250,240,0)');
      ctx.fillStyle = hl;
      ctx.fillRect(cx - fw * 0.55, tipCY - fw * 0.2, fw * 0.45, bottom - tipCY + fw * 0.4);
      // right-side shadow
      const sh = ctx.createLinearGradient(cx + fw * 0.15, tipCY, cx + fw * 0.55, tipCY);
      sh.addColorStop(0, 'rgba(80,40,20,0)');
      sh.addColorStop(1, 'rgba(80,40,20,0.28)');
      ctx.fillStyle = sh;
      ctx.fillRect(cx + fw * 0.1, tipCY - fw * 0.2, fw * 0.5, bottom - tipCY + fw * 0.4);
      ctx.restore();

      // contour
      ctx.strokeStyle = 'rgba(120,72,40,0.4)';
      ctx.lineWidth = Math.max(1.4, fw * 0.02);
      ctx.stroke();

      /* ---------- knuckle crease lines ---------- */
      ctx.strokeStyle = 'rgba(140,90,55,0.32)';
      ctx.lineWidth = Math.max(1, fw * 0.018);
      ctx.lineCap = 'round';
      // first knuckle crease (curved)
      ctx.beginPath();
      ctx.moveTo(cx - midHalf * 0.7, knuckleCY - fw * 0.04);
      ctx.quadraticCurveTo(cx, knuckleCY - fw * 0.12, cx + midHalf * 0.7, knuckleCY - fw * 0.04);
      ctx.stroke();
      // second phalanx crease
      ctx.beginPath();
      ctx.moveTo(cx - upperHalf * 0.65, upperCY - fw * 0.03);
      ctx.quadraticCurveTo(cx, upperCY - fw * 0.1, cx + upperHalf * 0.65, upperCY - fw * 0.03);
      ctx.stroke();

      /* ---------- nail: on the fingertip pad, oriented along the finger ---------- */
      const nw = tipHalf * 1.05;        // nail width
      const nh = tipHalf * 0.85;        // nail length (along finger)
      const ny = tipCY - tipHalf * 0.15;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, ny, nw * 0.5, nh * 0.5, 0, 0, TAU);
      ctx.clip();
      const ng = ctx.createLinearGradient(cx - nw * 0.5, ny - nh * 0.5, cx + nw * 0.4, ny + nh * 0.5);
      ng.addColorStop(0, '#fff8ef');
      ng.addColorStop(0.55, '#ffdcc8');
      ng.addColorStop(1, '#e8b095');
      ctx.fillStyle = ng;
      ctx.fillRect(cx - nw, ny - nh, nw * 2, nh * 2);
      ctx.restore();
      ctx.strokeStyle = 'rgba(180,120,85,0.45)';
      ctx.lineWidth = Math.max(1, fw * 0.015);
      ctx.beginPath();
      ctx.ellipse(cx, ny, nw * 0.5, nh * 0.5, 0, 0, TAU);
      ctx.stroke();

      /* ---------- contact glow at the fingertip when spinning ---------- */
      const k = active ? 0.5 + 0.25 * Math.sin(t * 12) : 0.26 + 0.09 * Math.sin(t * 2.4);
      const cg = ctx.createRadialGradient(cx, tipCY, 0, cx, tipCY, fw * 0.9);
      cg.addColorStop(0, hexToRgba(ACCENT, k));
      cg.addColorStop(1, hexToRgba(ACCENT, 0));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, tipCY, fw * 0.9, 0, TAU);
      ctx.fill();
    }

    function drawPen(a: number, px: number, py: number, alpha: number, scale: number) {
      const r = pr;
      const back = -BACK * L;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;
      const outline = 'rgba(18,16,70,0.78)';
      const ow = Math.max(1.4, r * 0.16);

      // --- back cap (accent) ---
      const capG = ctx.createLinearGradient(0, -r, 0, r);
      capG.addColorStop(0, '#9a98ff');
      capG.addColorStop(0.32, '#6f6df5');
      capG.addColorStop(0.7, '#4b49d6');
      capG.addColorStop(1, '#2a289c');
      ctx.fillStyle = capG;
      roundRectPath(ctx, back, -r, 0.23 * L, r * 2, r);
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = ow;
      ctx.stroke();

      // pocket clip on the upper side
      const clipG = ctx.createLinearGradient(0, -r * 1.9, 0, -r * 0.9);
      clipG.addColorStop(0, '#ffffff');
      clipG.addColorStop(0.5, '#c9cde0');
      clipG.addColorStop(1, '#8d93ad');
      ctx.fillStyle = clipG;
      roundRectPath(ctx, back + 0.025 * L, -r * 1.85, 0.135 * L, r * 0.8, r * 0.36);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,44,70,0.6)';
      ctx.lineWidth = Math.max(1, r * 0.12);
      ctx.stroke();

      // --- two-tone barrel ---
      const barX = back + 0.23 * L;
      const barW = 0.41 * L;
      const upG = ctx.createLinearGradient(0, -r, 0, 0);
      upG.addColorStop(0, '#ffffff');
      upG.addColorStop(0.45, '#eef0fa');
      upG.addColorStop(1, '#c3c8dc');
      ctx.fillStyle = upG;
      ctx.fillRect(barX, -r, barW, r);
      const loG = ctx.createLinearGradient(0, 0, 0, r);
      loG.addColorStop(0, '#7270f7');
      loG.addColorStop(0.5, '#5e5ce6');
      loG.addColorStop(1, '#3734b4');
      ctx.fillStyle = loG;
      ctx.fillRect(barX, 0, barW, r);
      ctx.strokeStyle = outline;
      ctx.lineWidth = ow;
      ctx.strokeRect(barX, -r, barW, r * 2);
      // gloss stripe
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      roundRectPath(ctx, barX + r * 0.4, -r * 0.72, barW - r * 0.8, r * 0.26, r * 0.13);
      ctx.fill();

      // silver ring between cap and barrel
      const ringG = ctx.createLinearGradient(0, -r * 1.06, 0, r * 1.06);
      ringG.addColorStop(0, '#ffffff');
      ringG.addColorStop(0.45, '#d5d9e8');
      ringG.addColorStop(1, '#878da6');
      ctx.fillStyle = ringG;
      roundRectPath(ctx, barX - r * 0.36, -r * 1.08, r * 0.72, r * 2.16, r * 0.3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,32,60,0.6)';
      ctx.lineWidth = Math.max(1, r * 0.12);
      ctx.stroke();

      // --- rubber grip ---
      const gripX = barX + barW;
      const gripW = 0.19 * L;
      const gripG = ctx.createLinearGradient(0, -r, 0, r);
      gripG.addColorStop(0, '#5c6180');
      gripG.addColorStop(0.4, '#3a3e56');
      gripG.addColorStop(1, '#1e2132');
      ctx.fillStyle = gripG;
      roundRectPath(ctx, gripX, -r * 0.94, gripW, r * 1.88, r * 0.22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,10,25,0.8)';
      ctx.lineWidth = Math.max(1.3, r * 0.15);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = Math.max(1, r * 0.12);
      for (let k = 0; k < 5; k++) {
        const gx = gripX + gripW * (0.18 + k * 0.16);
        ctx.beginPath();
        ctx.moveTo(gx, -r * 0.78);
        ctx.lineTo(gx, r * 0.78);
        ctx.stroke();
      }

      // --- tapered cone ---
      const coneX = gripX + gripW;
      const coneW = 0.13 * L;
      const coneG = ctx.createLinearGradient(0, -r, 0, r);
      coneG.addColorStop(0, '#ffffff');
      coneG.addColorStop(0.4, '#dfe3f0');
      coneG.addColorStop(1, '#8a90a8');
      ctx.fillStyle = coneG;
      ctx.beginPath();
      ctx.moveTo(coneX, -r * 0.86);
      ctx.lineTo(coneX + coneW, -r * 0.26);
      ctx.lineTo(coneX + coneW, r * 0.26);
      ctx.lineTo(coneX, r * 0.86);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,32,60,0.7)';
      ctx.lineWidth = Math.max(1.2, r * 0.14);
      ctx.stroke();

      // --- ink tip ---
      const tipX = coneX + coneW;
      const tipEnd = FRONT * L;
      ctx.fillStyle = '#23243a';
      ctx.beginPath();
      ctx.moveTo(tipX - 1, -r * 0.26);
      ctx.lineTo(tipEnd, -r * 0.06);
      ctx.lineTo(tipEnd, r * 0.06);
      ctx.lineTo(tipX - 1, r * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d5d9e8';
      ctx.beginPath();
      ctx.arc(tipEnd - r * 0.14, 0, Math.max(1, r * 0.17), 0, TAU);
      ctx.fill();

      ctx.restore();
    }

    function drawTrail(pal: ReturnType<typeof P>, speedRatio: number) {
      if (state !== 'spinning' || speedRatio < 0.025) return;
      const dir = omega >= 0 ? 1 : -1;
      const span = 0.3 + speedRatio * 1.3;
      const radii = [FRONT, BACK, 0.22];
      ctx.save();
      ctx.lineCap = 'round';
      for (let ri = 0; ri < radii.length; ri++) {
        const rr = L * radii[ri];
        const baseA = ri === 0 ? 0.42 : ri === 1 ? 0.28 : 0.12;
        const segs = 5;
        for (let j = 0; j < segs; j++) {
          const a1 = angle - dir * (span * (j / segs));
          const a0 = angle - dir * (span * ((j + 1) / segs));
          const fade = 1 - (j / segs) * 0.86;
          ctx.strokeStyle = hexToRgba(pal.dark ? '#c7c5ff' : ACCENT, baseA * speedRatio * fade);
          ctx.lineWidth = rr * (ri === 2 ? 0.13 : 0.24) * (1 - (j / segs) * 0.5);
          ctx.beginPath();
          ctx.arc(cx, cy, rr, Math.min(a0, a1), Math.max(a0, a1), false);
          ctx.stroke();
        }
      }
      ctx.restore();
      // ghost pen copies for motion blur
      const ghosts = api.reducedMotion ? 1 : 3;
      for (let g = 1; g <= ghosts; g++) {
        const ga = angle - dir * g * (0.1 + speedRatio * 0.15);
        drawPen(ga, cx, cy, 0.15 * speedRatio * (1 - (g - 1) / (ghosts + 1)), 1);
      }
    }

    function drawHud(pal: ReturnType<typeof P>, w: number, h: number, speedRatio: number, rpm: number, t: number) {
      const u = Math.min(w, h);
      const pad = clamp(u * 0.04, 8, 18);
      const fs1 = Math.round(clamp(u * 0.044, 13, 20));
      const fs2 = Math.round(clamp(u * 0.034, 10.5, 14));
      const l1 = `RPM ${rpm}`;
      ctx.font = `800 ${fs1}px ${FONT}`;
      const w1 = ctx.measureText(l1).width;
      ctx.font = `600 ${fs2}px ${FONT}`;
      const l2 = bestStreak > 0 ? `Best streak ${bestStreak}` : 'Best streak —';
      const w2 = ctx.measureText(l2).width;
      const cw = Math.max(w1, w2) + fs1 * 1.7;
      const ch = fs1 + fs2 + fs2 * 1.8;
      const x = w - pad - cw;
      const y = pad;
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.78)';
      roundRectPath(ctx, x, y, cw, ch, ch * 0.26);
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.14)' : 'rgba(60,50,150,0.14)';
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, x, y, cw, ch, ch * 0.26);
      ctx.stroke();
      // speed-tinted dot
      ctx.fillStyle = hexToRgba(speedRatio > 0.4 ? '#ffb84d' : pal.dark ? '#a5a3ff' : ACCENT, 0.95);
      ctx.beginPath();
      ctx.arc(x + fs1 * 0.72, y + fs1 * 0.82, fs1 * 0.2, 0, TAU);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.text;
      ctx.font = `800 ${fs1}px ${FONT}`;
      ctx.fillText(l1, x + fs1 * 1.08, y + fs1 * 0.84);
      ctx.fillStyle = pal.muted;
      ctx.font = `600 ${fs2}px ${FONT}`;
      ctx.fillText(l2, x + fs1 * 0.72, y + ch - fs2 * 1.0);
      // speed bar
      const barX = x + fs1 * 0.72;
      const barW = cw - fs1 * 1.44;
      const barY = y + ch - 4.5;
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.1)' : 'rgba(60,50,150,0.1)';
      roundRectPath(ctx, barX, barY, barW, 3.2, 1.6);
      ctx.fill();
      if (speedRatio > 0.004) {
        ctx.fillStyle = speedRatio > 0.4 ? '#ffb84d' : ACCENT;
        roundRectPath(ctx, barX, barY, Math.max(3.2, barW * speedRatio), 3.2, 1.6);
        ctx.fill();
      }
      void t;

      // spin streak counter floating above the pivot
      if (spins > 0 || state === 'spinning') {
        const s = 1 + 0.32 * spinPop;
        const fs3 = Math.round(clamp(u * 0.085, 20, 40) * s);
        const ty = pad + fs3 * 0.62 + 4;
        ctx.save();
        ctx.font = `900 ${fs3}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = pal.dark ? 'rgba(10,8,36,0.85)' : 'rgba(255,255,255,0.9)';
        ctx.lineWidth = Math.max(3, fs3 * 0.2);
        const txt = `×${spins}`;
        ctx.strokeText(txt, cx, ty);
        ctx.fillStyle = spinPop > 0.3 ? '#ffcf5c' : pal.dark ? '#c7c5ff' : ACCENT;
        ctx.fillText(txt, cx, ty);
        ctx.font = `800 ${Math.round(fs3 * 0.3)}px ${FONT}`;
        ctx.fillStyle = pal.muted;
        ctx.fillText('SPINS STREAK', cx, ty + fs3 * 0.56);
        ctx.restore();
      }
      void h;
      void w;
    }

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();

      // ---------- physics ----------
      tickCd -= dt;
      sparkCd -= dt;
      pulse = Math.max(0, pulse - dt * 2.6);
      spinPop = Math.max(0, spinPop - dt * 2.6);
      spawnPop = Math.max(0, spawnPop - dt * 5);
      fallMsg = Math.max(0, fallMsg - dt * 1.05);

      if (state === 'ready') {
        angle = REST_ANGLE + Math.sin(t * 2.1) * 0.045;
        omega = 0;
      } else if (state === 'spinning') {
        const w0 = Math.abs(omega);
        let decel = w0 * DAMP;
        if (w0 < 14) decel += GRAV_DECEL * (1 - w0 / 14);
        const nw = Math.max(0, w0 - decel * dt);
        omega = (omega >= 0 ? 1 : -1) * nw;
        angle += omega * dt;
        rotAcc += nw * dt;
        totalRot += nw * dt;

        const newSpins = Math.floor(rotAcc / TAU);
        if (newSpins > spins) {
          spins = newSpins;
          spinPop = 1;
          if (spins > bestStreak) bestStreak = storage.best('pen-spin:best', spins);
          updateScore(true);
          audio.tone(520 + Math.min(spins, 12) * 38, 0.09, { type: 'triangle', gain: 0.07 });
        }

        // bearing ticks, pitch rises with speed
        const sr = clamp(nw / MAX_OMEGA, 0, 1);
        tickAcc += nw * dt;
        const step = TAU / 2;
        if (tickAcc >= step) {
          tickAcc = tickAcc % step;
          if (tickCd <= 0) {
            tickCd = 0.028;
            audio.play('tick', { pitch: 0.7 + sr * 1.3 + rand(-0.05, 0.05), gain: 0.024 + sr * 0.06 });
          }
        }

        api.setProgress(clamp(nw / MAX_OMEGA, 0, 1));

        if (nw < MIN_SPIN && !holding) startFall();
      } else if (state === 'falling') {
        fallT += dt;
        fallVY += L * 7.2 * dt;
        fallX += fallVX * dt;
        fallY += fallVY * dt;
        fallAng += fallVA * dt;
        if (fallT > 0.72) {
          state = 'ready';
          angle = REST_ANGLE;
          omega = 0;
          rotAcc = 0;
          spins = 0;
          fallX = 0;
          fallY = 0;
          spawnPop = 1;
          tickAcc = 0;
          updateScore(true);
          api.setProgress(0);
          audio.play('pop', { pitch: 0.9, gain: 0.12 });
        }
      }

      const speedRatio = clamp(Math.abs(omega) / MAX_OMEGA, 0, 1);
      const rpm = state === 'spinning' ? Math.round((Math.abs(omega) * 60) / TAU) : 0;

      // sparkles at high RPM
      if (state === 'spinning' && speedRatio > 0.38 && sparkCd <= 0) {
        sparkCd = 0.03;
        const dir = omega >= 0 ? 1 : -1;
        const tx = cx + Math.cos(angle) * FRONT * L;
        const ty = cy + Math.sin(angle) * FRONT * L;
        const tanX = -Math.sin(angle) * dir;
        const tanY = Math.cos(angle) * dir;
        const n = api.reducedMotion ? 1 : 2;
        for (let i = 0; i < n; i++) {
          const sp = 60 + speedRatio * 170;
          particles.spawn({
            x: tx + rand(-4, 4),
            y: ty + rand(-4, 4),
            vx: tanX * sp * rand(0.6, 1.1) + rand(-24, 24),
            vy: tanY * sp * rand(0.6, 1.1) + rand(-24, 24),
            max: rand(0.24, 0.5),
            size: rand(2, 4.2) * (L / 320) + 1,
            color: i === 0 ? '#ffffff' : '#c7c5ff',
            gravity: 60,
            drag: 0.93,
            shape: i % 2 === 0 ? 'spark' : 'circle',
          });
        }
      }
      particles.update(dt);

      // ---------- draw ----------
      drawBackdrop(pal, w, h, t);
      drawFinger(t);

      // pulse ring on press
      if (pulse > 0) {
        ctx.save();
        ctx.globalAlpha = pulse * 0.5;
        ctx.strokeStyle = pal.dark ? '#c7c5ff' : ACCENT;
        ctx.lineWidth = Math.max(2, L * 0.012) * pulse;
        ctx.beginPath();
        ctx.arc(cx, cy, L * (0.16 + (1 - pulse) * 0.32), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      if (state === 'falling') {
        const fade = clamp(1 - (fallT - 0.42) / 0.28, 0, 1);
        drawPen(fallAng, cx + fallX, cy + fallY, fade, 1);
      } else {
        drawTrail(pal, speedRatio);
        // pop-in when a fresh pen lands on the finger
        let scale = 1;
        if (spawnPop > 0) {
          const k = easeOutBack(clamp(1 - spawnPop, 0, 1));
          scale = lerp(0.6, 1, k);
        }
        drawPen(angle, cx, cy, 1, scale);
      }

      particles.draw(ctx);
      ctx.globalAlpha = 1;

      // ready-state attract ring (curved arrow hint) before the first real spin
      if (state === 'ready' && totalRot === 0) {
        const pulseA = 0.5 + 0.5 * Math.sin(t * 3.4);
        ctx.save();
        ctx.strokeStyle = hexToRgba(ACCENT, 0.3 + 0.35 * pulseA);
        ctx.lineWidth = Math.max(2, L * 0.012);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, L * 0.36, -0.2 + Math.sin(t * 2) * 0.1, 1.0 + Math.sin(t * 2) * 0.1);
        ctx.stroke();
        // arrow head
        const ah = 1.0 + Math.sin(t * 2) * 0.1;
        const ax = cx + Math.cos(ah) * L * 0.36;
        const ay = cy + Math.sin(ah) * L * 0.36;
        ctx.fillStyle = hexToRgba(ACCENT, 0.4 + 0.4 * pulseA);
        ctx.beginPath();
        ctx.moveTo(ax + 9, ay - 2);
        ctx.lineTo(ax - 6, ay + 6);
        ctx.lineTo(ax - 2, ay - 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // "slip" message after a fall
      if (fallMsg > 0) {
        const a = clamp(fallMsg * 1.6, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        const fs = Math.round(clamp(Math.min(w, h) * 0.05, 14, 22));
        ctx.font = `800 ${fs}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        const msg = 'Slip! Streak reset — flick again';
        ctx.strokeStyle = pal.dark ? 'rgba(10,8,36,0.85)' : 'rgba(255,255,255,0.92)';
        ctx.lineWidth = Math.max(3, fs * 0.24);
        ctx.strokeText(msg, cx, cy - L * 0.56);
        ctx.fillStyle = '#ff5a52';
        ctx.fillText(msg, cx, cy - L * 0.56);
        ctx.restore();
      }

      drawHud(pal, w, h, speedRatio, rpm, t);
    });

    api.hint('Flick or drag across the pen to spin it — keep it going!');
    return { destroy() {} };
  },
};

export default game;

import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, angleDiff, hexToRgba, TAU } from '../lib/math';
import { Particles } from '../lib/particles';

const MAX_OMEGA = 62; // rad/s (~592 RPM)
const DAMP = 0.2; // angular velocity retained per second of coasting
const ACCENT = '#8b5cf6';

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const particles = new Particles(180);

    let layoutW = 0;
    let layoutH = 0;
    let cx = 0;
    let cy = 0;
    let R = 0;

    let angle = -0.38;
    let angVel = 0;
    let dragging = false;
    let lastAng = 0;
    let lastR = 0;
    let lastMoveT = 0;
    let energyT = 0;
    let flickOmega = 0;
    let idleT = 0;
    let tickCooldown = 0;
    let tickAcc = 0;
    let sparkCd = 0;
    let pulse = 0;
    let scoreT = 0;
    let shownRpm = -1;
    let hasFlicked = false;

    let bestRpm = storage.get<number>('fidget-spinner:best', 0);

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      cx = w / 2;
      cy = h / 2;
      R = Math.min(w * 0.31, h * 0.34);
    }

    function updateScore() {
      const rpm = Math.round((Math.abs(angVel) * 60) / TAU);
      shownRpm = rpm;
      api.setScore('RPM', rpm, bestRpm > 0 ? bestRpm : undefined);
    }

    function emitRimBurst(strength: number) {
      const count = api.reducedMotion ? 4 : Math.round(6 + strength * 14);
      const dir = angVel >= 0 ? 1 : -1;
      const colors = ['#ffffff', '#c4b5fd', '#8b5cf6', '#fde68a'];
      for (let i = 0; i < count; i++) {
        const phi = rand(0, TAU);
        const r = R * rand(0.82, 1.06);
        const tx = -Math.sin(phi) * dir;
        const ty = Math.cos(phi) * dir;
        const ox = Math.cos(phi);
        const oy = Math.sin(phi);
        const sp = 70 + strength * 230 * rand(0.5, 1.1);
        particles.spawn({
          x: cx + ox * r,
          y: cy + oy * r,
          vx: tx * sp + ox * 40,
          vy: ty * sp + oy * 40,
          max: rand(0.4, 0.8),
          size: rand(2.5, 5.5),
          color: colors[i % colors.length],
          gravity: 110,
          drag: 0.94,
          shape: i % 3 === 0 ? 'spark' : 'circle',
        });
      }
    }

    pointer.onDown = (p) => {
      dragging = true;
      idleT = 0;
      const now = performance.now();
      lastMoveT = now;
      energyT = now;
      flickOmega = 0;
      lastAng = Math.atan2(p.y - cy, p.x - cx);
      lastR = Math.hypot(p.x - cx, p.y - cy);
      pulse = 1;
      audio.play('click', { pitch: 0.85, gain: 0.07 });
    };

    pointer.onMove = (p) => {
      if (!p.down || !dragging) return;
      const now = performance.now();
      const dtm = clamp((now - lastMoveT) / 1000, 0.004, 0.06);
      lastMoveT = now;

      const dx = p.x - cx;
      const dy = p.y - cy;
      const r = Math.hypot(dx, dy);

      // 1) angular motion of the pointer around the centre (works even across the middle).
      // Near the centre the angle is noisy, so weight it down when the pointer hugs the hub.
      const ang = Math.atan2(dy, dx);
      const wAng = clamp(Math.min(r, lastR) / (R * 0.2), 0.3, 1);
      const omegaAng = (angleDiff(lastAng, ang) / dtm) * wAng;
      lastAng = ang;
      lastR = r;

      // 2) tangential projection of the pointer's linear velocity
      let omegaTan = 0;
      if (r > 1) {
        const vx = (p.x - p.px) / dtm;
        const vy = (p.y - p.py) / dtm;
        const tx = -dy / r;
        const ty = dx / r;
        omegaTan = (vx * tx + vy * ty) / Math.max(r, R * 0.5);
      }

      let sample = Math.abs(omegaAng) > Math.abs(omegaTan) ? omegaAng : omegaTan;
      sample = clamp(sample, -MAX_OMEGA, MAX_OMEGA);

      // momentum envelope: a strong sample sets the flick speed, otherwise it fades in ~0.1s
      const age = Math.max(0, (now - energyT) / 1000);
      flickOmega *= Math.exp(-age / 0.11);
      if (Math.abs(sample) > Math.abs(flickOmega)) flickOmega = sample;
      energyT = now;

      angVel = lerp(angVel, flickOmega, 0.55);
      idleT = 0;

      if (Math.abs(sample) > 6) hasFlicked = true;
      if (Math.abs(sample) > 24 && sparkCd <= 0) {
        sparkCd = 0.045;
        const dir = sample > 0 ? 1 : -1;
        const rr = Math.max(r, R * 0.5);
        const tx = (-dy / rr) * dir;
        const ty = (dx / rr) * dir;
        const n = api.reducedMotion ? 1 : 2;
        for (let i = 0; i < n; i++) {
          const sp = 80 + rand(0, 120);
          particles.spawn({
            x: p.x,
            y: p.y,
            vx: tx * sp + rand(-24, 24),
            vy: ty * sp + rand(-24, 24),
            max: rand(0.28, 0.5),
            size: rand(2, 4.5),
            color: i === 0 ? '#ffffff' : '#c4b5fd',
            gravity: 40,
            drag: 0.93,
            shape: 'spark',
          });
        }
      }
    };

    pointer.onUp = () => {
      if (!dragging) return;
      dragging = false;
      const now = performance.now();
      const age = Math.max(0, (now - energyT) / 1000);
      flickOmega *= Math.exp(-age / 0.11);
      if (Math.abs(flickOmega) > Math.abs(angVel)) angVel = flickOmega;
      angVel = clamp(angVel, -MAX_OMEGA, MAX_OMEGA);
      idleT = 0;

      const rpm = Math.round((Math.abs(angVel) * 60) / TAU);
      if (rpm > 24) {
        const strength = clamp(Math.abs(angVel) / MAX_OMEGA, 0, 1);
        emitRimBurst(strength);
        audio.play('whoosh', { pitch: 0.8 + strength * 0.7, gain: 0.1 + strength * 0.1 });
      }
      if (hasFlicked && rpm > bestRpm) {
        bestRpm = storage.best('fidget-spinner:best', rpm);
      }
      updateScore();
    };

    function buildBodyPath() {
      const rHub = R * 0.44;
      const rCap = R * 0.27;
      const dLobe = R * 0.62;
      const rLobe = R * 0.35;
      ctx.beginPath();
      ctx.moveTo(rHub, 0);
      ctx.arc(0, 0, rHub, 0, TAU);
      for (let k = 0; k < 3; k++) {
        ctx.save();
        ctx.rotate((k * TAU) / 3);
        // arm capsule from hub to the weighted lobe
        ctx.moveTo(0, -rCap);
        ctx.lineTo(dLobe, -rCap);
        ctx.arc(dLobe, 0, rCap, -Math.PI / 2, Math.PI / 2);
        ctx.lineTo(0, rCap);
        ctx.closePath();
        // outer lobe
        ctx.moveTo(dLobe + rLobe, 0);
        ctx.arc(dLobe, 0, rLobe, 0, TAU);
        ctx.restore();
      }
    }

    function drawStreaks(speedRatio: number, pal: ReturnType<typeof P>) {
      if (speedRatio < 0.03) return;
      const dir = angVel >= 0 ? 1 : -1;
      const span = 0.32 + speedRatio * 0.95;
      const layers = [
        { rr: 1.0, w: 0.085, a: 0.3 },
        { rr: 1.1, w: 0.052, a: 0.2 },
        { rr: 1.2, w: 0.032, a: 0.13 },
      ];
      ctx.save();
      ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const tip = angle + (k * TAU) / 3;
        for (let j = 0; j < 5; j++) {
          const sub = span / 5;
          const a0 = tip - dir * (sub * (j + 1));
          const a1 = tip - dir * (sub * j);
          const fade = 1 - (j / 5) * 0.82;
          for (const L of layers) {
            ctx.strokeStyle = hexToRgba(pal.dark ? '#d8ccff' : '#7c5cf0', L.a * speedRatio * fade);
            ctx.lineWidth = R * L.w * (1 - (j / 5) * 0.5);
            ctx.beginPath();
            ctx.arc(cx, cy, R * L.rr, a0, a1, dir < 0);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    function drawSpinner(pal: ReturnType<typeof P>) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      // dark contour pass (later covered by fills so only the outer outline remains)
      buildBodyPath();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = pal.dark ? '#17102f' : '#2c1c6e';
      ctx.lineWidth = Math.max(2.5, R * 0.05);
      ctx.stroke();

      // metallic body fill
      const bodyG = ctx.createLinearGradient(-R, -R, R, R);
      bodyG.addColorStop(0, '#f6f3ff');
      bodyG.addColorStop(0.2, '#cfc0ff');
      bodyG.addColorStop(0.5, '#8b5cf6');
      bodyG.addColorStop(0.78, '#5b34d6');
      bodyG.addColorStop(1, '#3a219c');
      ctx.fillStyle = bodyG;
      buildBodyPath();
      ctx.fill();

      // subtle darker under-shade on the lower blades
      const shadeG = ctx.createLinearGradient(0, -R * 0.2, 0, R);
      shadeG.addColorStop(0, 'rgba(20,10,70,0)');
      shadeG.addColorStop(1, 'rgba(20,10,70,0.28)');
      ctx.fillStyle = shadeG;
      buildBodyPath();
      ctx.fill();

      // bearing caps + accent rings on each arm
      for (let k = 0; k < 3; k++) {
        ctx.save();
        ctx.rotate((k * TAU) / 3);
        const capX = R * 0.65;
        const capR = R * 0.155;

        // accent ring around cap
        ctx.strokeStyle = hexToRgba('#fde68a', 0.6);
        ctx.lineWidth = Math.max(1.5, R * 0.022);
        ctx.beginPath();
        ctx.arc(capX, 0, capR * 1.26, 0, TAU);
        ctx.stroke();

        // steel bearing cap
        const capG = ctx.createRadialGradient(capX - capR * 0.36, -capR * 0.4, capR * 0.06, capX, 0, capR * 1.05);
        capG.addColorStop(0, '#ffffff');
        capG.addColorStop(0.35, '#e8ebf5');
        capG.addColorStop(0.72, '#a7aec4');
        capG.addColorStop(1, '#5c6380');
        ctx.fillStyle = capG;
        ctx.beginPath();
        ctx.arc(capX, 0, capR, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(28,18,72,0.6)';
        ctx.lineWidth = Math.max(1, R * 0.015);
        ctx.stroke();

        // inner bearing slot
        const slotG = ctx.createRadialGradient(capX - capR * 0.18, -capR * 0.2, capR * 0.03, capX, 0, capR * 0.52);
        slotG.addColorStop(0, '#8d93ad');
        slotG.addColorStop(1, '#343a52');
        ctx.fillStyle = slotG;
        ctx.beginPath();
        ctx.arc(capX, 0, capR * 0.5, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(capX - capR * 0.16, -capR * 0.18, capR * 0.11, 0, TAU);
        ctx.fill();

        // small vent dots on the arm
        ctx.fillStyle = 'rgba(30,16,90,0.32)';
        for (const sx of [0.4, 0.47]) {
          for (const sy of [-0.09, 0.09]) {
            ctx.beginPath();
            ctx.arc(R * sx, R * sy, R * 0.028, 0, TAU);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // hub: metal ring with hollow centre
      const rOut = R * 0.44;
      const rIn = R * 0.215;
      const ringG = ctx.createLinearGradient(-rOut, -rOut, rOut, rOut);
      ringG.addColorStop(0, '#ffffff');
      ringG.addColorStop(0.35, '#dcd4ff');
      ringG.addColorStop(0.65, '#8b6cf2');
      ringG.addColorStop(1, '#2f1c80');
      ctx.fillStyle = ringG;
      ctx.beginPath();
      ctx.arc(0, 0, rOut * 0.9, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(28,18,72,0.55)';
      ctx.lineWidth = Math.max(1, R * 0.015);
      ctx.stroke();

      // recessed inner lip
      const lipG = ctx.createLinearGradient(-rIn, -rIn, rIn, rIn);
      lipG.addColorStop(0, pal.dark ? 'rgba(0,0,0,0.7)' : 'rgba(44,28,110,0.42)');
      lipG.addColorStop(1, pal.dark ? 'rgba(140,120,240,0.4)' : 'rgba(255,255,255,0.95)');
      ctx.fillStyle = lipG;
      ctx.beginPath();
      ctx.arc(0, 0, rIn, 0, TAU);
      ctx.fill();
      // hollow centre shows the backdrop through the bearing
      ctx.fillStyle = pal.dark ? '#0e0d20' : '#e9e6fc';
      ctx.beginPath();
      ctx.arc(0, 0, rIn * 0.84, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.16)' : 'rgba(60,40,150,0.22)';
      ctx.lineWidth = Math.max(1, R * 0.012);
      ctx.beginPath();
      ctx.arc(0, 0, rIn * 0.84, 0, TAU);
      ctx.stroke();

      ctx.restore();

      // world-fixed light sheen (sliding over the blades makes rotation obvious)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      buildBodyPath();
      ctx.clip();
      ctx.rotate(-angle);
      const sheen = ctx.createLinearGradient(-R * 0.95, -R * 0.95, R * 0.8, R * 0.9);
      sheen.addColorStop(0, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.3, 'rgba(255,255,255,0.36)');
      sheen.addColorStop(0.44, 'rgba(255,255,255,0.06)');
      sheen.addColorStop(0.58, 'rgba(255,255,255,0)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(-R * 1.15, -R * 1.15, R * 2.3, R * 2.3);
      const bloom = ctx.createRadialGradient(-R * 0.42, -R * 0.5, 0, -R * 0.42, -R * 0.5, R * 0.8);
      bloom.addColorStop(0, 'rgba(255,255,255,0.34)');
      bloom.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = bloom;
      ctx.fillRect(-R * 1.15, -R * 1.15, R * 2.3, R * 2.3);
      ctx.restore();
    }

    api.onFrame((dt, t) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();

      // ---------- physics ----------
      angVel *= Math.pow(DAMP, dt);
      if (Math.abs(angVel) < 0.015) angVel = 0;
      angle = (angle + angVel * dt) % TAU;

      if (dragging) {
        idleT = 0;
      } else {
        idleT += dt;
        // gentle auto-impulse so the spinner never feels dead
        if (idleT > 1.6 && Math.abs(angVel) < 0.45) {
          angVel += (Math.random() < 0.5 ? -1 : 1) * rand(2.0, 3.2);
          idleT = 0.6;
        }
      }

      const speedRatio = clamp(Math.abs(angVel) / MAX_OMEGA, 0, 1);

      // bearing ticks proportional to speed, pitch rises with speed
      tickCooldown -= dt;
      tickAcc = Math.min(tickAcc + Math.abs(angVel) * dt, TAU);
      if (tickCooldown <= 0 && tickAcc >= TAU / 3) {
        tickAcc = tickAcc % (TAU / 3);
        tickCooldown = 0.03;
        audio.play('tick', {
          pitch: 0.7 + speedRatio * 1.3 + rand(-0.05, 0.05),
          gain: 0.026 + speedRatio * 0.062,
        });
      }

      sparkCd -= dt;
      pulse = Math.max(0, pulse - dt * 2.6);
      particles.update(dt);

      scoreT -= dt;
      if (scoreT <= 0) {
        const rpm = Math.round((Math.abs(angVel) * 60) / TAU);
        if (rpm !== shownRpm) updateScore();
        scoreT = 0.07;
      }

      // ---------- background ----------
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (pal.dark) {
        bg.addColorStop(0, '#0b0a1b');
        bg.addColorStop(1, '#151233');
      } else {
        bg.addColorStop(0, '#f4f2ff');
        bg.addColorStop(1, '#e3defb');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // soft accent glow behind the spinner
      const glowR = R * 2.2;
      const glow = ctx.createRadialGradient(cx, cy, R * 0.15, cx, cy, glowR);
      glow.addColorStop(0, hexToRgba(ACCENT, pal.dark ? 0.3 : 0.2));
      glow.addColorStop(0.55, hexToRgba(ACCENT, pal.dark ? 0.08 : 0.06));
      glow.addColorStop(1, hexToRgba(ACCENT, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(cx - glowR, cy - glowR, glowR * 2, glowR * 2);

      // faint orbit guides
      ctx.save();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.07)' : 'rgba(80,60,180,0.10)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.2, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([5, 9]);
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.49, 0, TAU);
      ctx.stroke();
      ctx.restore();

      // drop shadow under the toy
      ctx.save();
      const sh = ctx.createRadialGradient(cx, cy + R * 0.2, R * 0.1, cx, cy + R * 0.2, R * 1.3);
      sh.addColorStop(0, pal.dark ? 'rgba(0,0,0,0.55)' : 'rgba(58,40,130,0.26)');
      sh.addColorStop(0.6, pal.dark ? 'rgba(0,0,0,0.26)' : 'rgba(58,40,130,0.1)');
      sh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx, cy + R * 0.2, R * 1.26, R * 1.02, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      // motion-blur streaks (under the body so only the trailing outer part shows)
      drawStreaks(speedRatio, pal);

      drawSpinner(pal);

      // RPM gauge ring
      const gaugeR = R * 1.36;
      const lw = Math.max(3, R * 0.032);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.1)' : 'rgba(70,50,160,0.12)';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(cx, cy, gaugeR, 0, TAU);
      ctx.stroke();
      if (speedRatio > 0.004) {
        ctx.strokeStyle = hexToRgba(pal.dark ? '#a78bfa' : ACCENT, 0.92);
        ctx.beginPath();
        ctx.arc(cx, cy, gaugeR, -Math.PI / 2, -Math.PI / 2 + TAU * speedRatio);
        ctx.stroke();
      }
      if (bestRpm > 0) {
        const bx = clamp(bestRpm / 592, 0, 1);
        const ba = -Math.PI / 2 + TAU * bx;
        ctx.strokeStyle = pal.dark ? 'rgba(253,230,138,0.9)' : 'rgba(234,140,10,0.9)';
        ctx.lineWidth = Math.max(2, lw * 0.6);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ba) * (gaugeR - lw), cy + Math.sin(ba) * (gaugeR - lw));
        ctx.lineTo(cx + Math.cos(ba) * (gaugeR + lw), cy + Math.sin(ba) * (gaugeR + lw));
        ctx.stroke();
      }
      ctx.restore();

      // click / tap pulse ring
      if (pulse > 0) {
        ctx.save();
        ctx.globalAlpha = pulse * 0.5;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, R * 0.03) * pulse;
        ctx.beginPath();
        ctx.arc(cx, cy, R * (0.5 + (1 - pulse) * 0.75), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      particles.draw(ctx);
      ctx.globalAlpha = 1;
    });

    api.hint('Drag anywhere to flick the spinner — release while moving for max RPM');
  },
};

export default game;

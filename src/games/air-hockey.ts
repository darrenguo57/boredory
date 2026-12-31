import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, seeded, TAU, easeOutCubic, roundRectPath, hexToRgba } from '../lib/math';
import { Particles } from '../lib/particles';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const WIN = 7;

interface Pad {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio } = api;
    const parts = new Particles(240);

    /* ------------------------------ layout ------------------------------ */
    let lw = 0;
    let lh = 0;
    const rk = { x: 0, y: 0, w: 0, h: 0 };
    let cx = 0;
    let cy = 0;
    let pr = 26;
    let puckR = 18;
    let goalHalf = 70;
    let goalDepth = 16;
    let rimW = 8;
    let aiSpeed = 520;
    let maxPadV = 1600;
    const vents: { x: number; y: number; p: number }[] = [];
    const vrnd = seeded(31415);
    const starSeeds: { x: number; y: number; r: number; p: number }[] = [];
    for (let i = 0; i < 40; i++) starSeeds.push({ x: vrnd(), y: vrnd(), r: 0.6 + vrnd() * 1.4, p: vrnd() * TAU });

    /* ------------------------------- state ------------------------------- */
    type Phase = 'serve' | 'live' | 'goal' | 'over';
    let phase: Phase = 'serve';
    let time = 0;
    let playerScore = 0;
    let cpuScore = 0;
    let winner: 'player' | 'cpu' | null = null;
    let serveT = 0.55;
    const SERVE_DELAY = 0.85;
    let goalT = 0;
    let goalSide: 'player' | 'cpu' = 'player';
    let goalX = 0;
    let overT = 0;
    let stallT = 0;
    let shake = 0;
    let flash = 0;
    let sfxT = 0;
    let pointerActive = false;
    const raw = { x: 0, y: 0 };

    const player: Pad = { x: 0, y: 0, vx: 0, vy: 0 };
    const ai: Pad = { x: 0, y: 0, vx: 0, vy: 0 };
    const puck = { x: 0, y: 0, vx: 0, vy: 0 };
    const trail: { x: number; y: number }[] = [];
    const rings: { x: number; y: number; t: number; c: string; r: number }[] = [];
    let playerHome = { x: 0, y: 0 };
    let aiHome = { x: 0, y: 0 };

    function computeLayout(w: number, h: number) {
      lw = w;
      lh = h;
      const m = clamp(Math.min(w, h) * 0.06, 10, 28);
      rk.x = m;
      rk.y = m;
      rk.w = w - m * 2;
      rk.h = h - m * 2;
      cx = w / 2;
      cy = h / 2;
      pr = clamp(Math.min(rk.w, rk.h) * 0.085, 15, 34);
      puckR = pr * 0.68;
      goalHalf = clamp(rk.h * 0.17, 40, rk.h * 0.24);
      goalDepth = clamp(rk.w * 0.04, 9, 24);
      rimW = clamp(Math.min(rk.w, rk.h) * 0.03, 5, 12);
      aiSpeed = rk.w * 0.66;
      maxPadV = rk.w * 2.2;
      playerHome = { x: rk.x + rk.w * 0.14, y: cy };
      aiHome = { x: rk.x + rk.w * 0.86, y: cy };
      vents.length = 0;
      for (let ix = 0; ix < 11; ix++) {
        for (let iy = 0; iy < 6; iy++) {
          const fx = (ix + 0.5) / 11;
          const fy = (iy + 0.5) / 6;
          vents.push({ x: rk.x + fx * rk.w, y: rk.y + fy * rk.h, p: vrnd() * TAU });
        }
      }
    }

    function updateScoreBadge() {
      api.setScore('Score', `${playerScore} — ${cpuScore}`);
    }

    function setPuckCenter() {
      puck.x = cx;
      puck.y = cy;
      puck.vx = 0;
      puck.vy = 0;
      trail.length = 0;
    }

    function beginServe(delay: number) {
      phase = 'serve';
      serveT = delay;
      setPuckCenter();
      ai.x = aiHome.x;
      ai.y = aiHome.y;
      ai.vx = 0;
      ai.vy = 0;
      player.x = playerHome.x;
      player.y = playerHome.y;
      player.vx = 0;
      player.vy = 0;
      stallT = 0;
    }

    function startMatch() {
      playerScore = 0;
      cpuScore = 0;
      winner = null;
      overT = 0;
      shake = 0;
      flash = 0;
      rings.length = 0;
      parts.clear();
      updateScoreBadge();
      api.setProgress(null);
      beginServe(0.55);
    }

    function launchPuck() {
      const dir = Math.random() < 0.5 ? -1 : 1;
      const sp = rk.w * 0.5;
      const ang = rand(-0.42, 0.42);
      puck.vx = dir * sp * Math.cos(ang);
      puck.vy = sp * Math.sin(ang) * 0.72;
      phase = 'live';
      stallT = 0;
      audio.play('drop', { pitch: 1.15, gain: 0.18 });
      rings.push({ x: cx, y: cy, t: 0, c: '#ffffff', r: puckR * 2.4 });
    }

    function scoreGoal(side: 'player' | 'cpu') {
      if (phase !== 'live') return;
      if (side === 'player') playerScore++;
      else cpuScore++;
      phase = 'goal';
      goalSide = side;
      goalT = 0;
      trail.length = 0;
      goalX = side === 'cpu' ? rk.x + goalDepth * 1.1 : rk.x + rk.w - goalDepth * 1.1;
      flash = 1;
      if (!api.reducedMotion) shake = 0.85;
      api.feel.hitStop(0.06);
      api.feel.haptic(18);
      updateScoreBadge();
      const cols = side === 'player' ? ['#5ac8fa', '#ffffff', '#a8e8ff'] : ['#ff9f5a', '#ffffff', '#ffd0a8'];
      const reduced = api.reducedMotion;
      parts.burst(goalX, puck.y, {
        count: reduced ? 10 : 30,
        colors: cols,
        speed: rk.w * 0.55,
        life: 0.75,
        size: puckR * 0.32,
        gravity: 60,
        drag: 0.93,
        shape: 'square',
      });
      parts.burst(goalX, puck.y, {
        count: reduced ? 6 : 14,
        colors: cols,
        speed: rk.w * 0.8,
        life: 0.5,
        size: puckR * 0.26,
        drag: 0.94,
        shape: 'spark',
      });
      rings.push({ x: goalX, y: puck.y, t: 0, c: side === 'player' ? '#5ac8fa' : '#ff9f5a', r: rk.h * 0.42 });
      if (side === 'player') {
        audio.play('chime', { pitch: 1.1, gain: 0.24 });
        audio.play('pop', { pitch: 0.85, gain: 0.2 });
      } else {
        audio.play('error', { pitch: 0.72, gain: 0.15 });
        audio.play('thud', { pitch: 0.8, gain: 0.22 });
      }
      if (playerScore >= WIN) winner = 'player';
      else if (cpuScore >= WIN) winner = 'cpu';
    }

    /* ------------------------------- input ------------------------------- */
    pointer.onDown = (p) => {
      if (phase === 'over') {
        if (overT > 0.4) startMatch();
        return;
      }
      raw.x = p.x;
      raw.y = p.y;
      pointerActive = true;
    };
    pointer.onMove = (p) => {
      if (p.down) {
        raw.x = p.x;
        raw.y = p.y;
        pointerActive = true;
      }
    };
    pointer.onHover = (x, y) => {
      raw.x = x;
      raw.y = y;
      pointerActive = true;
    };

    /* ------------------------------ helpers ------------------------------ */
    function hitSound(power: number) {
      if (sfxT > 0) return;
      sfxT = 0.06;
      const k = clamp(power / (rk.w * 1.1), 0, 1);
      if (k > 0.55) audio.play('boing', { pitch: 0.9 + k * 0.5, gain: 0.14 + k * 0.14 });
      else audio.play('tick', { pitch: 1.1 + k * 0.7, gain: 0.16 + k * 0.1 });
    }

    function collidePaddle(pad: Pad, isPlayer: boolean) {
      const dx = puck.x - pad.x;
      const dy = puck.y - pad.y;
      const d = Math.hypot(dx, dy);
      const minD = puckR + pr;
      if (d >= minD || d < 0.0001) return;
      const nx = dx / d;
      const ny = dy / d;
      // push the puck out of the paddle
      puck.x = pad.x + nx * (minD + 0.5);
      puck.y = pad.y + ny * (minD + 0.5);
      // reflect relative velocity
      const rvx = puck.vx - pad.vx;
      const rvy = puck.vy - pad.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const j = -1.98 * vn;
        puck.vx += j * nx;
        puck.vy += j * ny;
      }
      // paddle momentum adds extra punch
      const padAlong = pad.vx * nx + pad.vy * ny;
      if (padAlong > 0) {
        puck.vx += nx * padAlong * 0.5;
        puck.vy += ny * padAlong * 0.5;
      }
      // guarantee the puck leaves the paddle with a lively pace
      const outV = puck.vx * nx + puck.vy * ny;
      const minOut = rk.w * 0.46;
      if (outV < minOut) {
        puck.vx += nx * (minOut - outV);
        puck.vy += ny * (minOut - outV);
      }
      const maxSp = rk.w * 1.75;
      const sp = Math.hypot(puck.vx, puck.vy);
      if (sp > maxSp) {
        puck.vx *= maxSp / sp;
        puck.vy *= maxSp / sp;
      }
      const power = Math.hypot(pad.vx, pad.vy);
      hitSound(Math.max(power, sp * 0.5));
      rings.push({ x: pad.x + nx * pr, y: pad.y + ny * pr, t: 0, c: isPlayer ? '#bdefff' : '#ffd0a8', r: pr * 1.5 });
      parts.burst(pad.x + nx * pr, pad.y + ny * pr, {
        count: api.reducedMotion ? 3 : 7,
        colors: isPlayer ? ['#ffffff', '#a8e8ff', '#5ac8fa'] : ['#ffffff', '#ffc48a', '#ff9f5a'],
        speed: 220,
        angle: Math.atan2(ny, nx),
        spread: 1.8,
        life: 0.35,
        size: 3.4,
        drag: 0.94,
        shape: 'spark',
      });
    }

    /* ------------------------------ drawing ------------------------------ */
    function drawBackdrop(w: number, h: number) {
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#081426');
      bg.addColorStop(0.5, '#0d2038');
      bg.addColorStop(1, '#07101f');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // subtle stars / dust in the dark surround
      for (const s of starSeeds) {
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.2 + s.p));
        ctx.fillStyle = `rgba(140,205,255,${0.14 * tw})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, TAU);
        ctx.fill();
      }
      // ambient glow behind the table
      const gl = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.2, cx, cy, Math.max(w, h) * 0.72);
      gl.addColorStop(0, 'rgba(90,200,250,0.22)');
      gl.addColorStop(0.6, 'rgba(60,140,230,0.08)');
      gl.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(0, 0, w, h);
    }

    function rinkPath(inflate: number, radius: number) {
      roundRectPath(ctx, rk.x - inflate, rk.y - inflate, rk.w + inflate * 2, rk.h + inflate * 2, radius);
    }

    function drawTable() {
      const rad = Math.min(rk.w, rk.h) * 0.11;

      // outer frame
      rinkPath(rimW, rad + rimW);
      const rim = ctx.createLinearGradient(0, rk.y - rimW, 0, rk.y + rk.h + rimW);
      rim.addColorStop(0, '#e9f6ff');
      rim.addColorStop(0.28, '#9cc9ea');
      rim.addColorStop(0.72, '#4d82b3');
      rim.addColorStop(1, '#28486e');
      ctx.fillStyle = rim;
      ctx.fill();
      // soft outer shadow
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = Math.max(3, rimW * 0.5);
      rinkPath(rimW * 1.5, rad + rimW * 1.6);
      ctx.stroke();

      // ice surface
      rinkPath(0, rad);
      const ice = ctx.createLinearGradient(0, rk.y, 0, rk.y + rk.h);
      ice.addColorStop(0, '#3aa3ea');
      ice.addColorStop(0.42, '#1f74c8');
      ice.addColorStop(1, '#124a95');
      ctx.fillStyle = ice;
      ctx.fill();

      // keep all inner markings inside the rounded rink
      ctx.save();
      rinkPath(0, rad);
      ctx.clip();

      // glossy diagonal sheen
      const sheen = ctx.createLinearGradient(rk.x, rk.y, rk.x + rk.w * 0.6, rk.y + rk.h);
      sheen.addColorStop(0, 'rgba(255,255,255,0.2)');
      sheen.addColorStop(0.35, 'rgba(255,255,255,0.04)');
      sheen.addColorStop(0.36, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(rk.x, rk.y, rk.w, rk.h);

      // glowing air vents
      const vr = clamp(Math.min(rk.w, rk.h) * 0.011, 1.4, 3.2);
      for (const v of vents) {
        const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * 2.4 + v.p));
        ctx.fillStyle = `rgba(160,235,255,${0.14 + pulse * 0.3})`;
        ctx.beginPath();
        ctx.arc(v.x, v.y, vr * (0.8 + pulse * 0.5), 0, TAU);
        ctx.fill();
        ctx.fillStyle = `rgba(210,248,255,${0.1 + pulse * 0.18})`;
        ctx.beginPath();
        ctx.arc(v.x, v.y, vr * 3.2, 0, TAU);
        ctx.fill();
      }

      // goal creases (half discs bulging in from each end)
      const creaseR = goalHalf * 1.42;
      for (const side of [0, 1]) {
        const gx = side === 0 ? rk.x : rk.x + rk.w;
        const a0 = side === 0 ? -Math.PI / 2 : Math.PI / 2;
        const a1 = side === 0 ? Math.PI / 2 : Math.PI * 1.5;
        ctx.beginPath();
        ctx.moveTo(gx, cy - goalHalf * 1.42);
        ctx.arc(gx, cy, creaseR, a0, a1);
        ctx.closePath();
        ctx.fillStyle = side === 0 ? 'rgba(120,220,255,0.2)' : 'rgba(255,190,120,0.18)';
        ctx.fill();
        ctx.strokeStyle = side === 0 ? 'rgba(190,240,255,0.75)' : 'rgba(255,220,180,0.75)';
        ctx.lineWidth = Math.max(2, rk.h * 0.008);
        ctx.stroke();
      }

      // centre line + circle
      const lwMark = Math.max(2.5, rk.h * 0.012);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = lwMark;
      ctx.beginPath();
      ctx.moveTo(cx, rk.y);
      ctx.lineTo(cx, rk.y + rk.h);
      ctx.stroke();
      const cr = rk.h * 0.19;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2.5, lwMark * 1.3), 0, TAU);
      ctx.fill();
      // little centre ticks
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = Math.max(1.5, lwMark * 0.6);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * cr * 0.45, cy - cr * 0.16);
        ctx.lineTo(cx + s * cr * 0.45, cy + cr * 0.16);
        ctx.stroke();
      }

      // goal pockets
      for (const side of [0, 1]) {
        const gx = side === 0 ? rk.x : rk.x + rk.w - goalDepth * 2.3;
        const gy = cy - goalHalf;
        const gw = goalDepth * 2.3;
        const gh = goalHalf * 2;
        roundRectPath(ctx, gx, gy, gw, gh, Math.min(8, goalDepth * 0.5));
        ctx.fillStyle = 'rgba(4,12,26,0.82)';
        ctx.fill();
        // net lines
        ctx.strokeStyle = side === 0 ? 'rgba(120,210,250,0.35)' : 'rgba(255,180,110,0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        const step = Math.max(6, gh / 9);
        for (let yy = gy + step; yy < gy + gh; yy += step) {
          ctx.moveTo(gx + 2, yy);
          ctx.lineTo(gx + gw - 2, yy);
        }
        ctx.stroke();
        // glowing goal posts
        const col = side === 0 ? '#5ac8fa' : '#ff9f5a';
        for (const s of [-1, 1]) {
          const py = cy + s * goalHalf;
          ctx.fillStyle = hexToRgba(col, 0.28);
          ctx.beginPath();
          ctx.arc(gx + gw, py, goalHalf * 0.34, 0, TAU);
          ctx.fill();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(gx + gw, py, Math.max(3, goalHalf * 0.1), 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.beginPath();
          ctx.arc(gx + gw - goalHalf * 0.02, py - goalHalf * 0.02, Math.max(1.4, goalHalf * 0.04), 0, TAU);
          ctx.fill();
        }
        // goal line
        ctx.strokeStyle = hexToRgba(col, 0.9);
        ctx.lineWidth = Math.max(2, rk.h * 0.009);
        ctx.beginPath();
        ctx.moveTo(gx + gw, cy - goalHalf);
        ctx.lineTo(gx + gw, cy + goalHalf);
        ctx.stroke();
      }
      ctx.restore();

      // inner rim highlight
      rinkPath(0, rad);
      ctx.strokeStyle = 'rgba(210,245,255,0.55)';
      ctx.lineWidth = Math.max(1.5, rimW * 0.22);
      ctx.stroke();
    }

    function drawPaddle(pad: Pad, isPlayer: boolean, speedFrac: number) {
      const glowCol = isPlayer ? '#5ac8fa' : '#ff9f5a';
      // glow when moving fast
      if (speedFrac > 0.25) {
        const g = ctx.createRadialGradient(pad.x, pad.y, pr * 0.5, pad.x, pad.y, pr * (1.6 + speedFrac * 0.7));
        g.addColorStop(0, hexToRgba(glowCol, 0.34 * speedFrac));
        g.addColorStop(1, hexToRgba(glowCol, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pad.x, pad.y, pr * (1.6 + speedFrac * 0.7), 0, TAU);
        ctx.fill();
      }
      // drop shadow
      ctx.fillStyle = 'rgba(3,12,26,0.42)';
      ctx.beginPath();
      ctx.ellipse(pad.x + pr * 0.12, pad.y + pr * 0.24, pr * 1.02, pr * 0.94, 0, 0, TAU);
      ctx.fill();

      // body
      const body = ctx.createRadialGradient(pad.x - pr * 0.32, pad.y - pr * 0.36, pr * 0.08, pad.x, pad.y, pr * 1.05);
      if (isPlayer) {
        body.addColorStop(0, '#ffffff');
        body.addColorStop(0.4, '#9fe6ff');
        body.addColorStop(0.8, '#2f9fe0');
        body.addColorStop(1, '#166a9e');
      } else {
        body.addColorStop(0, '#fff6ec');
        body.addColorStop(0.4, '#ffc48a');
        body.addColorStop(0.8, '#e8842f');
        body.addColorStop(1, '#a3521a');
      }
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, pr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = isPlayer ? 'rgba(220,248,255,0.85)' : 'rgba(255,236,214,0.85)';
      ctx.lineWidth = Math.max(1.5, pr * 0.09);
      ctx.stroke();

      // inner ring
      ctx.strokeStyle = isPlayer ? 'rgba(20,96,150,0.55)' : 'rgba(140,66,16,0.55)';
      ctx.lineWidth = Math.max(1.2, pr * 0.075);
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, pr * 0.68, 0, TAU);
      ctx.stroke();

      // knob
      const kg = ctx.createRadialGradient(pad.x - pr * 0.12, pad.y - pr * 0.14, pr * 0.03, pad.x, pad.y, pr * 0.44);
      if (isPlayer) {
        kg.addColorStop(0, '#d8f6ff');
        kg.addColorStop(0.5, '#5ac8fa');
        kg.addColorStop(1, '#1b7fc4');
      } else {
        kg.addColorStop(0, '#ffe2c4');
        kg.addColorStop(0.5, '#ff9f5a');
        kg.addColorStop(1, '#c9661c');
      }
      ctx.fillStyle = kg;
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, pr * 0.44, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.ellipse(pad.x - pr * 0.14, pad.y - pr * 0.18, pr * 0.14, pr * 0.08, -0.5, 0, TAU);
      ctx.fill();
    }

    function drawPuck() {
      if (phase !== 'goal' && phase !== 'serve' && phase !== 'live') return;
      // motion trail
      for (let i = 0; i < trail.length; i++) {
        const k = (i + 1) / trail.length;
        ctx.fillStyle = `rgba(140,225,255,${0.05 + k * 0.16})`;
        ctx.beginPath();
        ctx.arc(trail[i].x, trail[i].y, puckR * (0.35 + k * 0.55), 0, TAU);
        ctx.fill();
      }
      // glow
      const gl = ctx.createRadialGradient(puck.x, puck.y, puckR * 0.4, puck.x, puck.y, puckR * 2.7);
      gl.addColorStop(0, 'rgba(120,220,255,0.4)');
      gl.addColorStop(0.55, 'rgba(90,200,250,0.14)');
      gl.addColorStop(1, 'rgba(90,200,250,0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(puck.x, puck.y, puckR * 2.7, 0, TAU);
      ctx.fill();
      // shadow
      ctx.fillStyle = 'rgba(3,12,26,0.45)';
      ctx.beginPath();
      ctx.ellipse(puck.x + puckR * 0.12, puck.y + puckR * 0.26, puckR * 1.02, puckR * 0.9, 0, 0, TAU);
      ctx.fill();
      // body
      const g = ctx.createRadialGradient(puck.x - puckR * 0.34, puck.y - puckR * 0.38, puckR * 0.08, puck.x, puck.y, puckR * 1.08);
      g.addColorStop(0, '#9aa6bd');
      g.addColorStop(0.4, '#4a5468');
      g.addColorStop(0.8, '#20273a');
      g.addColorStop(1, '#0b101c');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(puck.x, puck.y, puckR, 0, TAU);
      ctx.fill();
      // glowing ring
      const pulse = 0.7 + 0.3 * Math.sin(time * 6);
      ctx.strokeStyle = `rgba(140,225,255,${0.65 * pulse})`;
      ctx.lineWidth = Math.max(1.6, puckR * 0.14);
      ctx.beginPath();
      ctx.arc(puck.x, puck.y, puckR * 0.7, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(215,248,255,0.95)';
      ctx.beginPath();
      ctx.arc(puck.x, puck.y, puckR * 0.22, 0, TAU);
      ctx.fill();
      // rim light
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = Math.max(1.2, puckR * 0.07);
      ctx.beginPath();
      ctx.arc(puck.x, puck.y, puckR * 0.98, Math.PI * 1.05, Math.PI * 1.65);
      ctx.stroke();
    }

    function drawRings() {
      for (const r of rings) {
        const k = clamp(r.t / 0.36, 0, 1);
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.strokeStyle = r.c;
        ctx.lineWidth = Math.max(2, 5 * (1 - k));
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r * (0.3 + easeOutCubic(k) * 0.9), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawScore() {
      const fs = clamp(Math.min(rk.w, rk.h) * 0.052, 14, 24);
      const py = rk.y + clamp(rk.h * 0.1, 18, 42);
      const pw = fs * 11.5;
      const ph = fs * 1.9;
      ctx.save();
      roundRectPath(ctx, cx - pw / 2, py - ph / 2, pw, ph, ph / 2);
      ctx.fillStyle = 'rgba(6,18,38,0.62)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,230,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textBaseline = 'middle';
      ctx.font = `800 ${fs}px ${FONT}`;
      const parts2: { t: string; c: string }[] = [
        { t: 'YOU ', c: '#7fd8ff' },
        { t: `${playerScore}`, c: '#ffffff' },
        { t: '  —  ', c: 'rgba(220,240,255,0.55)' },
        { t: `${cpuScore}`, c: '#ffffff' },
        { t: ' CPU', c: '#ffb37a' },
      ];
      let total = 0;
      for (const p of parts2) total += ctx.measureText(p.t).width;
      let x = cx - total / 2;
      ctx.textAlign = 'left';
      for (const p of parts2) {
        ctx.fillStyle = p.c;
        ctx.fillText(p.t, x, py + 1);
        x += ctx.measureText(p.t).width;
      }
      // tiny subtitle
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.max(9, fs * 0.52)}px ${FONT}`;
      ctx.fillStyle = 'rgba(215,238,255,0.68)';
      ctx.fillText(`FIRST TO ${WIN}`, cx, py + ph * 0.5 + Math.max(8, fs * 0.62));
      ctx.restore();
    }

    function drawServeHint() {
      if (phase !== 'serve') return;
      const k = clamp(1 - serveT / 0.55, 0, 1);
      // pulsing countdown ring on the centre spot
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = Math.max(2, puckR * 0.14);
      ctx.beginPath();
      ctx.arc(cx, cy, puckR * (1.5 + Math.sin(time * 7) * 0.12), 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#5ac8fa';
      ctx.beginPath();
      ctx.arc(cx, cy, puckR * 2.1, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(serveT / 0.55, 0, 1));
      ctx.stroke();
      ctx.restore();
      if (k >= 0 && serveT > 0.15) {
        const fs = clamp(Math.min(rk.w, rk.h) * 0.05, 12, 22);
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${fs}px ${FONT}`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(6,20,40,0.7)';
        ctx.strokeText('GET READY', cx, cy - puckR * 3.1);
        ctx.fillStyle = 'rgba(235,248,255,0.92)';
        ctx.fillText('GET READY', cx, cy - puckR * 3.1);
        ctx.restore();
      }
    }

    function drawGoalBanner(w: number, h: number) {
      if (phase !== 'goal' || goalT > 0.85) return;
      const k = clamp(goalT / 0.85, 0, 1);
      const pop = easeOutCubic(clamp(goalT / 0.18, 0, 1));
      const alpha = 1 - clamp((k - 0.78) / 0.22, 0, 1);
      const fs = clamp(Math.min(w, h) * 0.13, 30, 78);
      const col = goalSide === 'player' ? '#8fe4ff' : '#ffb37a';
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.scale(0.7 + pop * 0.3, 0.7 + pop * 0.3);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${fs}px ${FONT}`;
      ctx.lineWidth = fs * 0.16;
      ctx.strokeStyle = 'rgba(4,14,30,0.85)';
      ctx.strokeText('GOAL!', 0, 0);
      ctx.fillStyle = col;
      ctx.fillText('GOAL!', 0, 0);
      ctx.font = `800 ${Math.max(11, fs * 0.28)}px ${FONT}`;
      ctx.lineWidth = 4;
      ctx.strokeText(goalSide === 'player' ? 'You score!' : 'CPU scores', 0, fs * 0.82);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(goalSide === 'player' ? 'You score!' : 'CPU scores', 0, fs * 0.82);
      ctx.restore();
    }

    function drawOverlay(w: number, h: number) {
      if (phase !== 'over') return;
      const k = easeOutCubic(clamp(overT / 0.35, 0, 1));
      ctx.fillStyle = `rgba(4,10,24,${0.52 * k})`;
      ctx.fillRect(0, 0, w, h);

      const pw = Math.min(w * 0.8, 380);
      const ph = Math.min(h * 0.6, 260);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2 - (1 - k) * 16;
      const u = Math.min(pw, ph);
      const won = winner === 'player';
      ctx.save();
      ctx.globalAlpha = k;

      roundRectPath(ctx, px, py, pw, ph, Math.min(26, ph * 0.14));
      ctx.fillStyle = 'rgba(9,20,38,0.94)';
      ctx.fill();
      ctx.strokeStyle = won ? 'rgba(90,200,250,0.22)' : 'rgba(255,159,90,0.22)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.strokeStyle = won ? 'rgba(160,230,255,0.7)' : 'rgba(255,205,160,0.7)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = won ? '#8fe4ff' : '#ffb37a';
      ctx.font = `800 ${Math.max(15, u * 0.13)}px ${FONT}`;
      ctx.fillText(won ? 'YOU WIN!' : 'CPU WINS', cx, py + ph * 0.19);

      ctx.fillStyle = '#f4fbff';
      ctx.font = `800 ${Math.max(26, u * 0.26)}px ${FONT}`;
      ctx.fillText(`${playerScore} — ${cpuScore}`, cx, py + ph * 0.45);

      ctx.fillStyle = 'rgba(200,228,250,0.78)';
      ctx.font = `600 ${Math.max(11, u * 0.078)}px ${FONT}`;
      ctx.fillText(won ? 'You beat the CPU — nice shots!' : `CPU reached ${WIN} goals first`, cx, py + ph * 0.62);

      const blink = 0.6 + 0.4 * Math.sin(time * 4.4);
      ctx.fillStyle = `rgba(240,250,255,${blink})`;
      ctx.font = `700 ${Math.max(12, u * 0.085)}px ${FONT}`;
      ctx.fillText('Tap to restart', cx, py + ph * 0.79);

      ctx.fillStyle = 'rgba(200,228,250,0.55)';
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
        startMatch();
      }

      /* ------------------------------ update ------------------------------ */
      if (sfxT > 0) sfxT = Math.max(0, sfxT - dt);

      // player paddle follows the pointer, clamped to the left half
      const tx = pointerActive ? clamp(raw.x, rk.x + pr, cx - pr * 0.55) : playerHome.x;
      const ty = pointerActive ? clamp(raw.y, rk.y + pr, rk.y + rk.h - pr) : playerHome.y;
      if (phase !== 'over') {
        const f = 1 - Math.exp(-dt * 21);
        const nx = player.x + (tx - player.x) * f;
        const ny = player.y + (ty - player.y) * f;
        player.vx = clamp((nx - player.x) / Math.max(dt, 0.001), -maxPadV, maxPadV);
        player.vy = clamp((ny - player.y) / Math.max(dt, 0.001), -maxPadV, maxPadV);
        player.x = clamp(nx, rk.x + pr, cx - pr * 0.55);
        player.y = clamp(ny, rk.y + pr, rk.y + rk.h - pr);
      } else {
        player.vx = 0;
        player.vy = 0;
      }
      const pSpeedFrac = clamp(Math.hypot(player.vx, player.vy) / (rk.w * 1.3), 0, 1);

      // AI paddle
      const prog = clamp((playerScore + cpuScore) / (WIN * 1.6), 0, 1);
      const aiMax = aiSpeed * lerp(0.9, 1.16, prog);
      let aiTx = aiHome.x;
      let aiTy = cy;
      if (phase === 'live') {
        if (puck.vx > 1 && puck.x < aiHome.x) {
          const tHit = (aiHome.x - puck.x) / Math.max(puck.vx, 1);
          let py = puck.y + puck.vy * Math.min(tHit, 0.85);
          const lo = rk.y + puckR;
          const hi = rk.y + rk.h - puckR;
          const span = Math.max(1, hi - lo);
          let yy = ((py - lo) % (2 * span) + 2 * span) % (2 * span);
          if (yy > span) yy = 2 * span - yy;
          py = lo + yy;
          const err = Math.sin(time * 1.35 + 0.7) * pr * lerp(1.15, 0.42, prog);
          aiTy = lerp(puck.y, py, 0.6) + err;
          const adv = clamp((cx + rk.w * 0.1 - puck.x) / (rk.w * 0.5), 0, 1);
          aiTx = aiHome.x - adv * pr * 1.5;
        } else {
          aiTy = lerp(cy, puck.y, 0.6);
          aiTx = aiHome.x + (puck.vx > 0 ? -pr * 0.2 : 0);
        }
      } else if (phase === 'serve' || phase === 'goal') {
        aiTy = cy + Math.sin(time * 2.2) * rk.h * 0.03;
      }
      aiTx = clamp(aiTx, cx + pr * 0.55, rk.x + rk.w - pr);
      aiTy = clamp(aiTy, rk.y + pr, rk.y + rk.h - pr);
      {
        const dx = aiTx - ai.x;
        const dy = aiTy - ai.y;
        const d = Math.hypot(dx, dy);
        if (d > 1.5 && phase !== 'over') {
          const stepLen = Math.min(d, aiMax * dt);
          const vx = (dx / d) * stepLen;
          const vy = (dy / d) * stepLen;
          ai.x = clamp(ai.x + vx, cx + pr * 0.55, rk.x + rk.w - pr);
          ai.y = clamp(ai.y + vy, rk.y + pr, rk.y + rk.h - pr);
          ai.vx = vx / Math.max(dt, 0.001);
          ai.vy = vy / Math.max(dt, 0.001);
        } else {
          ai.vx = 0;
          ai.vy = 0;
        }
      }

      // phase logic
      if (phase === 'serve') {
        serveT -= dt;
        if (serveT <= 0) launchPuck();
      } else if (phase === 'live') {
        // puck integration
        puck.x += puck.vx * dt;
        puck.y += puck.vy * dt;
        const fr = Math.exp(-0.3 * dt);
        puck.vx *= fr;
        puck.vy *= fr;

        trail.push({ x: puck.x, y: puck.y });
        if (trail.length > 11) trail.shift();

        // top / bottom rails
        if (puck.y - puckR < rk.y) {
          puck.y = rk.y + puckR;
          puck.vy = Math.abs(puck.vy) * 0.93;
          ringWall(puck.x, rk.y);
        } else if (puck.y + puckR > rk.y + rk.h) {
          puck.y = rk.y + rk.h - puckR;
          puck.vy = -Math.abs(puck.vy) * 0.93;
          ringWall(puck.x, rk.y + rk.h);
        }

        const inMouth = Math.abs(puck.y - cy) < goalHalf - puckR * 0.25;
        // left end
        if (puck.x - puckR < rk.x) {
          if (!inMouth) {
            puck.x = rk.x + puckR;
            puck.vx = Math.abs(puck.vx) * 0.93;
            ringWall(rk.x, puck.y);
          } else if (puck.x < rk.x + goalDepth) {
            puck.x = clamp(puck.x, rk.x + puckR * 0.2, rk.x + rk.w);
            scoreGoal('cpu');
          }
        }
        // right end
        if (phase === 'live' && puck.x + puckR > rk.x + rk.w) {
          if (!inMouth) {
            puck.x = rk.x + rk.w - puckR;
            puck.vx = -Math.abs(puck.vx) * 0.93;
            ringWall(rk.x + rk.w, puck.y);
          } else if (puck.x > rk.x + rk.w - goalDepth) {
            puck.x = clamp(puck.x, rk.x, rk.x + rk.w - puckR * 0.2);
            scoreGoal('player');
          }
        }

        if (phase === 'live') {
          collidePaddle(player, true);
          collidePaddle(ai, false);
          // keep the puck inside the table when it is not in a goal mouth
          const inMouth2 = Math.abs(puck.y - cy) < goalHalf - puckR * 0.25;
          if (!inMouth2) {
            if (puck.x < rk.x + puckR) puck.x = rk.x + puckR;
            if (puck.x > rk.x + rk.w - puckR) puck.x = rk.x + rk.w - puckR;
          }
          puck.y = clamp(puck.y, rk.y + puckR, rk.y + rk.h - puckR);
          // anti-stall
          if (Math.hypot(puck.vx, puck.vy) < rk.w * 0.06) {
            stallT += dt;
            if (stallT > 2.2) {
              beginServe(0.5);
              stallT = 0;
            }
          } else {
            stallT = 0;
          }
        }
      } else if (phase === 'goal') {
        goalT += dt;
        // let the puck settle into the net
        puck.x += puck.vx * dt;
        puck.y += puck.vy * dt;
        const fr = Math.exp(-9 * dt);
        puck.vx *= fr;
        puck.vy *= fr;
        puck.x = clamp(puck.x, rk.x + puckR * 0.35, rk.x + rk.w - puckR * 0.35);
        puck.y = clamp(puck.y, rk.y + puckR, rk.y + rk.h - puckR);
        if (goalT >= SERVE_DELAY) {
          if (winner) {
            phase = 'over';
            overT = 0;
            if (winner === 'player') {
              audio.play('success', { gain: 0.22 });
              audio.play('bell', { pitch: 1.1, gain: 0.18 });
            } else {
              audio.play('error', { pitch: 0.7, gain: 0.16 });
              audio.play('thud', { pitch: 0.7, gain: 0.22 });
            }
          } else {
            beginServe(0.55);
          }
        }
      } else {
        overT += dt;
        if (overT > 0.4 && keys.consume('Space', 'Enter', 'KeyR')) startMatch();
      }

      // fx
      for (let i = rings.length - 1; i >= 0; i--) {
        rings[i].t += dt;
        if (rings[i].t > 0.36) rings.splice(i, 1);
      }
      if (shake > 0) shake = Math.max(0, shake - dt * 3);
      if (flash > 0) flash = Math.max(0, flash - dt * 3.2);
      parts.update(dt);

      /* ------------------------------- draw ------------------------------ */
      drawBackdrop(w, h);

      const shx = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 10 * shake : 0;
      const shy = shake > 0 && !api.reducedMotion ? (Math.random() - 0.5) * 10 * shake : 0;
      ctx.save();
      ctx.translate(shx, shy);

      drawTable();
      drawRings();
      drawPuck();
      drawPaddle(ai, false, 0);
      drawPaddle(player, true, pSpeedFrac);
      parts.draw(ctx);
      drawServeHint();
      drawScore();
      ctx.restore();

      if (flash > 0.01) {
        ctx.fillStyle = `rgba(190,235,255,${flash * 0.16})`;
        ctx.fillRect(0, 0, w, h);
      }
      drawGoalBanner(w, h);
      drawOverlay(w, h);
    });

    api.hint('Move your pointer on the left half — first to 7 goals wins');

    function ringWall(x: number, y: number) {
      if (sfxT > 0) return;
      sfxT = 0.055;
      audio.play('tick', { pitch: 1.45, gain: 0.09 });
      rings.push({ x, y, t: 0, c: 'rgba(200,240,255,0.9)', r: puckR * 1.5 });
      parts.burst(x, y, {
        count: api.reducedMotion ? 2 : 5,
        colors: ['#ffffff', '#bfeeff'],
        speed: 150,
        spread: 2.2,
        life: 0.3,
        size: 2.8,
        drag: 0.94,
        shape: 'spark',
      });
    }

    return {
      destroy() {
        parts.clear();
      },
    };
  },
};

export default game;

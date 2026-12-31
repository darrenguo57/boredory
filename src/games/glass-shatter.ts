import type { GameApi, GameModule } from './types';
import type { Palette } from '../lib/palette';
import { clamp, rand, randInt, chance, TAU, easeOutCubic, roundRectPath, seeded } from '../lib/math';
import { Particles } from '../lib/particles';

interface Pt {
  x: number;
  y: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Pulse {
  x: number;
  y: number;
  t: number;
}

interface Shard {
  pts: Pt[];
  cx: number;
  cy: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  tint: number;
  life: number;
  delay: number;
  alpha: number;
  fill: string;
}

const HITS_TO_SMASH = 3;
const RESPAWN_DELAY = 0.8;
/** Minimum spacing between crack centres, as a fraction of crack-web radius.
 *  Two webs at this spacing overlap far less than 80% of their area. */
const MIN_CRACK_SEPARATION = 0.78;

/** Sutherland–Hodgman: clip a convex polygon against the half-plane (pt - m)·n <= 0 */
function clipHalfPlane(poly: Pt[], mx: number, my: number, nx: number, ny: number): Pt[] {
  const out: Pt[] = [];
  const len = poly.length;
  for (let k = 0; k < len; k++) {
    const a = poly[k];
    const b = poly[(k + 1) % len];
    const da = (a.x - mx) * nx + (a.y - my) * ny;
    const db = (b.x - mx) * nx + (b.y - my) * ny;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const particles = new Particles(300);

    /* ------------------------------ state ------------------------------ */
    let layoutW = 0;
    let layoutH = 0;
    let minDim = 300;

    let outer: Rect = { x: 0, y: 0, w: 1, h: 1 };
    let pane: Rect = { x: 0, y: 0, w: 1, h: 1 };
    let outerR = 18;
    let frameT = 14;

    let pState: 'intact' | 'shattering' | 'respawning' = 'intact';
    let cracks: Pt[][] = [];
    let hitCores: Pt[] = [];
    let crackRadii: number[] = [];
    let rejectT = 0;
    let rejectAt: Pt | null = null;
    let hitsCount = 0;
    let pulses: Pulse[] = [];
    let shards: Shard[] = [];
    let smashCount = 0;
    let best = storage.get<number>('glass-shatter:best', 0);
    let respawnT = 0;
    let paneDrop = 0;
    let glassOffset = 0;
    let settle = 0;
    let settleV = 0;
    let sweepT = -1;
    let flash = 0;
    let shakeT = 0;
    let shakeMag = 6;
    let clock = 0;

    const rnd = seeded(1234);
    const stars = Array.from({ length: 34 }, () => ({
      x: rnd(),
      y: rnd(),
      r: 0.6 + rnd() * 1.4,
      sp: 0.6 + rnd() * 1.8,
      ph: rnd() * TAU,
    }));
    const clouds = Array.from({ length: 4 }, (_, i) => ({
      x: i * 0.27 + rnd() * 0.12,
      y: 0.14 + rnd() * 0.34,
      s: 0.7 + rnd() * 0.7,
      sp: 0.6 + rnd() * 0.8,
      a: rnd(),
    }));

    function updateScore() {
      api.setScore('Smashed', smashCount, best > 0 ? best : undefined);
    }

    function resetPane() {
      pState = 'intact';
      cracks = [];
      hitCores = [];
      crackRadii = [];
      rejectT = 0;
      rejectAt = null;
      hitsCount = 0;
      pulses = [];
      shards = [];
      respawnT = 0;
      paneDrop = 0;
      glassOffset = 0;
      settle = 0;
      settleV = 0;
      sweepT = -1;
      flash = 0;
      shakeT = 0;
    }

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      minDim = Math.min(w, h);
      const margin = clamp(minDim * 0.06, 12, 36);
      frameT = clamp(minDim * 0.038, 9, 20);
      outerR = clamp(minDim * 0.05, 10, 26);
      outer = { x: margin, y: margin, w: w - margin * 2, h: h - margin * 2 };
      pane = {
        x: outer.x + frameT,
        y: outer.y + frameT,
        w: outer.w - frameT * 2,
        h: outer.h - frameT * 2,
      };
      resetPane();
    }

    /* --------------------------- crack building ------------------------- */

    function addCrackWeb(hx: number, hy: number): number {
      const rays = randInt(7, 9);
      const baseA = rand(0, TAU);
      const maxLen = minDim * 0.52;
      const pad = 3;
      const cl = (v: number, a: number, b: number) => clamp(v, a, b);

      const edgeDist = (a: number) => {
        const c = Math.cos(a);
        const s = Math.sin(a);
        let t = 1e9;
        if (c > 1e-4) t = Math.min(t, (pane.x + pane.w - pad - hx) / c);
        if (c < -1e-4) t = Math.min(t, (pane.x + pad - hx) / c);
        if (s > 1e-4) t = Math.min(t, (pane.y + pane.h - pad - hy) / s);
        if (s < -1e-4) t = Math.min(t, (pane.y + pad - hy) / s);
        return Math.max(10, t);
      };

      const angles: number[] = [];
      const lens: number[] = [];
      for (let i = 0; i < rays; i++) {
        const a = baseA + (i / rays) * TAU + rand(-0.16, 0.16);
        angles.push(a);
        lens.push(Math.min(edgeDist(a), maxLen * rand(0.6, 1.15)));
      }

      // main jagged radial spokes
      for (let i = 0; i < rays; i++) {
        const a = angles[i];
        const L = lens[i];
        const steps = Math.max(3, Math.round(L / (minDim * 0.085)));
        const pts: Pt[] = [{ x: hx, y: hy }];
        for (let s = 1; s <= steps; s++) {
          const dist = (L * s) / steps;
          const jag = (s === steps ? 0.35 : 1) * minDim * 0.022 * rand(-1, 1) * (s / steps + 0.3);
          const nx = hx + Math.cos(a) * dist - Math.sin(a) * jag;
          const ny = hy + Math.sin(a) * dist + Math.cos(a) * jag;
          pts.push({
            x: cl(nx, pane.x + pad, pane.x + pane.w - pad),
            y: cl(ny, pane.y + pad, pane.y + pane.h - pad),
          });
        }
        cracks.push(pts);

        // short side branch
        if (steps >= 3 && chance(0.62)) {
          const k = randInt(1, steps - 1);
          const bp = pts[k];
          const ba = a + rand(0.45, 0.95) * (chance(0.5) ? 1 : -1);
          const bl = L * rand(0.16, 0.3);
          const bpts: Pt[] = [{ x: bp.x, y: bp.y }];
          let bx = bp.x;
          let by = bp.y;
          const bs = chance(0.5) ? 3 : 2;
          for (let s = 1; s <= bs; s++) {
            const j = rand(-1, 1) * minDim * 0.02;
            bx = cl(bx + Math.cos(ba) * (bl / bs) - Math.sin(ba) * j, pane.x + pad, pane.x + pane.w - pad);
            by = cl(by + Math.sin(ba) * (bl / bs) + Math.cos(ba) * j, pane.y + pad, pane.y + pane.h - pad);
            bpts.push({ x: bx, y: by });
          }
          cracks.push(bpts);
        }
      }

      // concentric web rings joining neighbouring spokes
      const fractions = [0.3, 0.56, 0.84];
      for (const frac of fractions) {
        const scale = rand(0.6, 1.0);
        for (let i = 0; i < rays; i++) {
          if (chance(0.22)) continue;
          const i1 = (i + 1) % rays;
          const a0 = angles[i];
          const a1 = angles[i1] + (i1 === 0 ? TAU : 0);
          const r0 = lens[i] * frac * scale;
          const r1 = lens[i1] * frac * scale;
          const p0 = {
            x: cl(hx + Math.cos(a0) * r0, pane.x + pad, pane.x + pane.w - pad),
            y: cl(hy + Math.sin(a0) * r0, pane.y + pad, pane.y + pane.h - pad),
          };
          const p1 = {
            x: cl(hx + Math.cos(a1) * r1, pane.x + pad, pane.x + pane.w - pad),
            y: cl(hy + Math.sin(a1) * r1, pane.y + pad, pane.y + pane.h - pad),
          };
          const am = (a0 + a1) / 2;
          const rm = ((r0 + r1) / 2) * rand(1.0, 1.07);
          const pm = {
            x: cl(hx + Math.cos(am) * rm, pane.x + pad, pane.x + pane.w - pad),
            y: cl(hy + Math.sin(am) * rm, pane.y + pad, pane.y + pane.h - pad),
          };
          cracks.push([p0, pm, p1]);
        }
      }

      return Math.max(...lens);
    }

    /* ------------------------------ shatter ----------------------------- */

    function buildShards(hx: number, hy: number) {
      shards = [];
      const area = pane.w * pane.h;
      const count = clamp(Math.round(area / (minDim * minDim * 0.016)), 26, 54);
      const rndS = seeded(randInt(1, 99999));
      const seeds: Pt[] = [];
      for (let i = 0; i < count; i++) {
        seeds.push({ x: pane.x + rndS() * pane.w, y: pane.y + rndS() * pane.h });
      }
      // finer shards clustered around the breaking point
      for (let i = 0; i < 8; i++) {
        const a = rndS() * TAU;
        const rr = Math.sqrt(rndS()) * minDim * 0.22;
        seeds.push({
          x: clamp(hx + Math.cos(a) * rr, pane.x + 4, pane.x + pane.w - 4),
          y: clamp(hy + Math.sin(a) * rr, pane.y + 4, pane.y + pane.h - 4),
        });
      }

      const paneCx = pane.x + pane.w / 2;
      const paneCy = pane.y + pane.h / 2;
      const maxSpan = Math.max(pane.w, pane.h);

      for (let i = 0; i < seeds.length; i++) {
        let poly: Pt[] = [
          { x: pane.x, y: pane.y },
          { x: pane.x + pane.w, y: pane.y },
          { x: pane.x + pane.w, y: pane.y + pane.h },
          { x: pane.x, y: pane.y + pane.h },
        ];
        const p = seeds[i];
        for (let j = 0; j < seeds.length && poly.length >= 3; j++) {
          if (j === i) continue;
          const q = seeds[j];
          const nx = q.x - p.x;
          const ny = q.y - p.y;
          if (nx === 0 && ny === 0) continue;
          poly = clipHalfPlane(poly, (p.x + q.x) / 2, (p.y + q.y) / 2, nx, ny);
        }
        if (poly.length < 3) continue;
        let cx = 0;
        let cy = 0;
        let sumCross = 0;
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k];
          const b = poly[(k + 1) % poly.length];
          const cr = a.x * b.y - b.x * a.y;
          cx += (a.x + b.x) * cr;
          cy += (a.y + b.y) * cr;
          sumCross += cr;
        }
        if (Math.abs(sumCross) < 6) continue;
        cx /= 3 * sumCross;
        cy /= 3 * sumCross;
        const local = poly.map((pt) => ({ x: pt.x - cx, y: pt.y - cy }));

        const dh = Math.hypot(cx - hx, cy - hy);
        const dirX = dh > 1 ? (cx - hx) / dh : rand(-1, 1);
        const dirY = dh > 1 ? (cy - hy) / dh : -1;
        const falloff = clamp(1 - dh / (maxSpan * 0.9), 0.2, 1);
        const sp = minDim * rand(0.55, 1.35) * (0.45 + falloff * 0.85);
        const tint = rand(0, 1);
        shards.push({
          pts: local,
          cx,
          cy,
          vx: dirX * sp + rand(-0.3, 0.3) * minDim + (cx - paneCx) * 0.35,
          vy: dirY * sp + rand(-0.45, 0.1) * minDim - minDim * rand(0.15, 0.6),
          rot: 0,
          vr: rand(-4.5, 4.5) * (0.4 + falloff),
          size: Math.sqrt(Math.abs(sumCross) * 0.5),
          tint,
          life: 0,
          delay: rand(0, 0.04),
          alpha: 1,
          fill: `rgba(${Math.round(212 + tint * 30)}, ${Math.round(240 + tint * 10)}, 255, ${(0.32 + tint * 0.2).toFixed(2)})`,
        });
      }
    }

    function shatter(hx: number, hy: number) {
      pState = 'shattering';
      cracks = [];
      hitCores = [];
      pulses = [];
      respawnT = 0;
      paneDrop = 0;
      smashCount++;
      if (smashCount > best) {
        best = smashCount;
        storage.set('glass-shatter:best', best);
      }
      updateScore();
      api.feel.hitStop(0.12);
      api.feel.haptic(26);
      audio.play('shatter', { pitch: 1 + rand(-0.06, 0.06), gain: 0.34 });
      audio.noise({ freq: 900, q: 0.6, dur: 0.36, gain: 0.16, type: 'lowpass', delay: 0.02 });
      audio.play('thud', { pitch: 1.1, gain: 0.2 });
      shakeT = 0.45;
      shakeMag = clamp(minDim * 0.028, 6, 18);
      flash = 0.55;
      buildShards(hx, hy);
      particles.burst(hx, hy, {
        count: api.reducedMotion ? 14 : 34,
        colors: ['#eaf8ff', '#bfe9ff', '#ffffff', '#9fd8f5'],
        speed: minDim * 5,
        life: 0.75,
        size: minDim * 0.02,
        gravity: minDim * 3.2,
        drag: 0.955,
        shape: 'spark',
      });
      particles.burst(pane.x + pane.w / 2, pane.y + pane.h / 2, {
        count: api.reducedMotion ? 8 : 20,
        colors: ['#eaf8ff', '#ffffff'],
        speed: minDim * 2,
        life: 0.6,
        size: minDim * 0.012,
        gravity: minDim * 2,
        drag: 0.96,
        shape: 'circle',
      });
    }

    function hitGlass(x: number, y: number) {
      if (pState !== 'intact') return;
      const hx = clamp(x, pane.x + 6, pane.x + pane.w - 6);
      const hy = clamp(y, pane.y + 6, pane.y + pane.h - 6);

      // Overlap guard: refuse a hit that would pile onto an existing crack web
      // (spacing ≈ 0.78 × web radius keeps the overlap well below 80%).
      for (let i = 0; i < hitCores.length; i++) {
        const c = hitCores[i];
        const d = Math.hypot(c.x - hx, c.y - hy);
        if (d < crackRadii[i] * MIN_CRACK_SEPARATION) {
          rejectT = 0.6;
          rejectAt = { x: hx, y: hy };
          audio.play('error', { pitch: 1, gain: 0.1 });
          api.hint('Too close to an existing crack — hit a fresh spot');
          return;
        }
      }

      hitsCount++;
      const webR = addCrackWeb(hx, hy);
      hitCores.push({ x: hx, y: hy });
      crackRadii.push(webR);
      pulses.push({ x: hx, y: hy, t: 0 });
      audio.play('crack', { pitch: 0.86 + hitsCount * 0.08 + rand(-0.04, 0.04) });
      audio.tone(150 + hitsCount * 32, 0.09, { type: 'triangle', gain: 0.13 });
      shakeT = 0.16;
      shakeMag = clamp(minDim * 0.009, 2, 5);
      particles.burst(hx, hy, {
        count: api.reducedMotion ? 6 : 14,
        colors: ['#eaf8ff', '#bfe9ff', '#ffffff'],
        speed: minDim * 1.4,
        life: 0.5,
        size: minDim * 0.018,
        gravity: minDim * 3,
        drag: 0.96,
        shape: 'spark',
      });
      if (hitsCount >= HITS_TO_SMASH) {
        shatter(hx, hy);
      } else {
        const left = HITS_TO_SMASH - hitsCount;
        api.hint(`Crack ${hitsCount}/${HITS_TO_SMASH} — ${left} more hit${left > 1 ? 's' : ''} to break it`);
      }
    }

    pointer.onDown = (p) => {
      if (!layoutW) return;
      if (pState !== 'intact') return;
      const inside = p.x >= pane.x - 3 && p.x <= pane.x + pane.w + 3 && p.y >= pane.y - 3 && p.y <= pane.y + pane.h + 3;
      if (!inside) {
        audio.play('tick', { pitch: 0.8, gain: 0.06 });
        return;
      }
      hitGlass(p.x, p.y);
    };

    /* ------------------------------ update ------------------------------ */

    function update(dt: number) {
      clock += dt;
      if (rejectT > 0) rejectT = Math.max(0, rejectT - dt);
      if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
      if (flash > 0) flash = Math.max(0, flash - dt * 2.6);
      if (sweepT >= 0) {
        sweepT += dt;
        if (sweepT > 0.6) sweepT = -1;
      }
      for (let i = pulses.length - 1; i >= 0; i--) {
        pulses[i].t += dt;
        if (pulses[i].t > 0.4) pulses.splice(i, 1);
      }
      settleV += (-settle * 260 - settleV * 18) * dt;
      settle += settleV * dt;

      if (shards.length) {
        const g = minDim * 3.2;
        for (let i = shards.length - 1; i >= 0; i--) {
          const s = shards[i];
          s.life += dt;
          if (s.life < s.delay) continue;
          s.vy += g * dt;
          s.cx += s.vx * dt;
          s.cy += s.vy * dt;
          s.rot += s.vr * dt;
          s.alpha = clamp(1 - (s.life - 1.3) / 0.6, 0, 1);
          if (s.alpha <= 0 || s.cy - s.size > layoutH + 140 || s.cx + s.size < -140 || s.cx - s.size > layoutW + 140) {
            shards.splice(i, 1);
          }
        }
      }

      if (pState === 'shattering') {
        respawnT += dt;
        if (respawnT >= RESPAWN_DELAY) {
          pState = 'respawning';
          paneDrop = 0;
          respawnT = 0;
          audio.play('whoosh', { pitch: 1.25, gain: 0.12 });
        }
      } else if (pState === 'respawning') {
        paneDrop = Math.min(1, paneDrop + dt / 0.34);
        if (paneDrop >= 1) {
          pState = 'intact';
          hitsCount = 0;
          cracks = [];
          hitCores = [];
          crackRadii = [];
          rejectT = 0;
          rejectAt = null;
          glassOffset = 0;
          settle = 1;
          settleV = 0;
          sweepT = 0;
          audio.play('drop', { pitch: 0.9, gain: 0.26 });
          particles.burst(pane.x + pane.w * 0.5, pane.y + pane.h - 2, {
            count: api.reducedMotion ? 6 : 16,
            colors: ['#eaf8ff', '#ffffff', '#c9ecff'],
            speed: minDim * 1.1,
            spread: Math.PI * 0.9,
            angle: -Math.PI / 2,
            life: 0.5,
            size: minDim * 0.014,
            gravity: minDim * 2.4,
            drag: 0.96,
            shape: 'circle',
          });
        }
      }
      particles.update(dt);
    }

    /* ------------------------------ drawing ----------------------------- */

    function drawSky(pal: Palette) {
      const w = layoutW;
      const h = layoutH;
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (pal.dark) {
        sky.addColorStop(0, '#07182c');
        sky.addColorStop(0.48, '#123150');
        sky.addColorStop(0.8, '#2b5678');
        sky.addColorStop(1, '#44697f');
      } else {
        sky.addColorStop(0, '#3b9ae2');
        sky.addColorStop(0.45, '#8bcff6');
        sky.addColorStop(0.8, '#d9f2ff');
        sky.addColorStop(1, '#ffe7c6');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(-40, -40, w + 80, h + 80);

      if (pal.dark) {
        for (const st of stars) {
          const a = 0.22 + 0.6 * Math.abs(Math.sin(clock * st.sp + st.ph));
          ctx.fillStyle = `rgba(225,240,255,${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(st.x * w, st.y * h * 0.62, st.r, 0, TAU);
          ctx.fill();
        }
      }

      // sun / moon
      const sx = w * 0.77;
      const sy = h * 0.21;
      const glowR = minDim * 0.62;
      const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, glowR);
      if (pal.dark) {
        sg.addColorStop(0, 'rgba(205,232,255,0.55)');
        sg.addColorStop(0.25, 'rgba(160,205,245,0.22)');
        sg.addColorStop(1, 'rgba(120,170,220,0)');
      } else {
        sg.addColorStop(0, 'rgba(255,252,225,0.95)');
        sg.addColorStop(0.22, 'rgba(255,240,180,0.55)');
        sg.addColorStop(1, 'rgba(255,230,160,0)');
      }
      ctx.fillStyle = sg;
      ctx.fillRect(sx - glowR, sy - glowR, glowR * 2, glowR * 2);
      const disc = minDim * 0.068;
      ctx.fillStyle = pal.dark ? '#eef6ff' : '#fffdf2';
      ctx.beginPath();
      ctx.arc(sx, sy, disc, 0, TAU);
      ctx.fill();
      if (pal.dark) {
        ctx.fillStyle = 'rgba(160,190,220,0.4)';
        ctx.beginPath();
        ctx.arc(sx - disc * 0.3, sy - disc * 0.2, disc * 0.22, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx + disc * 0.25, sy + disc * 0.3, disc * 0.16, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx + disc * 0.1, sy - disc * 0.45, disc * 0.11, 0, TAU);
        ctx.fill();
      }

      // drifting clouds
      for (const c of clouds) {
        const cx = (((c.x + clock * 0.006 * c.sp) % 1.3) - 0.15) * w;
        const cy = c.y * h * 0.62;
        const cs = minDim * 0.05 * c.s;
        ctx.fillStyle = pal.dark
          ? `rgba(190,220,245,${(0.1 + c.a * 0.06).toFixed(3)})`
          : `rgba(255,255,255,${(0.62 + c.a * 0.25).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cs * 1.9, cs * 0.55, 0, 0, TAU);
        ctx.ellipse(cx - cs * 0.9, cy - cs * 0.25, cs * 0.9, cs * 0.55, 0, 0, TAU);
        ctx.ellipse(cx + cs * 0.15, cy - cs * 0.5, cs * 1.05, cs * 0.72, 0, 0, TAU);
        ctx.ellipse(cx + cs * 1.0, cy - cs * 0.15, cs * 0.8, cs * 0.46, 0, 0, TAU);
        ctx.fill();
      }

      // rolling hills on the horizon
      const hill = (baseY: number, amp: number, ph: number, col: string) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(-40, h + 40);
        for (let i = 0; i <= 28; i++) {
          const x = -40 + ((w + 80) * i) / 28;
          const y =
            h * baseY +
            Math.sin(x * (5.5 / w) + ph) * h * amp +
            Math.sin(x * (13 / w) + ph * 2.1) * h * amp * 0.35;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w + 40, h + 40);
        ctx.closePath();
        ctx.fill();
      };
      hill(0.84, 0.035, 0.8, pal.dark ? '#0d2238' : '#8fbdd9');
      hill(0.91, 0.03, 2.4, pal.dark ? '#071627' : '#5e96b9');
    }

    function drawFrame(pal: Palette) {
      const { x, y, w, h } = outer;
      // drop shadow cast on the sky
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      roundRectPath(ctx, x + 2, y + 7, w, h, outerR);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      roundRectPath(ctx, x + 1, y + 3, w, h, outerR);
      ctx.fill();

      ctx.save();
      roundRectPath(ctx, x, y, w, h, outerR);
      ctx.clip();
      const fg = ctx.createLinearGradient(0, y, 0, y + h);
      if (pal.dark) {
        fg.addColorStop(0, '#40505f');
        fg.addColorStop(0.5, '#2a3543');
        fg.addColorStop(1, '#1a222c');
      } else {
        fg.addColorStop(0, '#fcfdfe');
        fg.addColorStop(0.5, '#e4e9f0');
        fg.addColorStop(1, '#cbd3df');
      }
      ctx.fillStyle = fg;
      ctx.fillRect(x, y, w, h);
      // soft shading on the inner lip around the pane
      roundRectPath(ctx, pane.x, pane.y, pane.w, pane.h, 5);
      ctx.strokeStyle = pal.dark ? 'rgba(0,0,0,0.55)' : 'rgba(60,80,100,0.34)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      // crisp outer highlight
      roundRectPath(ctx, x + 1.5, y + 1.5, w - 3, h - 3, outerR - 1.5);
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    function drawGlass(offsetY: number, pal: Palette) {
      // clip to the outer frame so the pane appears to drop in from behind it
      ctx.save();
      roundRectPath(ctx, outer.x, outer.y, outer.w, outer.h, outerR);
      ctx.clip();
      const py = pane.y + offsetY;
      roundRectPath(ctx, pane.x, py, pane.w, pane.h, 5);
      ctx.clip();

      // glass tint
      const gg = ctx.createLinearGradient(pane.x, py, pane.x + pane.w * 0.5, py + pane.h);
      gg.addColorStop(0, 'rgba(236,250,255,0.34)');
      gg.addColorStop(0.45, 'rgba(188,232,255,0.14)');
      gg.addColorStop(1, 'rgba(255,255,255,0.07)');
      ctx.fillStyle = gg;
      ctx.fillRect(pane.x, py, pane.w, pane.h);

      // slanted reflection bands
      const sweep = sweepT >= 0 ? sweepT / 0.6 : 0;
      const drift = Math.sin(clock * 0.35) * 0.018 + (sweepT >= 0 ? sweep * 1.1 - 0.25 : 0);
      const band = (off: number, wd: number, alpha: number) => {
        ctx.beginPath();
        ctx.moveTo(pane.x + (off + drift) * pane.w, py);
        ctx.lineTo(pane.x + (off + wd + drift) * pane.w, py);
        ctx.lineTo(pane.x + (off + wd - 0.16 + drift) * pane.w, py + pane.h);
        ctx.lineTo(pane.x + (off - 0.16 + drift) * pane.w, py + pane.h);
        ctx.closePath();
        const bg = ctx.createLinearGradient(pane.x, py, pane.x + pane.w * 0.45, py + pane.h);
        bg.addColorStop(0, `rgba(255,255,255,${alpha})`);
        bg.addColorStop(1, 'rgba(255,255,255,0.03)');
        ctx.fillStyle = bg;
        ctx.fill();
      };
      band(0.12, 0.14, 0.22);
      band(0.3, 0.05, 0.16);
      band(0.72, 0.09, 0.1);

      // rim highlight + inner edge
      roundRectPath(ctx, pane.x + 1.5, py + 1.5, pane.w - 3, pane.h - 3, 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      roundRectPath(ctx, pane.x + 0.5, py + 0.5, pane.w - 1, pane.h - 1, 5);
      ctx.strokeStyle = 'rgba(20,60,90,0.3)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // cracks
      if (pState === 'intact' && cracks.length) {
        ctx.save();
        ctx.translate(0, offsetY);
        const crisp = Math.max(1.5, minDim * 0.0042);
        const drawCracks = () => {
          ctx.beginPath();
          for (const poly of cracks) {
            ctx.moveTo(poly[0].x, poly[0].y);
            for (let k = 1; k < poly.length; k++) ctx.lineTo(poly[k].x, poly[k].y);
          }
          ctx.stroke();
        };
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // refracted dark edge
        ctx.save();
        ctx.translate(1.4, 1.8);
        ctx.strokeStyle = pal.dark ? 'rgba(6,26,46,0.5)' : 'rgba(12,52,86,0.42)';
        ctx.lineWidth = crisp + 1.1;
        drawCracks();
        ctx.restore();
        // icy glow
        ctx.strokeStyle = 'rgba(214,244,255,0.34)';
        ctx.lineWidth = crisp * 3.4;
        drawCracks();
        // crisp white fracture
        ctx.strokeStyle = 'rgba(255,255,255,0.96)';
        ctx.lineWidth = crisp;
        drawCracks();

        // impact pulses / chips
        for (const pu of pulses) {
          const k = clamp(pu.t / 0.4, 0, 1);
          const e = easeOutCubic(k);
          const rad = minDim * (0.03 + 0.2 * e);
          ctx.globalAlpha = 1 - k;
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = Math.max(1.5, minDim * 0.006 * (1 - k));
          ctx.beginPath();
          ctx.arc(pu.x, pu.y, rad, 0, TAU);
          ctx.stroke();
          const ig = ctx.createRadialGradient(pu.x, pu.y, 0, pu.x, pu.y, minDim * 0.075);
          ig.addColorStop(0, 'rgba(255,255,255,0.95)');
          ig.addColorStop(0.4, 'rgba(225,246,255,0.55)');
          ig.addColorStop(1, 'rgba(225,246,255,0)');
          ctx.fillStyle = ig;
          ctx.beginPath();
          ctx.arc(pu.x, pu.y, minDim * 0.075, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        // permanent chipped impact cores
        for (const hc of hitCores) {
          const cr = Math.max(2.5, minDim * 0.009);
          const cg = ctx.createRadialGradient(hc.x, hc.y, 0, hc.x, hc.y, cr * 2.2);
          cg.addColorStop(0, 'rgba(255,255,255,0.98)');
          cg.addColorStop(0.45, 'rgba(226,247,255,0.7)');
          cg.addColorStop(1, 'rgba(226,247,255,0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(hc.x, hc.y, cr * 2.2, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(30,80,120,0.5)';
          ctx.beginPath();
          ctx.arc(hc.x, hc.y, cr * 0.45, 0, TAU);
          ctx.fill();
        }
        // rejected-hit marker (too close to an existing crack)
        if (rejectT > 0 && rejectAt) {
          const k = rejectT / 0.6;
          const rr = minDim * 0.075;
          ctx.globalAlpha = k;
          ctx.strokeStyle = '#ff5f56';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(rejectAt.x, rejectAt.y, rr, 0, TAU);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(rejectAt.x - rr * 0.42, rejectAt.y - rr * 0.42);
          ctx.lineTo(rejectAt.x + rr * 0.42, rejectAt.y + rr * 0.42);
          ctx.moveTo(rejectAt.x + rr * 0.42, rejectAt.y - rr * 0.42);
          ctx.lineTo(rejectAt.x - rr * 0.42, rejectAt.y + rr * 0.42);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }
      ctx.restore();
    }

    function drawShards() {
      for (const s of shards) {
        if (s.alpha <= 0) continue;
        ctx.save();
        ctx.globalAlpha = s.alpha;
        ctx.translate(s.cx, s.cy);
        ctx.rotate(s.rot);
        ctx.beginPath();
        ctx.moveTo(s.pts[0].x, s.pts[0].y);
        for (let k = 1; k < s.pts.length; k++) ctx.lineTo(s.pts[k].x, s.pts[k].y);
        ctx.closePath();
        ctx.fillStyle = s.fill;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.92)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // leading edge glint
        if (s.pts.length > 2) {
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(s.pts[0].x, s.pts[0].y);
          ctx.lineTo(s.pts[1].x, s.pts[1].y);
          ctx.lineTo(s.pts[2].x, s.pts[2].y);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function draw() {
      const pal = P();
      const w = layoutW;
      const h = layoutH;

      ctx.save();
      // screen shake (overscan background first so edges never show)
      if (shakeT > 0) {
        const k = shakeT / 0.45;
        const mag = api.reducedMotion ? shakeMag * 0.25 : shakeMag;
        ctx.translate(rand(-1, 1) * mag * k, rand(-1, 1) * mag * k);
        ctx.fillStyle = pal.dark ? '#07182c' : '#3b9ae2';
        ctx.fillRect(-48, -48, w + 96, h + 96);
      }

      drawSky(pal);
      drawFrame(pal);

      if (pState === 'intact') {
        glassOffset = settle * minDim * 0.015;
        drawGlass(glassOffset, pal);
      } else if (pState === 'respawning') {
        const e = easeOutCubic(clamp(paneDrop, 0, 1));
        const off = -(1 - e) * (pane.h + frameT + 8);
        drawGlass(off, pal);
      }

      drawShards();

      ctx.save();
      particles.draw(ctx);
      ctx.restore();

      if (flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${(flash * 0.55).toFixed(3)})`;
        ctx.fillRect(-48, -48, w + 96, h + 96);
      }
      ctx.restore();
    }

    api.onFrame((dt) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      update(dt);
      draw();
    });

    updateScore();
    api.setProgress(null);
    api.hint('Click the glass — 3 well-spaced hits break it');

    return {
      destroy() {
        pointer.onDown = undefined;
        particles.clear();
      },
    };
  },
};

export default game;

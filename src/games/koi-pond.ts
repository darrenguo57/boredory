import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, angleDiff, easeOutCubic, easeOutBack, TAU, hexToRgba, seeded } from '../lib/math';
import { Particles } from '../lib/particles';

const MAX_KOI = 12;
const PELLETS_PER_KOI = 5;

const KOI_SKINS = [
  { base: '#fff3e4', patchA: '#ff5a36', patchB: '#ff8a3d', fin: '#ffe2cf' },
  { base: '#ffb347', patchA: '#ff7a2f', patchB: '#ffe0a3', fin: '#ffd9a0' },
  { base: '#fff7ec', patchA: '#ff4d2e', patchB: '#2c2624', fin: '#ffe8dc' },
  { base: '#33302e', patchA: '#ff5a36', patchB: '#fff3e4', fin: '#d8c8bc' },
  { base: '#ff9e4a', patchA: '#ffd27a', patchB: '#ff5f2e', fin: '#ffe0b8' },
  { base: '#fff3e4', patchA: '#ff6a3d', patchB: '#ffb25c', fin: '#ffe2cf' },
];

const PAD_DEFS = [
  { fx: 0.12, fy: 0.2, fr: 0.095, flower: true },
  { fx: 0.87, fy: 0.16, fr: 0.075, flower: false },
  { fx: 0.9, fy: 0.8, fr: 0.105, flower: true },
  { fx: 0.09, fy: 0.82, fr: 0.08, flower: false },
  { fx: 0.7, fy: 0.91, fr: 0.06, flower: false },
  { fx: 0.3, fy: 0.09, fr: 0.055, flower: false },
];

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const particles = new Particles(160);

    interface Patch {
      x: number;
      y: number;
      rx: number;
      ry: number;
      rot: number;
      color: string;
    }
    interface Koi {
      x: number;
      y: number;
      heading: number;
      speed: number;
      baseSpeed: number;
      len: number;
      sizeMul: number;
      tx: number;
      ty: number;
      retarget: number;
      phase: number;
      birth: number;
      base: string;
      fin: string;
      patches: Patch[];
      eatFlash: number;
    }
    interface Pellet {
      x: number;
      y: number;
      vx: number;
      sink: number;
      r: number;
      age: number;
      life: number;
      phase: number;
    }
    interface Ripple {
      x: number;
      y: number;
      age: number;
      dur: number;
      maxR: number;
    }
    interface Heart {
      x: number;
      y: number;
      age: number;
      dur: number;
    }
    interface Pad {
      fx: number;
      fy: number;
      fr: number;
      rot: number;
      vr: number;
      phase: number;
      notch: number;
      flower: boolean;
      seed: number;
    }
    interface Petal {
      x: number;
      y: number;
      vx: number;
      vy: number;
      rot: number;
      vr: number;
      size: number;
      phase: number;
      color: string;
    }

    let layoutW = 0;
    let layoutH = 0;
    let base = 0;
    let speedBase = 40;
    let koiLen = 60;

    let kois: Koi[] = [];
    let pellets: Pellet[] = [];
    let ripples: Ripple[] = [];
    let hearts: Heart[] = [];
    let pads: Pad[] = [];
    let petals: Petal[] = [];
    let koiSeq = 0;
    let eaten = 0;
    let totalEaten = 0;
    let bestKoi = storage.get<number>('koi-pond:best', 0);
    let inited = false;

    function makeKoi(x: number, y: number, heading: number, tx: number, ty: number): Koi {
      const skin = KOI_SKINS[koiSeq % KOI_SKINS.length];
      koiSeq++;
      const rnd = seeded(koiSeq * 977 + 31);
      const patches: Patch[] = [];
      const n = 3 + Math.floor(rnd() * 2);
      for (let i = 0; i < n; i++) {
        patches.push({
          x: (rnd() - 0.5) * 0.6 + 0.04,
          y: (rnd() - 0.5) * 0.34,
          rx: 0.1 + rnd() * 0.14,
          ry: 0.09 + rnd() * 0.1,
          rot: (rnd() - 0.5) * 1.5,
          color: i % 2 === 0 ? skin.patchA : skin.patchB,
        });
      }
      const sizeMul = rand(0.86, 1.16);
      const len = koiLen * sizeMul;
      return {
        x,
        y,
        heading,
        speed: 0,
        baseSpeed: speedBase * rand(0.86, 1.14),
        len,
        sizeMul,
        tx,
        ty,
        retarget: rand(3, 7),
        phase: rand(0, TAU),
        birth: 1,
        base: skin.base,
        fin: skin.fin,
        patches,
        eatFlash: 0,
      };
    }

    function updateScore() {
      api.setScore('Koi', kois.length, bestKoi > 0 ? bestKoi : undefined);
    }

    function pickTarget(k: Koi) {
      const m = koiLen * 0.9 + 12;
      const loX = Math.min(m, layoutW * 0.5 - 4);
      const hiX = Math.max(layoutW - m, layoutW * 0.5 + 4);
      const loY = Math.min(m, layoutH * 0.5 - 4);
      const hiY = Math.max(layoutH - m, layoutH * 0.5 + 4);
      let tx: number;
      let ty: number;
      if (Math.random() < 0.45) {
        tx = layoutW * 0.5 + rand(-0.2, 0.2) * layoutW;
        ty = layoutH * 0.5 + rand(-0.22, 0.22) * layoutH;
      } else {
        tx = rand(loX, hiX);
        ty = rand(loY, hiY);
      }
      k.tx = clamp(tx, loX, hiX);
      k.ty = clamp(ty, loY, hiY);
      k.retarget = rand(3.5, 8.5);
    }

    function initScene(w: number, h: number) {
      kois = [];
      pellets = [];
      ripples = [];
      hearts = [];
      koiSeq = 0;
      eaten = 0;
      totalEaten = 0;
      const cx = w / 2;
      const cy = h / 2;
      const s = Math.min(w, h);
      kois.push(makeKoi(w * 0.17, h * 0.28, 0.35, cx, cy));
      kois.push(makeKoi(w * 0.83, h * 0.72, -2.75, cx + s * 0.04, cy - s * 0.05));
      kois.push(makeKoi(w * 0.78, h * 0.2, 2.35, cx - s * 0.08, cy + s * 0.08));
      petals = [];
      const cols = ['#ffc2d4', '#ffd9e2', '#ffe3ec', '#ffb3c9', '#fff0f4'];
      for (let i = 0; i < 12; i++) {
        petals.push({
          x: rand(0, w),
          y: rand(0, h),
          vx: rand(-16, 16) * (s / 500) + 4,
          vy: rand(-7, 9) * (s / 500),
          rot: rand(0, TAU),
          vr: rand(-0.6, 0.6),
          size: rand(0.011, 0.019) * s,
          phase: rand(0, TAU),
          color: cols[i % cols.length],
        });
      }
      updateScore();
    }

    function layout(w: number, h: number) {
      const oldW = layoutW;
      const oldH = layoutH;
      layoutW = w;
      layoutH = h;
      base = Math.min(w, h);
      speedBase = clamp(base * 0.105, 28, 62);
      koiLen = clamp(base * 0.135, 38, 86);
      pads = PAD_DEFS.map((d, i) => ({
        fx: d.fx,
        fy: d.fy,
        fr: d.fr,
        rot: i * 1.7,
        vr: (i % 2 === 0 ? 1 : -1) * rand(0.02, 0.045),
        phase: i * 1.3,
        notch: i * 2.1 + 0.4,
        flower: d.flower,
        seed: i * 0.9,
      }));
      if (!inited || oldW <= 0 || oldH <= 0) {
        inited = true;
        initScene(w, h);
      } else if (oldW !== w || oldH !== h) {
        const sx = w / oldW;
        const sy = h / oldH;
        for (const k of kois) {
          k.x *= sx;
          k.y *= sy;
          k.tx *= sx;
          k.ty *= sy;
        }
        for (const p of pellets) {
          p.x *= sx;
          p.y *= sy;
        }
        for (const p of petals) {
          p.x *= sx;
          p.y *= sy;
        }
        koiLen = clamp(base * 0.135, 38, 86);
        speedBase = clamp(base * 0.105, 28, 62);
        for (const k of kois) {
          k.len = koiLen * k.sizeMul;
          k.baseSpeed = speedBase * (0.86 + ((k.sizeMul - 0.86) / 0.3) * 0.28);
        }
      }
      updateScore();
    }

    function dropFood(x: number, y: number) {
      const pad = clamp(base * 0.03, 8, 18);
      const cx = clamp(x, pad, layoutW - pad);
      const cy = clamp(y, pad, layoutH - pad);
      const pr = clamp(base * 0.0115, 3.2, 5.8);
      for (let i = 0; i < 3; i++) {
        const a = rand(0, TAU);
        const d = i === 0 ? 0 : rand(base * 0.012, base * 0.05);
        pellets.push({
          x: clamp(cx + Math.cos(a) * d, pad, layoutW - pad),
          y: clamp(cy + Math.sin(a) * d, pad, layoutH - pad),
          vx: rand(-5, 5),
          sink: rand(3, 6.5) * (base / 500),
          r: pr * rand(0.85, 1.15),
          age: 0,
          life: rand(24, 30),
          phase: rand(0, TAU),
        });
      }
      if (pellets.length > 90) pellets.splice(0, pellets.length - 90);
      ripples.push({ x: cx, y: cy, age: 0, dur: 0.95, maxR: base * 0.14 });
      ripples.push({ x: cx, y: cy, age: -0.12, dur: 0.8, maxR: base * 0.09 });
      particles.burst(cx, cy, {
        count: api.reducedMotion ? 3 : 7,
        colors: ['#ffffff', '#d8f7f2', '#bff0e6'],
        speed: base * 0.13,
        life: 0.45,
        size: clamp(base * 0.006, 2, 3.4),
        gravity: base * 0.08,
        drag: 0.92,
      });
      audio.play('drop', { pitch: rand(0.95, 1.25), gain: 0.2 });
    }

    function spawnKoi() {
      const m = koiLen * 0.9 + 12;
      const loX = Math.min(m, layoutW * 0.5 - 4);
      const hiX = Math.max(layoutW - m, layoutW * 0.5 + 4);
      const loY = Math.min(m, layoutH * 0.5 - 4);
      const hiY = Math.max(layoutH - m, layoutH * 0.5 + 4);
      const cands: [number, number][] = [
        [loX, rand(loY, hiY)],
        [hiX, rand(loY, hiY)],
        [rand(loX, hiX), loY],
        [rand(loX, hiX), hiY],
      ];
      let bestPos = cands[0];
      let bestD = -1;
      for (const c of cands) {
        let minD = Infinity;
        for (const k of kois) minD = Math.min(minD, Math.hypot(k.x - c[0], k.y - c[1]));
        if (minD > bestD) {
          bestD = minD;
          bestPos = c;
        }
      }
      const cx = clamp(bestPos[0], loX, hiX);
      const cy = clamp(bestPos[1], loY, hiY);
      const k = makeKoi(cx, cy, Math.atan2(layoutH / 2 - cy, layoutW / 2 - cx), layoutW / 2, layoutH / 2);
      k.birth = 0;
      k.speed = 0;
      kois.push(k);
      ripples.push({ x: k.x, y: k.y, age: 0, dur: 1.1, maxR: base * 0.17 });
      particles.burst(k.x, k.y, {
        count: api.reducedMotion ? 6 : 14,
        colors: ['#ffffff', '#ffe9a8', '#ffd166', '#bff0e6'],
        speed: base * 0.24,
        life: 0.85,
        size: clamp(base * 0.008, 2.4, 4.4),
        gravity: -base * 0.05,
        drag: 0.93,
        shape: 'spark',
      });
      audio.play('chime', { pitch: 1 + kois.length * 0.035, gain: 0.16 });
      if (kois.length > bestKoi) bestKoi = storage.best('koi-pond:best', kois.length);
      updateScore();
      if (kois.length >= MAX_KOI) api.hint(`The pond is full — ${kois.length} koi! Keep feeding to make them happy`);
      else api.hint(`A new koi joined the pond — ${kois.length} koi and counting`);
    }

    function eat(k: Koi, p: Pellet) {
      const idx = pellets.indexOf(p);
      if (idx >= 0) pellets.splice(idx, 1);
      eaten++;
      totalEaten++;
      k.eatFlash = 1;
      const mx = k.x + Math.cos(k.heading) * k.len * 0.48;
      const my = k.y + Math.sin(k.heading) * k.len * 0.48;
      ripples.push({ x: p.x, y: p.y, age: 0, dur: 0.75, maxR: base * 0.08 });
      hearts.push({ x: mx, y: my - k.len * 0.2, age: 0, dur: 0.95 });
      particles.burst(p.x, p.y, {
        count: api.reducedMotion ? 3 : 7,
        colors: ['#ffd166', '#ffb347', '#ffffff', '#ff9f0a'],
        speed: base * 0.16,
        life: 0.5,
        size: clamp(base * 0.006, 2, 3.4),
        gravity: -base * 0.05,
        drag: 0.92,
      });
      audio.play('pop', { pitch: 0.85 + ((totalEaten * 7) % 5) * 0.08 + rand(-0.03, 0.03), gain: 0.18 });
      if (eaten >= PELLETS_PER_KOI) {
        eaten = 0;
        if (kois.length < MAX_KOI) spawnKoi();
        else audio.play('chime', { pitch: 1.1, gain: 0.08 });
      }
    }

    pointer.onDown = (p) => {
      if (!inited || layoutW <= 0) return;
      dropFood(p.x, p.y);
    };

    function update(dt: number, t: number) {
      // pellets drift and slowly sink
      for (let i = pellets.length - 1; i >= 0; i--) {
        const p = pellets[i];
        p.age += dt;
        p.x += (p.vx + Math.sin(t * 1.1 + p.phase) * 2.2) * dt;
        p.y += p.sink * dt;
        const pad = clamp(base * 0.03, 8, 18);
        if (p.x < pad) {
          p.x = pad;
          p.vx = Math.abs(p.vx);
        } else if (p.x > layoutW - pad) {
          p.x = layoutW - pad;
          p.vx = -Math.abs(p.vx);
        }
        if (p.y > layoutH - pad) {
          p.y = layoutH - pad;
          p.sink = 0;
        }
        if (p.age > p.life) pellets.splice(i, 1);
      }

      // koi
      const m = koiLen * 0.6 + 8;
      for (const k of kois) {
        if (k.birth < 1) k.birth = Math.min(1, k.birth + dt / 0.75);
        if (k.eatFlash > 0) k.eatFlash = Math.max(0, k.eatFlash - dt * 2.4);

        let target: Pellet | null = null;
        let bestD = Infinity;
        for (const p of pellets) {
          const dx = p.x - k.x;
          const dy = p.y - k.y;
          const d = dx * dx + dy * dy;
          if (d < bestD) {
            bestD = d;
            target = p;
          }
        }
        bestD = Math.sqrt(bestD);

        let tx: number;
        let ty: number;
        let sp: number;
        let turnRate: number;
        if (target) {
          tx = target.x;
          ty = target.y;
          sp = k.baseSpeed * 1.7;
          turnRate = 2.8;
          if (bestD < k.len * 0.62 && k.birth > 0.45) eat(k, target);
        } else {
          k.retarget -= dt;
          if (k.retarget <= 0 || Math.hypot(k.tx - k.x, k.ty - k.y) < koiLen * 0.45) pickTarget(k);
          tx = k.tx;
          ty = k.ty;
          sp = k.baseSpeed;
          turnRate = 1.9;
        }

        const desired = Math.atan2(ty - k.y, tx - k.x);
        const diff = angleDiff(k.heading, desired);
        const maxTurn = turnRate * dt;
        k.heading += clamp(diff, -maxTurn, maxTurn);

        // soft separation from neighbours
        let sepX = 0;
        let sepY = 0;
        const minSep = koiLen * 0.95;
        for (const o of kois) {
          if (o === k) continue;
          const dx = k.x - o.x;
          const dy = k.y - o.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > 0.01 && d2 < minSep * minSep) {
            const d = Math.sqrt(d2);
            const f = (minSep - d) / minSep;
            sepX += (dx / d) * f;
            sepY += (dy / d) * f;
          }
        }

        k.speed = lerp(k.speed, sp, clamp(dt * 3.4, 0, 1));
        k.x += (Math.cos(k.heading) * k.speed + sepX * base * 0.12) * dt;
        k.y += (Math.sin(k.heading) * k.speed + sepY * base * 0.12) * dt;
        const bx = clamp(k.x, m, layoutW - m);
        const by = clamp(k.y, m, layoutH - m);
        if (bx !== k.x || by !== k.y) {
          k.x = bx;
          k.y = by;
          if (!target) pickTarget(k);
        }
        k.phase += dt * (3.2 + (k.speed / Math.max(1, k.baseSpeed)) * 4.4);
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].age += dt;
        if (ripples[i].age > ripples[i].dur) ripples.splice(i, 1);
      }
      for (let i = hearts.length - 1; i >= 0; i--) {
        hearts[i].age += dt;
        if (hearts[i].age > hearts[i].dur) hearts.splice(i, 1);
      }
      // drifting petals
      for (const p of petals) {
        p.phase += dt;
        p.x += (p.vx + Math.sin(p.phase * 0.9) * base * 0.012) * dt;
        p.y += (p.vy + Math.cos(p.phase * 0.7) * base * 0.008) * dt;
        p.rot += p.vr * dt;
        if (p.x < -24) p.x = layoutW + 24;
        else if (p.x > layoutW + 24) p.x = -24;
        if (p.y < -24) p.y = layoutH + 24;
        else if (p.y > layoutH + 24) p.y = -24;
      }
      particles.update(dt);
    }

    function fishPath(L: number, bendY: number) {
      ctx.beginPath();
      ctx.moveTo(0.5 * L, 0);
      ctx.bezierCurveTo(0.34 * L, -0.19 * L, 0.12 * L, -0.25 * L + bendY * 0.2, -0.12 * L, -0.18 * L + bendY * 0.6);
      ctx.bezierCurveTo(-0.3 * L, -0.12 * L + bendY, -0.42 * L, -0.06 * L + bendY * 1.8, -0.5 * L, -0.03 * L + bendY * 2.6);
      ctx.lineTo(-0.5 * L, 0.03 * L + bendY * 2.6);
      ctx.bezierCurveTo(-0.42 * L, 0.06 * L + bendY * 1.8, -0.3 * L, 0.12 * L + bendY, -0.12 * L, 0.18 * L + bendY * 0.6);
      ctx.bezierCurveTo(0.12 * L, 0.25 * L + bendY * 0.2, 0.34 * L, 0.19 * L, 0.5 * L, 0);
      ctx.closePath();
    }

    function heartPath(s: number) {
      ctx.beginPath();
      ctx.moveTo(0, s * 0.35);
      ctx.bezierCurveTo(-s * 1.15, -s * 0.4, -s * 0.52, -s * 1.1, 0, -s * 0.42);
      ctx.bezierCurveTo(s * 0.52, -s * 1.1, s * 1.15, -s * 0.4, 0, s * 0.35);
      ctx.closePath();
    }

    function drawPad(p: Pad, t: number) {
      const r = p.fr * base;
      const x = p.fx * layoutW + Math.sin(t * 0.5 + p.phase) * r * 0.07;
      const y = p.fy * layoutH + Math.cos(t * 0.42 + p.phase) * r * 0.05;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = 'rgba(3,26,34,0.3)';
      ctx.beginPath();
      ctx.ellipse(r * 0.1, r * 0.14, r, r, 0, 0, TAU);
      ctx.fill();
      ctx.rotate(p.rot + t * p.vr);
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
      g.addColorStop(0, '#86d68f');
      g.addColorStop(0.55, '#4fae63');
      g.addColorStop(1, '#2d7d47');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, p.notch + 0.32, p.notch + TAU - 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(214,255,208,0.42)';
      ctx.lineWidth = Math.max(1, r * 0.045);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, p.notch + 0.52, p.notch + TAU - 0.62);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(18,78,44,0.32)';
      ctx.lineWidth = Math.max(1, r * 0.035);
      for (let k = 0; k < 5; k++) {
        const a = p.notch + 0.78 + (k / 4) * (TAU - 1.56);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.1, Math.sin(a) * r * 0.1);
        ctx.lineTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(206,255,196,0.6)';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.08, 0, TAU);
      ctx.fill();
      if (p.flower) {
        const fr = r * 0.52;
        for (let k = 0; k < 6; k++) {
          ctx.save();
          ctx.rotate((k * TAU) / 6 + p.seed);
          ctx.translate(fr * 0.58, 0);
          const pg = ctx.createLinearGradient(0, -fr * 0.3, 0, fr * 0.3);
          pg.addColorStop(0, '#fff3f8');
          pg.addColorStop(1, '#ff9cc0');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.ellipse(0, 0, fr * 0.56, fr * 0.26, 0, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(0, 0, fr * 0.22, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(-fr * 0.06, -fr * 0.06, fr * 0.07, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawKoi(k: Koi) {
      const L = k.len;
      const b = Math.sin(k.phase) * 0.055 * L;
      const grow = k.birth < 1 ? easeOutBack(clamp(k.birth, 0, 1)) : 1;
      const scale = k.birth < 1 ? 0.15 + 0.85 * grow : 1;

      ctx.save();
      ctx.translate(k.x, k.y);

      // soft shadow on pond floor
      ctx.save();
      ctx.translate(L * 0.16, L * 0.2);
      ctx.rotate(k.heading);
      ctx.scale(scale, scale);
      fishPath(L, b);
      ctx.fillStyle = 'rgba(2,24,34,0.3)';
      ctx.fill();
      ctx.restore();

      ctx.rotate(k.heading);
      ctx.scale(scale, scale);

      // tail fan
      ctx.save();
      ctx.translate(-0.46 * L, b * 2.4);
      ctx.rotate(Math.sin(k.phase - 0.9) * 0.42);
      ctx.fillStyle = hexToRgba(k.fin, 0.82);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-0.14 * L, -0.2 * L, -0.32 * L, -0.13 * L);
      ctx.quadraticCurveTo(-0.22 * L, -0.02 * L, -0.34 * L, 0);
      ctx.quadraticCurveTo(-0.22 * L, 0.02 * L, -0.32 * L, 0.13 * L);
      ctx.quadraticCurveTo(-0.14 * L, 0.2 * L, 0, 0);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(k.base, 0.5);
      ctx.lineWidth = Math.max(1, L * 0.018);
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-0.03 * L, 0);
        ctx.lineTo(-0.27 * L, i * 0.085 * L);
        ctx.stroke();
      }
      ctx.restore();

      // pectoral fins
      const flap = Math.sin(k.phase * 1.1 + 0.6) * 0.28;
      ctx.fillStyle = hexToRgba(k.fin, 0.72);
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(0.14 * L, s * 0.2 * L);
        ctx.rotate(s * (0.62 + flap));
        ctx.beginPath();
        ctx.ellipse(-0.02 * L, 0, 0.15 * L, 0.06 * L, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // body
      fishPath(L, b);
      ctx.fillStyle = k.base;
      ctx.fill();

      // patches clipped to body
      ctx.save();
      fishPath(L, b);
      ctx.clip();
      for (const pa of k.patches) {
        ctx.save();
        ctx.translate(pa.x * L, pa.y * L + b * 0.4);
        ctx.rotate(pa.rot);
        ctx.globalAlpha = 0.93;
        ctx.fillStyle = pa.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, pa.rx * L, pa.ry * L, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      const gloss = ctx.createLinearGradient(0, -0.25 * L, 0, 0.25 * L);
      gloss.addColorStop(0, 'rgba(255,255,255,0.3)');
      gloss.addColorStop(0.45, 'rgba(255,255,255,0.02)');
      gloss.addColorStop(1, 'rgba(0,0,0,0.2)');
      ctx.fillStyle = gloss;
      fishPath(L, b);
      ctx.fill();
      ctx.restore();

      // outline
      fishPath(L, b);
      ctx.strokeStyle = 'rgba(30,20,15,0.28)';
      ctx.lineWidth = Math.max(1, L * 0.02);
      ctx.stroke();

      // eyes
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#1a1716';
        ctx.beginPath();
        ctx.arc(0.32 * L, s * 0.115 * L, L * 0.028, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(0.312 * L, s * 0.115 * L - 0.012 * L, L * 0.011, 0, TAU);
        ctx.fill();
      }

      // munch flash
      if (k.eatFlash > 0) {
        ctx.save();
        ctx.globalAlpha = k.eatFlash * 0.8;
        ctx.strokeStyle = '#fff3c4';
        ctx.lineWidth = Math.max(1.5, L * 0.03);
        ctx.beginPath();
        ctx.arc(0.52 * L, b * 0.1, L * (0.1 + (1 - k.eatFlash) * 0.22), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    function draw(t: number) {
      const w = layoutW;
      const h = layoutH;
      const pal = api.palette();

      // water
      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (pal.dark) {
        bg.addColorStop(0, '#0d4c59');
        bg.addColorStop(0.55, '#0a3b4b');
        bg.addColorStop(1, '#062a3a');
      } else {
        bg.addColorStop(0, '#2ba79e');
        bg.addColorStop(0.55, '#1f8c94');
        bg.addColorStop(1, '#167084');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // sunlight
      const light = ctx.createRadialGradient(w * 0.32, h * 0.22, 0, w * 0.32, h * 0.22, Math.max(w, h) * 0.78);
      light.addColorStop(0, pal.dark ? 'rgba(150,232,225,0.17)' : 'rgba(206,255,242,0.28)');
      light.addColorStop(0.5, 'rgba(255,255,255,0.05)');
      light.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, w, h);

      // caustic light bands
      ctx.save();
      ctx.lineWidth = Math.max(1.5, base * 0.005);
      for (let k = 0; k < 4; k++) {
        ctx.strokeStyle = `rgba(214,255,246,${0.05 + 0.022 * Math.sin(t * 0.5 + k * 1.4)})`;
        ctx.beginPath();
        const yBase = h * (0.18 + k * 0.22);
        for (let x = -20; x <= w + 20; x += 28) {
          const y =
            yBase +
            Math.sin(x * 0.016 + t * 0.55 + k * 1.7) * h * 0.035 +
            Math.sin(x * 0.031 - t * 0.4 + k) * h * 0.015;
          if (x === -20) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();

      // lily pads (fish glide above them)
      for (const p of pads) drawPad(p, t);

      // koi
      for (const k of kois) drawKoi(k);

      // pellets
      for (const p of pellets) {
        const fade = p.age > p.life - 2.5 ? clamp((p.life - p.age) / 2.5, 0, 1) : Math.min(1, p.age / 0.12);
        const y = p.y + Math.sin(t * 2.2 + p.phase) * 1.4;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.fillStyle = 'rgba(10,50,45,0.32)';
        ctx.beginPath();
        ctx.ellipse(p.x + 1.5, y + 2.5, p.r * 1.5, p.r * 1.1, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,224,150,0.22)';
        ctx.beginPath();
        ctx.arc(p.x, y, p.r * 2.4, 0, TAU);
        ctx.fill();
        const pg = ctx.createRadialGradient(p.x - p.r * 0.35, y - p.r * 0.4, p.r * 0.1, p.x, y, p.r * 1.1);
        pg.addColorStop(0, '#fff2c0');
        pg.addColorStop(0.5, '#ffb92e');
        pg.addColorStop(1, '#c9741a');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(p.x, y, p.r, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // ripples
      for (const r of ripples) {
        if (r.age < 0) continue;
        const k = clamp(r.age / r.dur, 0, 1);
        const rad = r.maxR * easeOutCubic(k);
        ctx.save();
        ctx.strokeStyle = '#eafff8';
        ctx.globalAlpha = (1 - k) * 0.55;
        ctx.lineWidth = Math.max(1.2, base * 0.006) * (1 - k * 0.5);
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = (1 - k) * 0.3;
        ctx.beginPath();
        ctx.arc(r.x, r.y, rad * 0.72, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      // drifting petals
      for (const p of petals) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = 0.78;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-p.size, 0);
        ctx.quadraticCurveTo(0, -p.size * 0.75, p.size, 0);
        ctx.quadraticCurveTo(0, p.size * 0.75, -p.size, 0);
        ctx.fill();
        ctx.restore();
      }

      // floating hearts
      for (const hArt of hearts) {
        const k = clamp(hArt.age / hArt.dur, 0, 1);
        const y = hArt.y - easeOutCubic(k) * base * 0.11;
        const s = base * 0.022 * (0.55 + 0.45 * easeOutBack(Math.min(1, k * 3)));
        ctx.save();
        ctx.globalAlpha = clamp(1 - k * k, 0, 1) * 0.95;
        ctx.translate(hArt.x + Math.sin(hArt.age * 6) * 4, y);
        ctx.fillStyle = '#ff8fa8';
        heartPath(s);
        ctx.fill();
        ctx.restore();
      }

      // vignette
      const vig = ctx.createRadialGradient(w / 2, h / 2, base * 0.32, w / 2, h / 2, Math.max(w, h) * 0.74);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, pal.dark ? 'rgba(0,10,20,0.58)' : 'rgba(0,32,46,0.34)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      particles.draw(ctx);
      ctx.globalAlpha = 1;
    }

    api.onFrame((dt, t) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      update(dt, t);
      draw(t);
    });

    api.hint('Tap the water to sprinkle food — koi swim over to eat');
    api.setProgress(null);

    return {
      destroy() {
        pointer.onDown = undefined;
        particles.clear();
      },
    };
  },
};

export default game;

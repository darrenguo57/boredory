import type { GameApi, GameModule } from './types';
import { clamp, TAU, easeOutCubic, easeOutBack, rand, roundRectPath } from '../lib/math';
import { Particles } from '../lib/particles';
import { closestOnSegment } from '../lib/physics';

interface P {
  x: number;
  y: number;
}
interface LevelDef {
  anchors: P[];
  candy: P;
  mouth: P;
  stars: P[];
}

const LEVELS: LevelDef[] = [
  { anchors: [{ x: 0.5, y: 0.14 }], candy: { x: 0.5, y: 0.42 }, mouth: { x: 0.5, y: 0.83 }, stars: [{ x: 0.5, y: 0.64 }] },
  { anchors: [{ x: 0.36, y: 0.14 }, { x: 0.64, y: 0.14 }], candy: { x: 0.5, y: 0.42 }, mouth: { x: 0.5, y: 0.84 }, stars: [{ x: 0.5, y: 0.64 }] },
  { anchors: [{ x: 0.42, y: 0.13 }], candy: { x: 0.3, y: 0.4 }, mouth: { x: 0.62, y: 0.83 }, stars: [{ x: 0.46, y: 0.56 }] },
  { anchors: [{ x: 0.32, y: 0.13 }, { x: 0.68, y: 0.12 }], candy: { x: 0.5, y: 0.42 }, mouth: { x: 0.24, y: 0.84 }, stars: [{ x: 0.36, y: 0.62 }] },
  { anchors: [{ x: 0.5, y: 0.11 }], candy: { x: 0.3, y: 0.34 }, mouth: { x: 0.78, y: 0.83 }, stars: [{ x: 0.46, y: 0.5 }, { x: 0.64, y: 0.62 }] },
  { anchors: [{ x: 0.24, y: 0.13 }, { x: 0.5, y: 0.11 }, { x: 0.76, y: 0.13 }], candy: { x: 0.5, y: 0.4 }, mouth: { x: 0.5, y: 0.86 }, stars: [{ x: 0.38, y: 0.64 }, { x: 0.62, y: 0.64 }] },
];

interface Rope {
  ax: number;
  ay: number;
  len: number;
  alive: boolean;
}
interface Pickup {
  x: number;
  y: number;
  got: boolean;
  phase: number;
}
interface Debris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  len: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P_ = () => api.palette();
    const particles = new Particles(420);

    let W = 0;
    let H = 0;
    let S = 0;
    let levelIdx = clamp(storage.get<number>('cut-the-rope:level', 0), 0, LEVELS.length - 1);
    const bestStars = storage.get<number[]>('cut-the-rope:stars', [0, 0, 0, 0, 0, 0]);

    let ropes: Rope[] = [];
    let pickups: Pickup[] = [];
    let candy = { x: 0, y: 0, vx: 0, vy: 0, r: 20 };
    let mouth = { x: 0, y: 0, r: 30 };
    let state: 'play' | 'won' | 'missed' = 'play';
    let stateT = 0;
    let levelTime = 0;
    let collected = 0;
    let wonStars = 3;
    let missedT = 0;
    let shake = 0;
    let time = 0;
    let trail: { x: number; y: number; t: number }[] = [];
    let debris: Debris[] = [];

    /* ------------------------------ level setup ----------------------------- */
    function loadLevel(i: number) {
      levelIdx = clamp(i, 0, LEVELS.length - 1);
      const def = LEVELS[levelIdx];
      ropes = [];
      pickups = [];
      debris = [];
      trail = [];
      particles.clear();
      state = 'play';
      stateT = 0;
      levelTime = 0;
      collected = 0;
      missedT = 0;
      shake = 0;
      if (!W || !H) return;
      S = Math.min(W, H);
      candy = {
        x: def.candy.x * W,
        y: def.candy.y * H,
        vx: 0,
        vy: 0,
        r: clamp(S * 0.052, 15, 32),
      };
      mouth = { x: def.mouth.x * W, y: def.mouth.y * H, r: clamp(S * 0.085, 24, 48) };
      for (const a of def.anchors) {
        const ax = a.x * W;
        const ay = a.y * H;
        ropes.push({ ax, ay, len: Math.hypot(candy.x - ax, candy.y - ay), alive: true });
      }
      for (const s of def.stars) {
        pickups.push({ x: s.x * W, y: s.y * H, got: false, phase: rand(0, TAU) });
      }
      api.setScore('Level', `${levelIdx + 1} / ${LEVELS.length}`);
      api.setProgress(pickups.length ? 0 : null);
      api.hint(levelIdx === 0 ? 'Drag across the rope to cut it' : 'Cut the ropes — drop the candy into the monster’s mouth');
    }

    function ropeCurve(r: Rope): P[] {
      const pts: P[] = [];
      const dx = candy.x - r.ax;
      const dy = candy.y - r.ay;
      const d = Math.hypot(dx, dy) || 1;
      const slack = Math.max(0, r.len - d);
      const sag = slack * 0.6 + S * 0.01;
      const ctrlX = (r.ax + candy.x) / 2;
      const ctrlY = (r.ay + candy.y) / 2 + sag;
      const N = 14;
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const u = 1 - t;
        pts.push({
          x: u * u * r.ax + 2 * u * t * ctrlX + t * t * candy.x,
          y: u * u * r.ay + 2 * u * t * ctrlY + t * t * candy.y,
        });
      }
      return pts;
    }

    function pointNearPolyline(px: number, py: number, ax: number, ay: number, pts: P[], thresh: number): boolean {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const c1 = closestOnSegment(px, py, a.x, a.y, b.x, b.y);
        if (c1.d <= thresh) return true;
        const c2 = closestOnSegment(ax, ay, a.x, a.y, b.x, b.y);
        if (c2.d <= thresh) return true;
        // also test segment-segment intersection via endpoints projection
        const c3 = closestOnSegment(a.x, a.y, px, py, ax, ay);
        if (c3.d <= thresh) return true;
        const c4 = closestOnSegment(b.x, b.y, px, py, ax, ay);
        if (c4.d <= thresh) return true;
      }
      return false;
    }

    function cutRope(r: Rope, atX: number, atY: number) {
      if (!r.alive) return;
      r.alive = false;
      audio.play('slice', { pitch: 1 + (levelIdx % 3) * 0.06 });
      audio.play('pop', { pitch: 1.25, gain: 0.18 });
      shake = Math.max(shake, 2.5);
      particles.burst(atX, atY, {
        count: 12,
        colors: ['#c98a5a', '#8a5a2b', '#ffe8c2', '#ffffff'],
        speed: 170,
        life: 0.5,
        size: 3,
        gravity: 420,
        shape: 'square',
      });
      // dropped rope pieces
      const midX = (r.ax + atX) / 2;
      const midY = (r.ay + atY) / 2;
      const segLen = Math.hypot(atX - r.ax, atY - r.ay) * 0.5;
      for (const side of [-1, 1]) {
        debris.push({
          x: midX + side * segLen * 0.25,
          y: midY,
          vx: rand(-60, 60),
          vy: rand(-120, -20),
          rot: Math.atan2(atY - r.ay, atX - r.ax) + (side < 0 ? Math.PI : 0),
          vr: rand(-4, 4),
          len: segLen * 0.6,
        });
      }
    }

    function checkCut(ax: number, ay: number, bx: number, by: number) {
      if (state !== 'play') return;
      const thresh = Math.max(11, S * 0.024);
      for (const r of ropes) {
        if (!r.alive) continue;
        const pts = ropeCurve(r);
        if (pointNearPolyline(ax, ay, bx, by, pts, thresh)) {
          // cut point: nearest curve point to the pointer
          let best = pts[0];
          let bd = Infinity;
          for (const p of pts) {
            const d = Math.hypot(p.x - bx, p.y - by);
            if (d < bd) {
              bd = d;
              best = p;
            }
          }
          cutRope(r, best.x, best.y);
        }
      }
    }

    function win() {
      if (state !== 'play') return;
      state = 'won';
      stateT = 0;
      audio.play('success');
      audio.play('bell', { gain: 0.16 });
      shake = Math.max(shake, 4);
      api.feel.hitStop(0.06);
      api.feel.haptic(16);
      particles.burst(mouth.x, mouth.y, {
        count: 36,
        colors: ['#ff375f', '#ffd60a', '#30d158', '#0a84ff', '#bf5af2', '#ffffff'],
        speed: 320,
        life: 1.1,
        size: 4,
        gravity: 380,
        shape: 'square',
      });
      let stars = 2;
      if (pickups.length) stars = clamp(3 - (pickups.length - collected), 1, 3);
      else stars = levelTime < 8 ? 3 : 2;
      wonStars = stars;
      if (stars > (bestStars[levelIdx] || 0)) {
        bestStars[levelIdx] = stars;
        storage.set('cut-the-rope:stars', bestStars);
      }
      storage.set('cut-the-rope:level', Math.min(levelIdx + 1, LEVELS.length - 1));
      api.setProgress(1);
    }

    function miss() {
      if (state !== 'play') return;
      state = 'missed';
      stateT = 0;
      audio.play('error');
    }

    function nextLevel() {
      loadLevel(levelIdx + 1 >= LEVELS.length ? 0 : levelIdx + 1);
    }

    /* -------------------------------- pointer -------------------------------- */
    pointer.onDown = (p) => {
      if (state === 'won') {
        if (stateT > 0.25) nextLevel();
        return;
      }
      if (state === 'missed') {
        if (stateT > 0.2) loadLevel(levelIdx);
        return;
      }
      trail = [{ x: p.x, y: p.y, t: time }];
    };
    pointer.onMove = (p) => {
      if (state !== 'play') return;
      if (!p.down && p.type !== 'mouse') return;
      trail.push({ x: p.x, y: p.y, t: time });
      if (trail.length > 40) trail.shift();
      const steps = Math.max(1, Math.ceil(Math.hypot(p.x - p.px, p.y - p.py) / 6));
      for (let i = 1; i <= steps; i++) {
        const ax = p.px + ((p.x - p.px) * (i - 1)) / steps;
        const ay = p.py + ((p.y - p.py) * (i - 1)) / steps;
        const bx = p.px + ((p.x - p.px) * i) / steps;
        const by = p.py + ((p.y - p.py) * i) / steps;
        checkCut(ax, ay, bx, by);
      }
    };
    pointer.onUp = () => {
      /* trail fades on its own */
    };

    /* --------------------------------- frame --------------------------------- */
    api.onFrame((dt, t) => {
      time = t;
      if (W !== api.stage.width || H !== api.stage.height) {
        W = api.stage.width;
        H = api.stage.height;
        loadLevel(levelIdx);
      }
      const pal = P_();
      const w = W;
      const h = H;
      const s = S;
      stateT += dt;
      shake = Math.max(0, shake - dt * 14);

      /* ---- physics ---- */
      if (state === 'play') {
        levelTime += dt;
        const g = s * 2.7;
        candy.vy += g * dt;
        candy.vx *= Math.pow(0.999, dt * 60);
        candy.x += candy.vx * dt;
        candy.y += candy.vy * dt;
        for (let iter = 0; iter < 3; iter++) {
          for (const r of ropes) {
            if (!r.alive) continue;
            const dx = candy.x - r.ax;
            const dy = candy.y - r.ay;
            const d = Math.hypot(dx, dy) || 1;
            if (d > r.len) {
              const nx = dx / d;
              const ny = dy / d;
              const corr = d - r.len;
              candy.x -= nx * corr;
              candy.y -= ny * corr;
              const vn = candy.vx * nx + candy.vy * ny;
              if (vn > 0) {
                candy.vx -= nx * vn * 0.985;
                candy.vy -= ny * vn * 0.985;
              }
            }
          }
        }
        // side walls
        const left = candy.r + 4;
        const right = w - candy.r - 4;
        if (candy.x < left) {
          candy.x = left;
          candy.vx = Math.abs(candy.vx) * 0.4;
        } else if (candy.x > right) {
          candy.x = right;
          candy.vx = -Math.abs(candy.vx) * 0.4;
        }
        // floor
        const floorY = h * 0.93;
        let onFloor = false;
        if (candy.y + candy.r > floorY) {
          candy.y = floorY - candy.r;
          if (candy.vy > 90) {
            audio.play('thud', { pitch: 1.5, gain: 0.32 });
            shake = Math.max(shake, 3);
            particles.burst(candy.x, floorY, { count: 8, colors: ['#e8d5b5', '#c9b28a'], speed: 120, life: 0.4, size: 3, gravity: 500 });
          }
          candy.vy = -candy.vy * 0.3;
          candy.vx *= 0.7;
          if (Math.abs(candy.vy) < 34) candy.vy = 0;
          onFloor = true;
        }
        // pickups
        for (const pk of pickups) {
          if (pk.got) continue;
          if (Math.hypot(candy.x - pk.x, candy.y - pk.y) < candy.r + s * 0.036) {
            pk.got = true;
            collected++;
            audio.play('chime', { pitch: 1.05 + collected * 0.12 });
            particles.burst(pk.x, pk.y, { count: 14, colors: ['#ffd60a', '#fff3b0', '#ffffff'], speed: 190, life: 0.6, size: 3, gravity: 120, shape: 'spark' });
            api.setProgress(pickups.length ? collected / pickups.length : null);
          }
        }
        // win
        if (Math.hypot(candy.x - mouth.x, candy.y - mouth.y) < mouth.r * 0.92) {
          win();
        }
        // missed
        if (onFloor && Math.hypot(candy.vx, candy.vy) < 26) missedT += dt;
        else missedT = 0;
        if (missedT > 0.55 && state === 'play') miss();
      } else if (state === 'won') {
        // candy gets gulped
        if (stateT < 0.3) {
          const k = easeOutCubic(clamp(stateT / 0.3, 0, 1));
          candy.x += (mouth.x - candy.x) * k * 0.35;
          candy.y += (mouth.y - candy.y) * k * 0.35;
        }
        if (stateT > 1.7) nextLevel();
      }

      // debris physics
      for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        d.vy += s * 2.2 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.rot += d.vr * dt;
        if (d.y > h + 40) debris.splice(i, 1);
      }
      // trail fade
      trail = trail.filter((pt) => time - pt.t < 0.22);
      particles.update(dt);

      /* ---- draw ---- */
      ctx.save();
      if (shake > 0.2 && !api.reducedMotion) {
        ctx.translate(rand(-shake, shake), rand(-shake, shake));
      }
      drawScene(pal, dt);
      ctx.restore();
    });

    function drawScene(pal: ReturnType<typeof api.palette>, _dt: number) {
      const w = W;
      const h = H;
      const s = S;

      // sky
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (pal.dark) {
        sky.addColorStop(0, '#1b1236');
        sky.addColorStop(0.55, '#2d1a4d');
        sky.addColorStop(1, '#3b2158');
      } else {
        sky.addColorStop(0, '#dff0ff');
        sky.addColorStop(0.55, '#fbe9f2');
        sky.addColorStop(1, '#fde3d3');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(-10, -10, w + 20, h + 20);

      // soft sun + hills
      ctx.save();
      ctx.globalAlpha = pal.dark ? 0.22 : 0.55;
      const sun = ctx.createRadialGradient(w * 0.82, h * 0.2, 4, w * 0.82, h * 0.2, s * 0.42);
      sun.addColorStop(0, '#fff3c4');
      sun.addColorStop(1, 'rgba(255,243,196,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 0.27 + 0.08) % 1) * w + Math.sin(time * 0.2 + i) * 12;
        const cy = h * (0.14 + (i % 2) * 0.1);
        ctx.beginPath();
        ctx.ellipse(cx, cy, s * 0.13, s * 0.05, 0, 0, TAU);
        ctx.ellipse(cx + s * 0.07, cy - s * 0.03, s * 0.08, s * 0.04, 0, 0, TAU);
        ctx.fill();
      }
      // hills behind floor
      ctx.fillStyle = pal.dark ? 'rgba(95, 70, 140, 0.55)' : 'rgba(255, 200, 170, 0.6)';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.93);
      ctx.quadraticCurveTo(w * 0.25, h * 0.78, w * 0.5, h * 0.9);
      ctx.quadraticCurveTo(w * 0.78, h * 1.0, w, h * 0.84);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // floor
      const floorY = h * 0.93;
      const floorGrad = ctx.createLinearGradient(0, floorY - 10, 0, h);
      if (pal.dark) {
        floorGrad.addColorStop(0, '#4a3268');
        floorGrad.addColorStop(1, '#2a1a44');
      } else {
        floorGrad.addColorStop(0, '#f0c9a0');
        floorGrad.addColorStop(1, '#dcae80');
      }
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, floorY, w, h - floorY);
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.45)';
      ctx.fillRect(0, floorY, w, 3);

      // monster
      drawMonster(pal);

      // pickups
      for (const pk of pickups) {
        if (pk.got) continue;
        const bob = Math.sin(time * 2.4 + pk.phase) * s * 0.012;
        drawStar(pk.x, pk.y + bob, s * 0.034, pal);
      }

      // ropes
      for (const r of ropes) {
        if (!r.alive) continue;
        const pts = ropeCurve(r);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = pal.dark ? '#8f6a45' : '#8a5a2b';
        ctx.lineWidth = clamp(s * 0.016, 5, 8);
        ctx.beginPath();
        pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
        ctx.stroke();
        ctx.strokeStyle = pal.dark ? '#c49a6c' : '#d9a066';
        ctx.lineWidth = clamp(s * 0.006, 2, 3.4);
        ctx.beginPath();
        pts.forEach((pt, i) => (i ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y)));
        ctx.stroke();
      }
      // anchors
      for (const r of ropes) {
        const ar = clamp(s * 0.024, 8, 13);
        const gr = ctx.createRadialGradient(r.ax - ar * 0.3, r.ay - ar * 0.3, 1, r.ax, r.ay, ar);
        gr.addColorStop(0, '#ffffff');
        gr.addColorStop(0.5, '#b8c2cc');
        gr.addColorStop(1, '#6b7680');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(r.ax, r.ay, ar, 0, TAU);
        ctx.fill();
        ctx.fillStyle = pal.dark ? '#3a2c52' : '#ffffff';
        ctx.beginPath();
        ctx.arc(r.ax, r.ay, ar * 0.32, 0, TAU);
        ctx.fill();
      }
      // rope debris
      for (const d of debris) {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        ctx.strokeStyle = pal.dark ? '#a57a50' : '#8a5a2b';
        ctx.lineWidth = clamp(s * 0.015, 5, 7);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-d.len, 0);
        ctx.lineTo(d.len, 0);
        ctx.stroke();
        ctx.restore();
      }

      // candy
      if (state !== 'won' || stateT < 0.35) {
        const k = state === 'won' ? 1 - clamp(stateT / 0.35, 0, 1) * 0.75 : 1;
        drawCandy(candy.x, candy.y, candy.r * k, state === 'play' ? 1 : 0.6);
      }

      // cut trail
      if (trail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1];
          const b = trail[i];
          const age = clamp((time - b.t) / 0.22, 0, 1);
          ctx.strokeStyle = `rgba(255,255,255,${(1 - age) * 0.85})`;
          ctx.lineWidth = 4 * (1 - age) + 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      particles.draw(ctx);

      // overlays
      if (state === 'won') drawWon(pal);
      else if (state === 'missed') drawMissed(pal);
    }

    function drawCandy(cx: number, cy: number, r: number, alpha: number) {
      ctx.save();
      ctx.globalAlpha = alpha;
      // shadow
      ctx.fillStyle = 'rgba(40,20,60,0.16)';
      ctx.beginPath();
      ctx.ellipse(cx + r * 0.12, cy + r * 0.2, r * 1.02, r * 0.95, 0, 0, TAU);
      ctx.fill();
      const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
      g.addColorStop(0, '#ffe1ec');
      g.addColorStop(0.45, '#ff7aa8');
      g.addColorStop(1, '#e01e5a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();
      // swirl
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = Math.max(1.6, r * 0.14);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 42; i++) {
        const a = (i / 42) * TAU * 1.6;
        const rr = r * (0.14 + 0.62 * (i / 42));
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      // highlight
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.34, cy - r * 0.42, r * 0.26, r * 0.16, -0.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawStar(cx: number, cy: number, r: number, pal: ReturnType<typeof api.palette>) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 === 0 ? r : r * 0.45;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(0, -r, 0, r);
      g.addColorStop(0, '#fff09a');
      g.addColorStop(1, '#ffb800');
      ctx.fillStyle = g;
      ctx.shadowColor = 'rgba(255, 200, 40, 0.75)';
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = pal.dark ? '#fff6c9' : '#e0a000';
      ctx.stroke();
      ctx.restore();
    }

    function drawMonster(pal: ReturnType<typeof api.palette>) {
      const r = mouth.r;
      const bob = Math.sin(time * 2) * r * 0.05;
      const cx = mouth.x;
      const cy = mouth.y + r * 0.62 + bob;
      const chomp = state === 'won' ? 0.2 : 0.62 + Math.sin(time * 5) * 0.05;

      // soft contact shadow
      ctx.fillStyle = 'rgba(20,12,40,0.18)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 1.18, r * 1.35, r * 0.26, 0, 0, TAU);
      ctx.fill();

      /* ---- chubby body ---- */
      const bodyG = ctx.createRadialGradient(cx - r * 0.55, cy - r * 0.7, r * 0.15, cx, cy, r * 1.95);
      bodyG.addColorStop(0, '#b6f7cf');
      bodyG.addColorStop(0.45, '#4fd98c');
      bodyG.addColorStop(0.85, '#2aa565');
      bodyG.addColorStop(1, '#15784a');
      ctx.fillStyle = bodyG;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.52, r * 1.26, 0, 0, TAU);
      ctx.fill();

      // belly patch
      ctx.save();
      ctx.globalAlpha = 0.4;
      const belly = ctx.createRadialGradient(cx, cy + r * 0.4, r * 0.1, cx, cy + r * 0.3, r * 1.1);
      belly.addColorStop(0, '#fff6cf');
      belly.addColorStop(1, 'rgba(255,246,207,0)');
      ctx.fillStyle = belly;
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.35, r * 1.1, r * 0.9, 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      // rim light on the upper left
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      const rim = ctx.createLinearGradient(cx - r * 1.5, cy - r * 1.3, cx + r * 1.5, cy + r * 1.2);
      rim.addColorStop(0, 'rgba(255,255,255,0.4)');
      rim.addColorStop(0.4, 'rgba(255,255,255,0)');
      rim.addColorStop(1, 'rgba(0,40,20,0.35)');
      ctx.fillStyle = rim;
      ctx.fillRect(cx - r * 1.7, cy - r * 1.5, r * 3.4, r * 3);
      ctx.restore();

      /* ---- little rounded horns ---- */
      ctx.fillStyle = pal.dark ? '#ffd60a' : '#ffbe2e';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + side * r * 1.02, cy - r * 0.92);
        ctx.quadraticCurveTo(cx + side * r * 1.36, cy - r * 1.62, cx + side * r * 0.66, cy - r * 1.12);
        ctx.closePath();
        ctx.fill();
      }

      /* ---- mouth ---- */
      const mx = mouth.x;
      const my = mouth.y + bob * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(mx, my, r * 0.94, r * chomp, 0, 0, TAU);
      // inner gradient: deep throat to warm rim
      const mg = ctx.createRadialGradient(mx, my - r * chomp * 0.2, r * 0.05, mx, my, r * 1.05);
      if (state === 'won') {
        mg.addColorStop(0, '#ffe3ea');
        mg.addColorStop(1, '#ff9fb5');
      } else {
        mg.addColorStop(0, '#2a0a22');
        mg.addColorStop(0.65, '#57123a');
        mg.addColorStop(1, '#8a2346');
      }
      ctx.fillStyle = mg;
      ctx.fill();
      // lip rim
      ctx.strokeStyle = pal.dark ? '#0c5a32' : '#128048';
      ctx.lineWidth = Math.max(3, r * 0.095);
      ctx.stroke();
      ctx.restore();

      // tongue
      if (state !== 'won') {
        const tw = Math.sin(time * 3) * r * 0.08;
        const tg = ctx.createRadialGradient(mx + tw, my + r * chomp * 0.42, r * 0.05, mx, my + r * chomp * 0.4, r * 0.5);
        tg.addColorStop(0, '#ff9db4');
        tg.addColorStop(1, '#e8577f');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.ellipse(mx + tw, my + r * chomp * 0.46, r * 0.44, r * chomp * 0.34, 0, 0, TAU);
        ctx.fill();
      }

      // upper teeth: rounded little fangs
      ctx.fillStyle = '#fffdf6';
      const teeth = 5;
      for (let i = 0; i < teeth; i++) {
        const tx = mx - r * 0.68 + (i + 0.5) * ((r * 1.36) / teeth);
        const th = r * (i === 2 ? 0.26 : 0.19);
        const tw = r * 0.115;
        ctx.beginPath();
        ctx.moveTo(tx - tw, my - r * chomp * 0.95);
        ctx.quadraticCurveTo(tx - tw * 0.4, my - r * chomp * 0.7 + th * 0.6, tx, my - r * chomp * 0.7 + th);
        ctx.quadraticCurveTo(tx + tw * 0.4, my - r * chomp * 0.7 + th * 0.6, tx + tw, my - r * chomp * 0.95);
        ctx.closePath();
        ctx.fill();
      }

      /* ---- eyes ---- */
      for (const side of [-1, 1]) {
        const ex = cx + side * r * 0.66;
        const ey = cy - r * 0.86;
        // eye socket
        ctx.fillStyle = 'rgba(10,60,36,0.28)';
        ctx.beginPath();
        ctx.ellipse(ex, ey, r * 0.3, r * 0.32, 0, 0, TAU);
        ctx.fill();
        if (state === 'won') {
          ctx.strokeStyle = '#14381f';
          ctx.lineWidth = Math.max(2, r * 0.075);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(ex, ey + r * 0.05, r * 0.15, Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex, ey, r * 0.27, 0, TAU);
          ctx.fill();
          const dx = candy.x - ex;
          const dy = candy.y - ey;
          const dd = Math.hypot(dx, dy) || 1;
          ctx.fillStyle = '#1b2a22';
          ctx.beginPath();
          ctx.arc(ex + (dx / dd) * r * 0.1, ey + (dy / dd) * r * 0.1, r * 0.135, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.beginPath();
          ctx.arc(ex + (dx / dd) * r * 0.06 - r * 0.05, ey + (dy / dd) * r * 0.06 - r * 0.06, r * 0.05, 0, TAU);
          ctx.fill();
        }
      }

      // rosy cheeks
      ctx.fillStyle = 'rgba(255,120,150,0.36)';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(cx + side * r * 1.02, cy - r * 0.34, r * 0.22, r * 0.13, 0, 0, TAU);
        ctx.fill();
      }
    }

    function drawWon(pal: ReturnType<typeof api.palette>) {
      const k = easeOutBack(clamp(stateT / 0.35, 0, 1));
      const w = Math.min(W * 0.62, 420);
      const h = Math.min(H * 0.44, 190);
      const x = W / 2 - w / 2;
      const y = H * 0.36 - h / 2;
      ctx.save();
      ctx.globalAlpha = clamp(stateT / 0.2, 0, 1);
      ctx.translate(W / 2, H * 0.36);
      ctx.scale(k, k);
      ctx.translate(-W / 2, -H * 0.36);
      ctx.fillStyle = pal.dark ? 'rgba(28,20,50,0.94)' : 'rgba(255,255,255,0.96)';
      roundRectPath(ctx, x, y, w, h, 24);
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.07)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.dark ? '#f5f5f7' : '#1d1d1f';
      ctx.font = `700 ${clamp(w * 0.075, 18, 28)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText('Level complete!', W / 2, y + h * 0.3);
      // stars
      const sr = clamp(w * 0.065, 14, 24);
      for (let i = 0; i < 3; i++) {
        const sx = W / 2 + (i - 1) * sr * 2.7;
        const sy = y + h * 0.55;
        const filled = i < wonStars;
        ctx.save();
        ctx.globalAlpha *= filled ? 1 : 0.28;
        ctx.translate(sx, sy);
        ctx.beginPath();
        for (let j = 0; j < 10; j++) {
          const rr = j % 2 === 0 ? sr : sr * 0.45;
          const a = -Math.PI / 2 + (j * Math.PI) / 5;
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          if (j === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = '#ffd60a';
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = pal.dark ? '#a1a1a6' : '#6e6e73';
      ctx.font = `500 ${clamp(w * 0.045, 12, 16)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(
        levelIdx + 1 >= LEVELS.length ? 'All levels cleared — tap to replay' : 'Tap anywhere for the next level',
        W / 2,
        y + h * 0.82,
      );
      ctx.restore();
    }

    function drawMissed(pal: ReturnType<typeof api.palette>) {
      const w = Math.min(W * 0.58, 360);
      const h = Math.min(H * 0.3, 120);
      const x = W / 2 - w / 2;
      const y = H * 0.36 - h / 2;
      ctx.save();
      ctx.globalAlpha = clamp(stateT / 0.2, 0, 1);
      ctx.fillStyle = pal.dark ? 'rgba(28,20,50,0.94)' : 'rgba(255,255,255,0.96)';
      roundRectPath(ctx, x, y, w, h, 22);
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.07)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.dark ? '#f5f5f7' : '#1d1d1f';
      ctx.font = `700 ${clamp(w * 0.085, 18, 26)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText('Missed!', W / 2, y + h * 0.38);
      ctx.fillStyle = pal.dark ? '#a1a1a6' : '#6e6e73';
      ctx.font = `500 ${clamp(w * 0.05, 12, 16)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText('Tap anywhere to retry', W / 2, y + h * 0.7);
      ctx.restore();
    }

    loadLevel(levelIdx);

    return {
      destroy() {
        pointer.onDown = undefined;
        pointer.onMove = undefined;
        pointer.onUp = undefined;
        particles.clear();
      },
    };
  },
};

export default game;

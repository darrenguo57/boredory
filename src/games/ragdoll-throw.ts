import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, TAU, roundRectPath, hexToRgba, easeOutCubic } from '../lib/math';
import { Particles } from '../lib/particles';

type Mode = 'idle' | 'drag' | 'fly' | 'settled';

interface Pt {
  x: number;
  y: number;
  px: number;
  py: number;
  r: number;
}

interface Link {
  a: number;
  b: number;
  len: number;
  stiff: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  t: number;
  big: boolean;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const particles = new Particles(260);

    let layoutW = 0;
    let layoutH = 0;
    let base = 0;
    let left = 0;
    let right = 0;
    let top = 0;
    let groundY = 0;

    let chipX = 0;
    let chipY = 0;
    let chipW = 0;
    let chipH = 0;
    let chipFs = 13;

    let pts: Pt[] = [];
    let links: Link[] = [];
    let mode: Mode = 'idle';
    let bonks = 0;
    let bestFling = storage.get<number>('ragdoll-throw:best', 0);
    let shake = 0;
    let dizzy = 0;
    let bonkCooldown = 0;
    let flightTime = 0;
    let stillTimer = 0;
    let settleTimer = 0;
    let launchX = 0;
    let launchY = 0;
    let maxTravel = 0;
    let lastH = 1 / 120;
    let floats: FloatText[] = [];
    let chipDown = false;

    // drag state
    let lastPtrX = 0;
    let lastPtrY = 0;
    let lastMoveT = 0;
    let dragVX = 0;
    let dragVY = 0;

    function updateScore() {
      api.setScore('Bonks', bonks, bestFling > 0 ? `${bestFling} m` : undefined);
    }

    function restPositions(): { x: number; y: number; r: number }[] {
      const u = base;
      const cx = clamp(layoutW * 0.42, left + u * 0.26, right - u * 0.26);
      const hipY = groundY - u * 0.2;
      const neckY = hipY - u * 0.15;
      lastH = 1 / 120;
      return [
        { x: cx, y: neckY - u * 0.08 - u * 0.062 * 0.6, r: u * 0.062 }, // 0 head
        { x: cx, y: neckY, r: u * 0.046 }, // 1 neck
        { x: cx, y: hipY, r: u * 0.052 }, // 2 hip
        { x: cx - u * 0.19, y: neckY + u * 0.045, r: u * 0.032 }, // 3 handL
        { x: cx + u * 0.19, y: neckY + u * 0.045, r: u * 0.032 }, // 4 handR
        { x: cx - u * 0.085, y: groundY - u * 0.045, r: u * 0.042 }, // 5 footL
        { x: cx + u * 0.085, y: groundY - u * 0.045, r: u * 0.042 }, // 6 footR
      ];
    }

    function buildBody() {
      const rest = restPositions();
      pts = rest.map((p) => ({ x: p.x, y: p.y, px: p.x, py: p.y, r: p.r }));
      const pairs: [number, number, number][] = [
        [0, 1, 1],
        [1, 2, 1],
        [1, 3, 1],
        [1, 4, 1],
        [2, 5, 1],
        [2, 6, 1],
        [3, 4, 0.55],
        [5, 6, 0.6],
        [1, 5, 0.85],
        [1, 6, 0.85],
        [2, 3, 0.85],
        [2, 4, 0.85],
        [0, 2, 0.7],
      ];
      links = pairs.map(([a, b, stiff]) => ({
        a,
        b,
        len: Math.hypot(rest[b].x - rest[a].x, rest[b].y - rest[a].y),
        stiff,
      }));
    }

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      base = Math.min(w, h);
      const pad = clamp(base * 0.035, 8, 20);
      left = pad;
      right = w - pad;
      top = pad;
      groundY = Math.round(h * 0.82);
      chipFs = clamp(base * 0.04, 11, 15);
      chipW = chipFs * 4.6;
      chipH = chipFs * 2.1;
      chipX = w - pad * 0.7 - chipW;
      chipY = pad * 0.7;
      mode = 'idle';
      bonks = 0;
      floats = [];
      buildBody();
      updateScore();
    }

    function torsoPos() {
      const n = pts[1];
      const hp = pts[2];
      return { x: (n.x + hp.x) / 2, y: (n.y + hp.y) / 2 };
    }

    function hitChip(x: number, y: number) {
      return x >= chipX && x <= chipX + chipW && y >= chipY && y <= chipY + chipH;
    }

    function respawn() {
      mode = 'idle';
      bonks = 0;
      floats = [];
      dizzy = 0;
      buildBody();
      const tp = torsoPos();
      const n = api.reducedMotion ? 4 : 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-0.2, 0.2);
        particles.spawn({
          x: tp.x + Math.cos(a) * base * 0.12,
          y: tp.y + Math.sin(a) * base * 0.12,
          vx: Math.cos(a) * base * 0.22,
          vy: Math.sin(a) * base * 0.22,
          max: rand(0.25, 0.45),
          size: rand(2, 4),
          color: i % 2 === 0 ? '#ffd60a' : '#ffffff',
          drag: 0.9,
          shape: 'circle',
        });
      }
      audio.play('drop', { pitch: 1.3, gain: 0.1 });
      updateScore();
    }

    function distToBody(x: number, y: number): number {
      const segs: [number, number][] = [
        [0, 1],
        [1, 2],
        [1, 3],
        [1, 4],
        [2, 5],
        [2, 6],
      ];
      let best = Infinity;
      for (const [a, b] of segs) {
        const ax = pts[a].x;
        const ay = pts[a].y;
        const bx = pts[b].x;
        const by = pts[b].y;
        const dx = bx - ax;
        const dy = by - ay;
        const l2 = dx * dx + dy * dy || 1;
        const tt = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1);
        const d = Math.hypot(x - (ax + dx * tt), y - (ay + dy * tt)) - Math.max(pts[a].r, pts[b].r);
        if (d < best) best = d;
      }
      return best;
    }

    function doBonk(pt: Pt, impact: number) {
      bonks++;
      bonkCooldown = 0.1;
      const k = clamp(impact / (base * 2.8), 0.12, 1);
      if (k > 0.55) {
        audio.play('thud', { pitch: 1.2 - k * 0.35 + rand(-0.05, 0.05), gain: 0.16 + k * 0.16 });
        audio.play('boing', { pitch: 1.05 + rand(0, 0.35), gain: 0.06 + k * 0.06 });
      } else {
        audio.play('boing', { pitch: 1.0 + rand(0, 0.4), gain: 0.1 });
        audio.play('tick', { pitch: 1.1 + rand(0, 0.3), gain: 0.06 });
      }
      const count = api.reducedMotion ? 5 : Math.round(7 + k * 9);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + rand(-0.3, 0.3);
        const sp = base * (0.3 + k * 0.7) * rand(0.6, 1.2);
        particles.spawn({
          x: pt.x,
          y: pt.y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - base * 0.1,
          max: rand(0.35, 0.65),
          size: rand(3, 5) + k * 2,
          color: i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ffd60a' : '#ff9f0a',
          gravity: base * 1.3,
          drag: 0.94,
          shape: i % 2 === 0 ? 'spark' : 'circle',
        });
      }
      shake = Math.min(8, shake + 1.2 + k * 3.6);
      if (k > 0.6) api.feel.hitStop(0.05);
      api.feel.haptic(Math.min(24, 8 + k * 16));
      dizzy = 1.5;
      floats.push({ x: pt.x, y: pt.y - base * 0.05, text: k > 0.6 ? 'BONK!' : 'bonk', t: 0, big: k > 0.6 });
      if (floats.length > 6) floats.shift();
      updateScore();
    }

    function simulate(dt: number) {
      const steps = clamp(Math.ceil(dt / (1 / 120)), 1, 6);
      const h = dt / steps;
      lastH = h;
      const g = base * 2.6;
      const damp = Math.pow(0.9992, h * 120);
      const maxDisp = base * 0.045;
      const restW = 0.6;
      const restC = 0.55;
      const restF = 0.5;
      let bestImpact = 0;
      let bestPt: Pt | null = null;

      for (let s = 0; s < steps; s++) {
        for (const p of pts) {
          let vx = (p.x - p.px) * damp;
          let vy = (p.y - p.py) * damp;
          vx = clamp(vx, -maxDisp, maxDisp);
          vy = clamp(vy, -maxDisp, maxDisp);
          p.px = p.x;
          p.py = p.y;
          p.x += vx;
          p.y += vy + g * h * h;
        }
        for (let it = 0; it < 6; it++) {
          for (const l of links) {
            const a = pts[l.a];
            const b = pts[l.b];
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let d = Math.hypot(dx, dy);
            if (d < 0.0001) {
              dx = 0.01;
              dy = 0;
              d = 0.01;
            }
            const corr = ((d - l.len) / d) * 0.5 * l.stiff;
            a.x += dx * corr;
            a.y += dy * corr;
            b.x -= dx * corr;
            b.y -= dy * corr;
          }
        }
        // boundaries + impact tracking
        for (const p of pts) {
          let hit = 0;
          if (p.x - p.r < left) {
            p.x = left + p.r;
            const v = p.x - p.px;
            if (v < 0) {
              p.px = p.x + v * restW;
              hit = -v / h;
            }
          } else if (p.x + p.r > right) {
            p.x = right - p.r;
            const v = p.x - p.px;
            if (v > 0) {
              p.px = p.x - v * restW;
              hit = v / h;
            }
          }
          if (p.y - p.r < top) {
            p.y = top + p.r;
            const v = p.y - p.py;
            if (v < 0) {
              p.py = p.y + v * restC;
              hit = Math.max(hit, -v / h);
            }
          } else if (p.y + p.r > groundY) {
            p.y = groundY - p.r;
            const v = p.y - p.py;
            if (v > 0) {
              p.py = p.y - v * restF;
              p.px = p.x - (p.x - p.px) * 0.82;
              hit = Math.max(hit, v / h);
            }
          }
          if (hit > bestImpact) {
            bestImpact = hit;
            bestPt = p;
          }
        }
      }
      if (bestImpact > base * 0.78 && bestPt && bonkCooldown <= 0) doBonk(bestPt, bestImpact);
    }

    function settle() {
      mode = 'settled';
      settleTimer = 0;
      const meters = Math.round(maxTravel / (base * 0.045));
      const prevBest = bestFling;
      if (meters > bestFling) {
        bestFling = meters;
        storage.set('ragdoll-throw:best', meters);
      }
      updateScore();
      if (meters > 0) audio.play('success', { pitch: 1 + rand(-0.04, 0.04), gain: 0.09 });
      if (meters > prevBest && meters > 0) api.hint(`New best fling: ${meters} m — drag the ragdoll to go again`);
    }

    function startFly(vx: number, vy: number) {
      mode = 'fly';
      bonks = 0;
      floats = [];
      flightTime = 0;
      stillTimer = 0;
      maxTravel = 0;
      bonkCooldown = 0.06;
      const tp = torsoPos();
      launchX = tp.x;
      launchY = tp.y;
      const hRef = 1 / 120;
      for (const p of pts) {
        p.px = p.x - vx * hRef;
        p.py = p.y - vy * hRef;
      }
      updateScore();
    }

    function jump() {
      const vy = -base * 2.0;
      const vx = rand(-0.35, 0.35) * base;
      startFly(vx, vy);
      audio.play('boing', { pitch: 1.25, gain: 0.16 });
      const f = pts[5];
      for (let i = 0; i < (api.reducedMotion ? 2 : 5); i++) {
        particles.spawn({
          x: f.x + rand(-base * 0.06, base * 0.06),
          y: groundY - 2,
          vx: rand(-base * 0.18, base * 0.18),
          vy: rand(-base * 0.16, -base * 0.04),
          max: rand(0.25, 0.4),
          size: rand(2, 3.6),
          color: '#e8d9c0',
          gravity: base * 0.4,
          drag: 0.92,
        });
      }
    }

    pointer.onDown = (p) => {
      if (layoutW <= 0) return;
      if (hitChip(p.x, p.y)) {
        chipDown = true;
        respawn();
        return;
      }
      chipDown = false;
      if (mode === 'fly' || mode === 'drag') return;
      if (mode === 'settled') {
        respawn();
        return;
      }
      // idle
      const grabR = base * 0.2;
      if (distToBody(p.x, p.y) <= grabR) {
        mode = 'drag';
        lastPtrX = p.x;
        lastPtrY = p.y;
        lastMoveT = performance.now();
        dragVX = 0;
        dragVY = 0;
        audio.play('boing', { pitch: 1.6, gain: 0.06 });
      } else {
        jump();
      }
    };

    pointer.onMove = (p) => {
      if (mode !== 'drag' || !p.down) return;
      const now = performance.now();
      const dtm = clamp((now - lastMoveT) / 1000, 0.008, 0.05);
      let tx = p.x - lastPtrX;
      let ty = p.y - lastPtrY;
      lastPtrX = p.x;
      lastPtrY = p.y;
      lastMoveT = now;
      // keep the whole body inside the room
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const pt of pts) {
        if (pt.x - pt.r < minX) minX = pt.x - pt.r;
        if (pt.x + pt.r > maxX) maxX = pt.x + pt.r;
        if (pt.y - pt.r < minY) minY = pt.y - pt.r;
        if (pt.y + pt.r > maxY) maxY = pt.y + pt.r;
      }
      if (minX + tx < left) tx = left - minX;
      if (maxX + tx > right) tx = right - maxX;
      if (minY + ty < top) ty = top - minY;
      if (maxY + ty > groundY) ty = groundY - maxY;
      for (const pt of pts) {
        pt.px = pt.x;
        pt.py = pt.y;
        pt.x += tx;
        pt.y += ty;
      }
      dragVX = lerp(dragVX, tx / dtm, 0.55);
      dragVY = lerp(dragVY, ty / dtm, 0.55);
    };

    pointer.onUp = () => {
      if (chipDown) {
        chipDown = false;
        return;
      }
      if (mode !== 'drag') return;
      const now = performance.now();
      const age = Math.max(0, (now - lastMoveT) / 1000);
      const k = Math.exp(-age / 0.09);
      let vx = dragVX * k;
      let vy = dragVY * k;
      const maxV = base * 4.0;
      const sp = Math.hypot(vx, vy);
      if (sp > maxV) {
        vx = (vx / sp) * maxV;
        vy = (vy / sp) * maxV;
      }
      startFly(vx, vy);
      if (sp > base * 0.7) audio.play('whoosh', { pitch: 0.9 + rand(0, 0.25), gain: 0.13 });
    };

    function update(dt: number, t: number) {
      shake = Math.max(0, shake - dt * 22);
      bonkCooldown = Math.max(0, bonkCooldown - dt);
      dizzy = Math.max(0, dizzy - dt);
      for (let i = floats.length - 1; i >= 0; i--) {
        floats[i].t += dt;
        if (floats[i].t > 0.9) floats.splice(i, 1);
      }
      if (mode === 'fly') {
        simulate(dt);
        flightTime += dt;
        const tp = torsoPos();
        maxTravel = Math.max(maxTravel, Math.hypot(tp.x - launchX, tp.y - launchY));
        let maxSpd = 0;
        for (const p of pts) {
          const s = Math.hypot(p.x - p.px, p.y - p.py) / lastH;
          if (s > maxSpd) maxSpd = s;
        }
        if (flightTime > 0.3) {
          if (maxSpd < base * 0.24) stillTimer += dt;
          else stillTimer = 0;
        }
        if ((flightTime > 0.35 && stillTimer > 0.5) || flightTime > 10) settle();
      } else if (mode === 'settled') {
        settleTimer += dt;
        if (settleTimer > 2.4) respawn();
      }
      particles.update(dt);
    }

    /* ------------------------------- drawing ------------------------------ */

    function drawStar(cx: number, cy: number, r: number, rot: number) {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = rot + (i / 8) * TAU;
        const rr = i % 2 === 0 ? r : r * 0.42;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }

    function drawRagdoll(t: number, dark: boolean) {
      if (pts.length < 7) return;
      const u = base;
      const head = pts[0];
      const neck = pts[1];
      const hip = pts[2];
      const handL = pts[3];
      const handR = pts[4];
      const footL = pts[5];
      const footR = pts[6];
      const tp = torsoPos();

      // shadow
      let lowest = -Infinity;
      for (const p of pts) if (p.y + p.r > lowest) lowest = p.y + p.r;
      const hAbove = clamp((groundY - lowest) / (u * 0.5), 0, 1);
      const sk = 1 - hAbove * 0.55;
      ctx.fillStyle = dark ? `rgba(0,0,0,${0.34 * sk})` : `rgba(110,70,30,${0.24 * sk})`;
      ctx.beginPath();
      ctx.ellipse(tp.x, groundY + u * 0.012, u * 0.17 * sk, u * 0.032 * sk, 0, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // legs (suit trousers)
      ctx.strokeStyle = '#2b3557';
      ctx.lineWidth = u * 0.07;
      for (const f of [footL, footR]) {
        ctx.beginPath();
        ctx.moveTo(hip.x, hip.y);
        ctx.lineTo(f.x, f.y);
        ctx.stroke();
      }
      // shoes
      for (const f of [footL, footR]) {
        ctx.fillStyle = '#252a40';
        ctx.beginPath();
        ctx.ellipse(f.x + (f.x >= hip.x ? u * 0.012 : -u * 0.012), f.y + u * 0.006, u * 0.056, u * 0.04, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.ellipse(f.x, f.y - u * 0.008, u * 0.03, u * 0.014, 0, 0, TAU);
        ctx.fill();
      }

      // arms (rolled white shirt sleeves)
      ctx.strokeStyle = '#e9e3d6';
      ctx.lineWidth = u * 0.05;
      for (const hd of [handL, handR]) {
        ctx.beginPath();
        ctx.moveTo(neck.x, neck.y);
        ctx.lineTo(hd.x, hd.y);
        ctx.stroke();
      }
      // suit jacket sleeves
      ctx.strokeStyle = '#33456f';
      ctx.lineWidth = u * 0.064;
      for (const hd of [handL, handR]) {
        ctx.beginPath();
        ctx.moveTo(neck.x, neck.y);
        ctx.lineTo(lerp(neck.x, hd.x, 0.5), lerp(neck.y, hd.y, 0.5));
        ctx.stroke();
      }
      // hands
      for (const hd of [handL, handR]) {
        ctx.fillStyle = '#ffc999';
        ctx.beginPath();
        ctx.arc(hd.x, hd.y, u * 0.036, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,70,30,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // torso
      const tdx = neck.x - hip.x;
      const tdy = neck.y - hip.y;
      const tl = Math.hypot(tdx, tdy) || 1;
      const tang = Math.atan2(tdy, tdx);
      ctx.save();
      ctx.translate(tp.x, tp.y);
      ctx.rotate(tang + Math.PI / 2);
      const tw = u * 0.17;
      const th = tl + u * 0.12;
      roundRectPath(ctx, -tw / 2, -th / 2, tw, th, tw * 0.42);
      const sg = ctx.createLinearGradient(-tw / 2, 0, tw / 2, 0);
      sg.addColorStop(0, '#465a8c');
      sg.addColorStop(0.5, '#2d3f6b');
      sg.addColorStop(1, '#1d2a4a');
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(14,20,38,0.55)';
      ctx.lineWidth = Math.max(1, u * 0.008);
      ctx.stroke();
      // lapels / shirt front
      ctx.fillStyle = '#f2eee6';
      ctx.beginPath();
      ctx.moveTo(0, -th * 0.5);
      ctx.lineTo(tw * 0.24, -th * 0.18);
      ctx.lineTo(tw * 0.08, th * 0.1);
      ctx.lineTo(-tw * 0.08, th * 0.1);
      ctx.lineTo(-tw * 0.24, -th * 0.18);
      ctx.closePath();
      ctx.fill();
      // red tie
      ctx.fillStyle = '#d7263d';
      ctx.beginPath();
      ctx.moveTo(0, -th * 0.42);
      ctx.lineTo(tw * 0.1, -th * 0.3);
      ctx.lineTo(tw * 0.05, th * 0.12);
      ctx.lineTo(-tw * 0.05, th * 0.12);
      ctx.lineTo(-tw * 0.1, -th * 0.3);
      ctx.closePath();
      ctx.fill();
      // jacket lapel edges
      ctx.strokeStyle = 'rgba(12,18,34,0.5)';
      ctx.lineWidth = Math.max(1, u * 0.006);
      ctx.beginPath();
      ctx.moveTo(0, -th * 0.5);
      ctx.lineTo(tw * 0.24, -th * 0.18);
      ctx.lineTo(tw * 0.08, th * 0.1);
      ctx.moveTo(0, -th * 0.5);
      ctx.lineTo(-tw * 0.24, -th * 0.18);
      ctx.lineTo(-tw * 0.08, th * 0.1);
      ctx.stroke();
      // pocket square
      ctx.fillStyle = '#ffd166';
      roundRectPath(ctx, tw * 0.12, th * 0.1, tw * 0.22, th * 0.05, u * 0.006);
      ctx.fill();
      ctx.restore();

      // neck
      ctx.strokeStyle = '#f2b98a';
      ctx.lineWidth = u * 0.05;
      ctx.beginPath();
      ctx.moveTo(neck.x, neck.y);
      ctx.lineTo(head.x, head.y);
      ctx.stroke();

      // head
      const hdx = head.x - neck.x;
      const hdy = head.y - neck.y;
      const hang = Math.atan2(hdy, hdx) + Math.PI / 2;
      const R = u * 0.064;
      ctx.save();
      ctx.translate(head.x, head.y);
      ctx.rotate(hang);
      // face base
      const hg = ctx.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R * 1.05);
      hg.addColorStop(0, '#ffe6c7');
      hg.addColorStop(0.65, '#ffd0a1');
      hg.addColorStop(1, '#f3b381');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(130,75,30,0.4)';
      ctx.lineWidth = Math.max(1, u * 0.008);
      ctx.stroke();
      // balding boss: side hair + shiny crown
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.clip();
      ctx.fillStyle = '#3b2a20';
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(sx * R * 0.94, -R * 0.08, R * 0.3, R * 0.64, 0, 0, TAU);
        ctx.fill();
      }
      // crown shine
      ctx.fillStyle = 'rgba(255,255,255,0.38)';
      ctx.beginPath();
      ctx.ellipse(-R * 0.22, -R * 0.52, R * 0.3, R * 0.15, -0.5, 0, TAU);
      ctx.fill();
      ctx.restore();

      const isDizzy = dizzy > 0 && mode !== 'drag';
      const isScared = mode === 'fly';
      const blink = !isDizzy && !isScared && t % 3.6 < 0.11;
      // eyes
      const ey = -R * 0.05;
      const ex = R * 0.34;
      if (isDizzy) {
        ctx.strokeStyle = '#3a2416';
        ctx.lineWidth = R * 0.11;
        ctx.lineCap = 'round';
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sx * ex - R * 0.13, ey - R * 0.13);
          ctx.lineTo(sx * ex + R * 0.13, ey + R * 0.13);
          ctx.moveTo(sx * ex + R * 0.13, ey - R * 0.13);
          ctx.lineTo(sx * ex - R * 0.13, ey + R * 0.13);
          ctx.stroke();
        }
      } else if (blink) {
        ctx.strokeStyle = '#3a2416';
        ctx.lineWidth = R * 0.1;
        ctx.lineCap = 'round';
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sx * ex - R * 0.12, ey);
          ctx.lineTo(sx * ex + R * 0.12, ey);
          ctx.stroke();
        }
      } else if (isScared) {
        for (const sx of [-1, 1]) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(sx * ex, ey, R * 0.19, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#2a1a10';
          ctx.beginPath();
          ctx.arc(sx * ex, ey, R * 0.085, 0, TAU);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#2f1d12';
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(sx * ex, ey, R * 0.115, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        for (const sx of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(sx * ex - R * 0.04, ey - R * 0.045, R * 0.04, 0, TAU);
          ctx.fill();
        }
      }
      // eyebrows
      ctx.strokeStyle = '#3b2a20';
      ctx.lineWidth = R * 0.085;
      ctx.lineCap = 'round';
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sx * ex - R * 0.14, ey - R * 0.3 - (isScared ? R * 0.08 : 0));
        ctx.lineTo(sx * ex + R * 0.14, ey - R * 0.33 + (isScared ? R * 0.08 : 0));
        ctx.stroke();
      }
      // boss glasses
      ctx.strokeStyle = '#14151c';
      ctx.lineWidth = Math.max(1.1, R * 0.07);
      ctx.lineCap = 'round';
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(sx * ex, ey, R * 0.29, 0, TAU);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-ex + R * 0.29, ey);
      ctx.lineTo(ex - R * 0.29, ey);
      ctx.moveTo(-ex - R * 0.29, ey);
      ctx.lineTo(-ex - R * 0.6, ey - R * 0.08);
      ctx.moveTo(ex + R * 0.29, ey);
      ctx.lineTo(ex + R * 0.6, ey - R * 0.08);
      ctx.stroke();
      // moustache
      ctx.strokeStyle = '#3b2a20';
      ctx.lineWidth = R * 0.095;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-R * 0.27, R * 0.3);
      ctx.quadraticCurveTo(0, R * 0.21, R * 0.27, R * 0.3);
      ctx.stroke();
      // blush
      ctx.fillStyle = 'rgba(255,110,90,0.32)';
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(sx * R * 0.58, R * 0.24, R * 0.16, R * 0.1, 0, 0, TAU);
        ctx.fill();
      }
      // mouth
      ctx.strokeStyle = '#7a2d1a';
      ctx.lineWidth = R * 0.09;
      ctx.lineCap = 'round';
      if (isDizzy || isScared) {
        ctx.fillStyle = '#7a2d1a';
        ctx.beginPath();
        ctx.ellipse(0, R * 0.42, R * 0.17, R * 0.2, 0, 0, TAU);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, R * 0.24, R * 0.34, 0.18 * Math.PI, 0.82 * Math.PI);
        ctx.stroke();
      }
      ctx.restore();

      // dizzy stars orbiting above the head
      if (dizzy > 0) {
        for (let i = 0; i < 3; i++) {
          const a = t * 4.5 + (i / 3) * TAU;
          const sx = head.x + Math.cos(a) * u * 0.085;
          const sy = head.y - u * 0.095 + Math.sin(a) * u * 0.028;
          ctx.fillStyle = i % 2 === 0 ? '#ffd60a' : '#ffe873';
          drawStar(sx, sy, u * 0.022, a);
          ctx.fill();
        }
      }
    }

    function drawArena(w: number, h: number, dark: boolean) {
      const page = ctx.createLinearGradient(0, 0, 0, h);
      if (dark) {
        page.addColorStop(0, '#150f0b');
        page.addColorStop(1, '#221710');
      } else {
        page.addColorStop(0, '#fff5e6');
        page.addColorStop(1, '#ffe8cc');
      }
      ctx.fillStyle = page;
      ctx.fillRect(0, 0, w, h);

      // room wall
      const wall = ctx.createLinearGradient(0, top, 0, groundY);
      if (dark) {
        wall.addColorStop(0, '#2a2036');
        wall.addColorStop(0.65, '#35283a');
        wall.addColorStop(1, '#3d2e3a');
      } else {
        wall.addColorStop(0, '#fff1dc');
        wall.addColorStop(0.65, '#ffe9cf');
        wall.addColorStop(1, '#ffdfc0');
      }
      ctx.fillStyle = wall;
      ctx.fillRect(left, top, right - left, groundY - top);

      // playful wallpaper dots
      const step = clamp(base * 0.16, 44, 80);
      ctx.fillStyle = dark ? 'rgba(255,190,110,0.09)' : 'rgba(255,160,70,0.22)';
      for (let ry = top + step * 0.5, r = 0; ry < groundY - step * 0.2; ry += step * 0.86, r++) {
        for (let rx = left + (r % 2 === 0 ? step * 0.5 : step); rx < right; rx += step) {
          ctx.beginPath();
          ctx.arc(rx, ry, clamp(base * 0.011, 3, 6), 0, TAU);
          ctx.fill();
        }
      }
      // sun glow from the left
      const gl = ctx.createRadialGradient(left + (right - left) * 0.25, top + (groundY - top) * 0.25, 0, left + (right - left) * 0.25, top + (groundY - top) * 0.25, Math.max(w, h) * 0.6);
      gl.addColorStop(0, dark ? 'rgba(255,180,80,0.12)' : 'rgba(255,255,255,0.65)');
      gl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(left, top, right - left, groundY - top);

      // floor
      const floorH = h - groundY;
      const fg = ctx.createLinearGradient(0, groundY, 0, h);
      if (dark) {
        fg.addColorStop(0, '#5a3d24');
        fg.addColorStop(0.25, '#452e1b');
        fg.addColorStop(1, '#2a1c11');
      } else {
        fg.addColorStop(0, '#eab97e');
        fg.addColorStop(0.3, '#dba364');
        fg.addColorStop(1, '#bd864a');
      }
      ctx.fillStyle = fg;
      ctx.fillRect(left, groundY, right - left, floorH);
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.28)' : 'rgba(110,65,25,0.22)';
      ctx.lineWidth = 1;
      for (let y = groundY + floorH * 0.34; y < h; y += floorH * 0.34) {
        ctx.beginPath();
        ctx.moveTo(left, Math.round(y) + 0.5);
        ctx.lineTo(right, Math.round(y) + 0.5);
        ctx.stroke();
      }
      // baseboard
      ctx.fillStyle = dark ? 'rgba(255,210,140,0.22)' : 'rgba(255,255,255,0.75)';
      ctx.fillRect(left, groundY - 2, right - left, 4);
      ctx.fillStyle = dark ? 'rgba(0,0,0,0.4)' : 'rgba(120,70,25,0.28)';
      ctx.fillRect(left, groundY + 2, right - left, 3);

      // room frame
      ctx.strokeStyle = dark ? 'rgba(255,210,150,0.22)' : 'rgba(140,90,40,0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(left, top);
      ctx.lineTo(left, groundY);
      ctx.lineTo(right, groundY);
      ctx.lineTo(right, top);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(left, top);
      ctx.lineTo(right, top);
      ctx.stroke();
    }

    function drawChip(pal: ReturnType<typeof api.palette>) {
      const hover = hitChip(pointer.hoverX, pointer.hoverY);
      ctx.save();
      roundRectPath(ctx, chipX, chipY, chipW, chipH, chipH / 2);
      ctx.fillStyle = pal.dark ? (hover ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)') : hover ? 'rgba(255,255,255,0.98)' : 'rgba(255,255,255,0.76)';
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.2)' : 'rgba(90,60,25,0.2)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = pal.text;
      ctx.font = `700 ${chipFs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Reset', chipX + chipW / 2, chipY + chipH / 2 + 1);
      ctx.restore();
    }

    function draw(t: number) {
      const w = layoutW;
      const h = layoutH;
      if (w <= 0 || h <= 0) return;
      const pal = api.palette();
      const dark = pal.dark;
      const u = base;

      drawArena(w, h, dark);

      const sh = api.reducedMotion ? 0 : shake;
      ctx.save();
      if (sh > 0.05) ctx.translate(rand(-sh, sh) * 0.6, rand(-sh, sh) * 0.6);

      // pulsing invite ring around the ragdoll when idle
      if (mode === 'idle' && pts.length) {
        const tp = torsoPos();
        const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);
        ctx.save();
        ctx.strokeStyle = hexToRgba('#ffb340', 0.35 + pulse * 0.4);
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.lineDashOffset = -t * 22;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, u * (0.22 + pulse * 0.02), 0, TAU);
        ctx.stroke();
        ctx.restore();
        // "Drag me!" pill
        const fs = clamp(u * 0.042, 11, 16);
        const label = 'Drag me!';
        ctx.font = `800 ${fs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
        const tw = ctx.measureText(label).width + fs * 1.6;
        const ph = fs * 2.0;
        const px = clamp(tp.x, tw / 2 + left + 6, right - tw / 2 - 6);
        const py = clamp(pts[0].y - u * 0.15 - pulse * 3, top + ph, groundY - ph);
        roundRectPath(ctx, px - tw / 2, py - ph / 2, tw, ph, ph / 2);
        ctx.fillStyle = dark ? hexToRgba('#ff9f0a', 0.9) : '#ff9f0a';
        ctx.fill();
        ctx.fillStyle = '#2a1400';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, px, py + 1);
      }

      drawRagdoll(t, dark);

      // aim arrow while dragging
      if (mode === 'drag' && pts.length) {
        const tp = torsoPos();
        const sp = Math.hypot(dragVX, dragVY);
        if (sp > base * 0.25) {
          const nx = dragVX / sp;
          const ny = dragVY / sp;
          const len = clamp(sp / (base * 4.0), 0.12, 1) * base * 0.44;
          const sx = tp.x + nx * u * 0.19;
          const sy = tp.y + ny * u * 0.19;
          const ex = sx + nx * len;
          const ey = sy + ny * len;
          ctx.save();
          ctx.setLineDash([7, 7]);
          ctx.lineDashOffset = -t * 46;
          ctx.strokeStyle = hexToRgba('#ffd60a', 0.95);
          ctx.lineWidth = Math.max(3, u * 0.011);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#ffd60a';
          ctx.beginPath();
          ctx.moveTo(ex + nx * u * 0.06, ey + ny * u * 0.06);
          ctx.lineTo(ex - ny * u * 0.038 - nx * u * 0.012, ey + nx * u * 0.038 - ny * u * 0.012);
          ctx.lineTo(ex + ny * u * 0.038 - nx * u * 0.012, ey - nx * u * 0.038 - ny * u * 0.012);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      particles.draw(ctx);
      ctx.globalAlpha = 1;

      // floating bonk labels
      for (const f of floats) {
        const k = clamp(f.t / 0.9, 0, 1);
        const fs = f.big ? clamp(u * 0.085, 20, 42) : clamp(u * 0.052, 13, 24);
        ctx.save();
        ctx.globalAlpha = 1 - k * k;
        ctx.font = `900 ${fs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const yy = f.y - easeOutCubic(k) * u * 0.13;
        ctx.lineWidth = Math.max(3, fs * 0.16);
        ctx.strokeStyle = 'rgba(50,24,0,0.85)';
        ctx.lineJoin = 'round';
        ctx.strokeText(f.text, f.x, yy);
        ctx.fillStyle = f.big ? '#ffd60a' : '#fff3d0';
        ctx.fillText(f.text, f.x, yy);
        ctx.restore();
      }

      ctx.restore();

      const vig = ctx.createRadialGradient(w / 2, h / 2, base * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, dark ? 'rgba(0,0,0,0.4)' : 'rgba(130,80,30,0.12)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      drawChip(pal);
    }

    api.onFrame((dt, t) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      if (api.keys.consume('KeyR')) respawn();
      update(dt, t);
      draw(t);
    });

    api.hint('Grab the ragdoll, drag back and release to fling it — tap far away to make it jump');
    api.setProgress(null);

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

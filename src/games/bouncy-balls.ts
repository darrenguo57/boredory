import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, randInt, pick, TAU, hexToRgba, roundRectPath, easeOutCubic } from '../lib/math';
import { Particles } from '../lib/particles';
import { collideCircles } from '../lib/physics';

const MAX_BALLS = 40;
const COLORS = ['#ff4d6d', '#ff9f0a', '#ffd60a', '#34c759', '#2fd5c8', '#0a84ff', '#5e5ce6', '#bf5af2', '#ff375f', '#64d2ff'];

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const particles = new Particles(220);

    interface Ball {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      color: string;
      color2: string;
      pattern: number;
      rot: number;
      spin: number;
      born: number;
      grabbed: boolean;
      squash: number;
    }

    let layoutW = 0;
    let layoutH = 0;
    let left = 0;
    let right = 0;
    let top = 0;
    let bottom = 0;
    let base = 0;
    let chipX = 0;
    let chipY = 0;
    let chipW = 0;
    let chipH = 0;
    let chipFs = 13;

    let balls: Ball[] = [];
    let grab: Ball | null = null;
    let grabOffX = 0;
    let grabOffY = 0;
    let grabVX = 0;
    let grabVY = 0;
    let grabMoved = false;
    let lastPtrX = 0;
    let lastPtrY = 0;
    let lastMoveT = 0;
    let lastBounceSfx = -1;
    let pendingImpact = 0;
    let pendingR = 20;
    let best = storage.get<number>('bouncy-balls:best', 0);

    function layout(w: number, h: number) {
      const oldW = layoutW;
      const oldH = layoutH;
      layoutW = w;
      layoutH = h;
      base = Math.min(w, h);
      const pad = clamp(base * 0.045, 10, 26);
      left = pad;
      right = w - pad;
      top = pad * 0.7;
      bottom = h - pad;
      if (oldW > 0 && oldH > 0 && (oldW !== w || oldH !== h)) {
        const sx = w / oldW;
        const sy = h / oldH;
        for (const b of balls) {
          b.x *= sx;
          b.y *= sy;
          b.vx *= sx;
          b.vy *= sy;
        }
      }
      chipFs = clamp(base * 0.042, 11, 15);
      chipW = chipFs * 4.2;
      chipH = chipFs * 2.1;
      chipX = w - pad - chipW;
      chipY = pad * 0.7;
    }

    function updateScore() {
      if (balls.length > best) best = storage.best('bouncy-balls:best', balls.length);
      api.setScore('Balls', balls.length, best > 0 ? best : undefined);
    }

    function popBurst(b: Ball, loud = true) {
      particles.burst(b.x, b.y, {
        count: api.reducedMotion ? 6 : 12,
        colors: [b.color, b.color2, '#ffffff'],
        speed: base * 0.42,
        life: 0.55,
        size: clamp(b.r * 0.26, 2.4, 6),
        gravity: base * 1.1,
        drag: 0.95,
      });
      if (loud) audio.play('pop', { pitch: 0.85 + rand(0, 0.45), gain: 0.15 });
    }

    function dropBall(x: number, y: number, vx: number, vy: number): Ball {
      const r = clamp(base * rand(0.034, 0.068), 10, 38);
      const color = pick(COLORS);
      let color2 = pick(COLORS);
      if (color2 === color) color2 = '#ffffff';
      const b: Ball = {
        x: clamp(x, left + r, right - r),
        y: clamp(y, top + r, bottom - r),
        vx,
        vy,
        r,
        color,
        color2,
        pattern: randInt(0, 3),
        rot: rand(0, TAU),
        spin: rand(-2, 2),
        born: 0,
        grabbed: false,
        squash: 0,
      };
      balls.push(b);
      while (balls.length > MAX_BALLS) {
        const old = balls.shift();
        if (old) {
          if (grab === old) grab = null;
          popBurst(old, false);
          audio.play('pop', { pitch: 0.7 + rand(0, 0.3), gain: 0.1 });
        }
      }
      // arrival ring
      const n = api.reducedMotion ? 3 : 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-0.2, 0.2);
        particles.spawn({
          x: b.x + Math.cos(a) * b.r * 0.6,
          y: b.y + Math.sin(a) * b.r * 0.6,
          vx: Math.cos(a) * base * 0.14,
          vy: Math.sin(a) * base * 0.14,
          max: rand(0.25, 0.42),
          size: clamp(b.r * 0.2, 2, 5),
          color: i % 2 === 0 ? b.color : '#ffffff',
          drag: 0.9,
          shape: 'circle',
        });
      }
      audio.play('pop', { pitch: clamp(0.75 + (32 - r) / 60, 0.7, 1.35), gain: 0.17 });
      updateScore();
      return b;
    }

    function clearAll() {
      if (!balls.length) {
        audio.play('click', { pitch: 0.9, gain: 0.08 });
        return;
      }
      for (const b of balls) popBurst(b, false);
      balls = [];
      grab = null;
      audio.play('whoosh', { pitch: 1.1, gain: 0.12 });
      updateScore();
      api.hint('All clear — tap anywhere to drop a fresh bouncy ball');
    }

    function hitChip(x: number, y: number) {
      return x >= chipX && x <= chipX + chipW && y >= chipY && y <= chipY + chipH;
    }

    pointer.onDown = (p) => {
      if (layoutW <= 0) return;
      if (hitChip(p.x, p.y)) {
        clearAll();
        return;
      }
      let hit: Ball | null = null;
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        if (Math.hypot(p.x - b.x, p.y - b.y) <= b.r + Math.min(8, b.r * 0.35)) {
          hit = b;
          break;
        }
      }
      lastPtrX = p.x;
      lastPtrY = p.y;
      lastMoveT = performance.now();
      grabMoved = false;
      grabVX = 0;
      grabVY = 0;
      if (hit) {
        grab = hit;
        hit.grabbed = true;
        grabOffX = hit.x - p.x;
        grabOffY = hit.y - p.y;
        audio.play('click', { pitch: 0.9 + hit.r / 90, gain: 0.07 });
      } else {
        const nb = dropBall(p.x, p.y, rand(-45, 45), rand(-30, 25));
        grab = nb;
        nb.grabbed = true;
        grabOffX = 0;
        grabOffY = 0;
      }
    };

    pointer.onMove = (p) => {
      if (!grab) return;
      const now = performance.now();
      const dtm = clamp((now - lastMoveT) / 1000, 0.006, 0.05);
      lastMoveT = now;
      const nvx = clamp((p.x - lastPtrX) / dtm, -2200, 2200);
      const nvy = clamp((p.y - lastPtrY) / dtm, -2200, 2200);
      if (Math.hypot(p.x - lastPtrX, p.y - lastPtrY) > 0.5) grabMoved = true;
      grabVX = lerp(grabVX, nvx, 0.65);
      grabVY = lerp(grabVY, nvy, 0.65);
      lastPtrX = p.x;
      lastPtrY = p.y;
      grab.x = clamp(p.x + grabOffX, left + grab.r, right - grab.r);
      grab.y = clamp(p.y + grabOffY, top + grab.r, bottom - grab.r);
      grab.vx = grabVX;
      grab.vy = grabVY;
    };

    pointer.onUp = () => {
      if (!grab) return;
      const b = grab;
      b.grabbed = false;
      if (grabMoved) {
        const age = Math.max(0, (performance.now() - lastMoveT) / 1000);
        const k = Math.exp(-age / 0.06);
        b.vx = clamp(grabVX * k, -2000, 2000);
        b.vy = clamp(grabVY * k, -2000, 2000);
        if (Math.hypot(b.vx, b.vy) > 650) audio.play('whoosh', { pitch: 0.9 + rand(0, 0.3), gain: 0.09 });
      }
      grab = null;
      grabMoved = false;
    };

    function puff(b: Ball) {
      const n = api.reducedMotion ? 1 : 3;
      for (let i = 0; i < n; i++) {
        particles.spawn({
          x: b.x + rand(-b.r * 0.5, b.r * 0.5),
          y: bottom - 2,
          vx: rand(-base * 0.16, base * 0.16),
          vy: rand(-base * 0.2, -base * 0.05),
          max: rand(0.25, 0.45),
          size: rand(2, 3.6),
          color: hexToRgba(b.color, 0.85),
          gravity: base * 0.6,
          drag: 0.93,
          shape: 'circle',
        });
      }
    }

    function update(dt: number, t: number) {
      const g = clamp(base * 3.4, 900, 2100);
      const steps = Math.max(1, Math.min(6, Math.ceil(dt / 0.008)));
      const h = dt / steps;
      pendingImpact = 0;
      for (let s = 0; s < steps; s++) {
        for (const b of balls) {
          if (b.grabbed) {
            b.x = clamp(b.x, left + b.r, right - b.r);
            b.y = clamp(b.y, top + b.r, bottom - b.r);
            continue;
          }
          b.vy += g * h;
          b.vx *= Math.exp(-0.06 * h);
          b.x += b.vx * h;
          b.y += b.vy * h;
          let impact = 0;
          if (b.x - b.r < left) {
            b.x = left + b.r;
            if (b.vx < 0) {
              impact = Math.max(impact, -b.vx);
              b.vx = -b.vx * 0.8;
            }
          } else if (b.x + b.r > right) {
            b.x = right - b.r;
            if (b.vx > 0) {
              impact = Math.max(impact, b.vx);
              b.vx = -b.vx * 0.8;
            }
          }
          if (b.y - b.r < top) {
            b.y = top + b.r;
            if (b.vy < 0) b.vy = -b.vy * 0.72;
          }
          if (b.y + b.r > bottom) {
            b.y = bottom - b.r;
            if (b.vy > 0) {
              impact = Math.max(impact, b.vy);
              if (b.vy > 110) {
                b.vy = -b.vy * 0.8;
                b.vx *= 0.985;
                b.squash = 1;
              } else {
                b.vy = 0;
                b.vx *= Math.exp(-1.8 * h);
              }
            }
          }
          if (impact > 150) {
            if (impact > pendingImpact) {
              pendingImpact = impact;
              pendingR = b.r;
            }
            if (impact > 420) puff(b);
          }
          b.spin = lerp(b.spin, b.vx / Math.max(8, b.r), clamp(h * 3, 0, 1));
          b.rot += b.spin * h;
        }
        // ball to ball collisions
        for (let i = 0; i < balls.length; i++) {
          const a = balls[i];
          for (let j = i + 1; j < balls.length; j++) {
            const b = balls[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const min = a.r + b.r;
            if (dx * dx + dy * dy >= min * min) continue;
            const rv = Math.hypot(b.vx - a.vx, b.vy - a.vy);
            const hit = collideCircles(a, b, a.grabbed || b.grabbed ? 0.55 : 0.93);
            if (hit && rv > 200) {
              const imp = rv * 0.62;
              if (imp > pendingImpact) {
                pendingImpact = imp;
                pendingR = Math.min(a.r, b.r);
              }
              if (rv > 650 && !api.reducedMotion && particles.list.length < 180) {
                const mx = a.x + dx * (a.r / min);
                const my = a.y + dy * (a.r / min);
                particles.spawn({
                  x: mx,
                  y: my,
                  vx: rand(-90, 90),
                  vy: rand(-90, 90),
                  max: rand(0.2, 0.38),
                  size: rand(2, 3.6),
                  color: '#ffffff',
                  drag: 0.9,
                  shape: 'spark',
                });
              }
            }
          }
        }
      }

      for (const b of balls) {
        if (b.born < 1) b.born = Math.min(1, b.born + dt / 0.2);
        if (b.squash > 0) b.squash = Math.max(0, b.squash - dt * 6.5);
      }

      if (pendingImpact > 150 && t - lastBounceSfx > 0.04) {
        lastBounceSfx = t;
        const pitch = clamp(0.62 + pendingImpact / 2600 + (30 - pendingR) / 90, 0.55, 1.9);
        const gain = clamp(0.03 + pendingImpact / 3600, 0.03, 0.12);
        audio.play('tick', { pitch, gain });
        if (pendingImpact > 700) audio.play('boing', { pitch: 0.85 + rand(0, 0.35), gain: 0.05 });
      }

      particles.update(dt);
    }

    function drawBall(b: Ball, dark: boolean) {
      const R0 = b.r;
      const scale = 0.55 + 0.45 * easeOutCubic(clamp(b.born, 0, 1));
      const sq = b.squash;
      const sx = 1 + sq * 0.15;
      const sy = 1 - sq * 0.2;
      const distToFloor = bottom - (b.y + R0);
      if (distToFloor < 170) {
        const k = clamp(1 - distToFloor / 170, 0, 1);
        ctx.fillStyle = dark ? `rgba(0,0,0,${0.34 * k})` : `rgba(50,60,130,${0.2 * k})`;
        ctx.beginPath();
        ctx.ellipse(b.x, bottom + 1, R0 * (0.72 + 0.28 * k), R0 * 0.2 * (0.55 + 0.45 * k), 0, 0, TAU);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(sx * scale, sy * scale);
      // body
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, R0, 0, TAU);
      ctx.clip();
      ctx.fillStyle = b.color;
      ctx.fillRect(-R0, -R0, R0 * 2, R0 * 2);
      ctx.save();
      ctx.rotate(b.rot);
      if (b.pattern === 1) {
        ctx.fillStyle = hexToRgba(b.color2, 0.85);
        ctx.rotate(0.5);
        for (let k = -1; k <= 1; k++) ctx.fillRect(-R0 * 1.3, k * R0 * 0.64 - R0 * 0.15, R0 * 2.6, R0 * 0.3);
      } else if (b.pattern === 2) {
        ctx.fillStyle = hexToRgba(b.color2, 0.9);
        const dr = R0 * 0.19;
        for (let k = 0; k < 6; k++) {
          const a = k * 1.047 + 0.3;
          const d = k === 0 ? 0 : R0 * 0.6;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * d, Math.sin(a) * d, dr, 0, TAU);
          ctx.fill();
        }
      } else if (b.pattern === 3) {
        ctx.fillStyle = hexToRgba(b.color2, 0.88);
        ctx.beginPath();
        ctx.arc(0, 0, R0, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        ctx.beginPath();
        ctx.arc(0, 0, R0 * 0.3, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      // shading
      const shd = ctx.createRadialGradient(-R0 * 0.35, -R0 * 0.42, R0 * 0.08, 0, 0, R0);
      shd.addColorStop(0, 'rgba(255,255,255,0.8)');
      shd.addColorStop(0.32, 'rgba(255,255,255,0.22)');
      shd.addColorStop(0.62, 'rgba(255,255,255,0)');
      shd.addColorStop(0.85, 'rgba(0,0,0,0.16)');
      shd.addColorStop(1, 'rgba(0,0,0,0.36)');
      ctx.fillStyle = shd;
      ctx.beginPath();
      ctx.arc(0, 0, R0, 0, TAU);
      ctx.fill();
      const bl = ctx.createRadialGradient(0, R0 * 0.74, R0 * 0.05, 0, R0 * 0.74, R0 * 0.62);
      bl.addColorStop(0, 'rgba(255,255,255,0.3)');
      bl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = bl;
      ctx.beginPath();
      ctx.arc(0, 0, R0, 0, TAU);
      ctx.fill();
      ctx.restore();
      // rim + specular
      ctx.strokeStyle = 'rgba(0,0,0,0.24)';
      ctx.lineWidth = Math.max(1.2, R0 * 0.05);
      ctx.beginPath();
      ctx.arc(0, 0, R0 - ctx.lineWidth * 0.4, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.ellipse(-R0 * 0.36, -R0 * 0.42, R0 * 0.26, R0 * 0.15, -0.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(-R0 * 0.54, -R0 * 0.1, R0 * 0.06, 0, TAU);
      ctx.fill();
      if (b.grabbed) {
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = Math.max(1.5, R0 * 0.055);
        ctx.beginPath();
        ctx.arc(0, 0, R0 + R0 * 0.13, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawChip(pal: ReturnType<typeof api.palette>) {
      const hover = hitChip(pointer.hoverX, pointer.hoverY);
      ctx.save();
      roundRectPath(ctx, chipX, chipY, chipW, chipH, chipH / 2);
      ctx.fillStyle = pal.dark ? (hover ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)') : hover ? 'rgba(255,255,255,0.98)' : 'rgba(255,255,255,0.74)';
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.2)' : 'rgba(40,50,100,0.16)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = pal.text;
      ctx.font = `700 ${chipFs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Clear', chipX + chipW / 2, chipY + chipH / 2 + 1);
      ctx.restore();
    }

    function draw(t: number) {
      const w = layoutW;
      const h = layoutH;
      const pal = api.palette();
      const dark = pal.dark;
      const rad = clamp(base * 0.05, 10, 24);

      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (dark) {
        bg.addColorStop(0, '#0c1026');
        bg.addColorStop(0.6, '#141a3c');
        bg.addColorStop(1, '#1b1740');
      } else {
        bg.addColorStop(0, '#fff8ee');
        bg.addColorStop(0.6, '#eef2ff');
        bg.addColorStop(1, '#e3e9fb');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const spot = ctx.createRadialGradient(w * 0.5, top, 0, w * 0.5, top, Math.max(w, h) * 0.85);
      spot.addColorStop(0, dark ? 'rgba(120,150,255,0.16)' : 'rgba(255,255,255,0.8)');
      spot.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, w, h);

      // arena
      ctx.save();
      roundRectPath(ctx, left - 6, top - 6, right - left + 12, bottom - top + 12, rad);
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.5)';
      ctx.fill();
      ctx.save();
      roundRectPath(ctx, left - 6, top - 6, right - left + 12, bottom - top + 12, rad);
      ctx.clip();
      const fh = clamp(base * 0.075, 18, 38);
      const fg = ctx.createLinearGradient(0, bottom - fh, 0, bottom + 8);
      fg.addColorStop(0, dark ? 'rgba(140,170,255,0.04)' : 'rgba(120,140,220,0.05)');
      fg.addColorStop(0.5, dark ? 'rgba(140,170,255,0.16)' : 'rgba(110,130,220,0.18)');
      fg.addColorStop(1, dark ? 'rgba(140,170,255,0.26)' : 'rgba(110,130,220,0.3)');
      ctx.fillStyle = fg;
      ctx.fillRect(left - 8, bottom - fh, right - left + 16, fh + 10);
      const lw = ctx.createLinearGradient(left, 0, left + base * 0.06, 0);
      lw.addColorStop(0, dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.65)');
      lw.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = lw;
      ctx.fillRect(left - 6, top - 6, base * 0.06 + 6, bottom - top + 12);
      const rw = ctx.createLinearGradient(right, 0, right - base * 0.06, 0);
      rw.addColorStop(0, dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.65)');
      rw.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rw;
      ctx.fillRect(right - base * 0.06, top - 6, base * 0.06 + 6, bottom - top + 12);
      ctx.restore();
      // floor + wall lines
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = dark ? 'rgba(190,210,255,0.55)' : 'rgba(255,255,255,0.98)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(left + 2, bottom);
      ctx.lineTo(right - 2, bottom);
      ctx.stroke();
      ctx.strokeStyle = dark ? 'rgba(190,210,255,0.18)' : 'rgba(120,140,220,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(left, top + 4);
      ctx.lineTo(left, bottom);
      ctx.moveTo(right, top + 4);
      ctx.lineTo(right, bottom);
      ctx.moveTo(left, top);
      ctx.lineTo(right, top);
      ctx.stroke();
      ctx.restore();
      roundRectPath(ctx, left - 6, top - 6, right - left + 12, bottom - top + 12, rad);
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.16)' : 'rgba(80,100,180,0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // empty-state invitation
      if (balls.length === 0) {
        const pr = base * (0.085 + 0.012 * Math.sin(t * 2.6));
        const cy0 = h * 0.42;
        ctx.save();
        ctx.globalAlpha = 0.5 + 0.25 * Math.sin(t * 2.6);
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.95)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 9]);
        ctx.lineDashOffset = -t * 14;
        ctx.beginPath();
        ctx.arc(w / 2, cy0, pr, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(w / 2 - pr * 0.3, cy0);
        ctx.lineTo(w / 2 + pr * 0.3, cy0);
        ctx.moveTo(w / 2, cy0 - pr * 0.3);
        ctx.lineTo(w / 2, cy0 + pr * 0.3);
        ctx.stroke();
        ctx.restore();
      }

      for (const b of balls) {
        if (b === grab) continue;
        drawBall(b, dark);
      }
      if (grab) drawBall(grab, dark);

      particles.draw(ctx);
      ctx.globalAlpha = 1;

      const vig = ctx.createRadialGradient(w / 2, h / 2, base * 0.4, w / 2, h / 2, Math.max(w, h) * 0.78);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, dark ? 'rgba(0,0,10,0.45)' : 'rgba(60,60,130,0.12)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      drawChip(pal);
    }

    api.onFrame((dt, t) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      update(dt, t);
      draw(t);
    });

    updateScore();
    api.hint('Tap anywhere to drop a bouncy ball — drag a ball to throw it');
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

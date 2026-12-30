import type { GameApi, GameModule } from './types';
import { clamp, easeOutCubic, lerp, rand, roundRectPath, seeded, TAU } from '../lib/math';
import { Particles } from '../lib/particles';

type PlatType = 'normal' | 'spiky' | 'crumbly' | 'mover' | 'saw';

interface Plat {
  x: number;
  y: number;
  w: number;
  type: PlatType;
  vx: number;
  broken: boolean;
  breakT: number;
  alpha: number;
  seed: number;
  sawT: number;
  shake: number;
}

interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  on: Plat | null;
  squash: number;
  face: number;
}

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;

    let w = 0;
    let h = 0;
    let SW = 0;
    let shaftL = 0;
    let shaftR = 0;
    let floorH = 0;
    let ceilingY = 0;
    let toothH = 0;
    let killY = 0;
    let pr = 12;
    let pt = 12;
    let G = 2000;
    let term = 500;
    let moveSpeed = 300;
    let startCx = 0;

    let plats: Plat[] = [];
    let player: Player = { x: 0, y: 0, vx: 0, vy: 0, r: 12, on: null, squash: 0, face: 1 };
    let camY = 0;
    let floors = 0;
    let best = storage.get<number>('ninety-nine-floor:best', 0);
    let dead = false;
    let deathT = 0;
    let deathKind = '';
    let newBest = false;
    let shake = 0;
    let time = 0;
    let prevCx = 0;
    let nextSpawnY = 0;
    let spawnedCount = 0;
    /** how many risky (hazard) platforms were placed in a row — capped so a safe step always exists */
    let riskStreak = 0;
    let dustT = 0;
    let wallRnd = seeded(2024);
    let wallSpecks: { x: number; y: number; r: number; a: number }[] = [];
    const parts = new Particles(320);

    /* ------------------------------- layout ------------------------------- */
    function applyLayout(nw: number, nh: number) {
      w = nw;
      h = nh;
      SW = Math.min(w, h * 0.74);
      shaftL = (w - SW) / 2;
      shaftR = shaftL + SW;
      floorH = h * 0.16;
      ceilingY = h * 0.07;
      toothH = h * 0.022;
      killY = ceilingY + toothH;
      pr = clamp(SW * 0.045, 8, 24);
      pt = clamp(Math.min(w, h) * 0.03, 7, 16);
      G = 5.4 * h;
      term = 1.0 * h;
      moveSpeed = SW * 1.05;
      wallRnd = seeded(2024);
      wallSpecks = [];
      for (let i = 0; i < 30; i++) wallSpecks.push({ x: wallRnd(), y: wallRnd(), r: 0.6 + wallRnd() * 1.6, a: 0.05 + wallRnd() * 0.08 });
    }

    function sawR() {
      return pt * 1.05;
    }

    function sawPos(p: Plat) {
      return { x: p.x + Math.sin(p.sawT) * (p.w * 0.24), y: p.y - sawR() * 0.15, r: sawR() };
    }

    function updateScore(force = false) {
      if (force) lastFloors = -1;
      if (floors === lastFloors) return;
      lastFloors = floors;
      api.setScore('Floors', floors, best > 0 ? best : undefined);
    }
    let lastFloors = -1;

    /* ------------------------------ generation ---------------------------- */
    function spawnOne() {
      const y = nextSpawnY;
      const idx = spawnedCount++;
      let type: PlatType = 'normal';
      let pw = 0;
      let cx = 0;
      if (idx === 0) {
        pw = 0.5 * SW;
        cx = startCx + 0.1 * SW;
      } else if (idx === 1) {
        pw = 0.52 * SW;
        cx = shaftR - pw / 2 - 0.025 * SW;
      } else {
        const f = Math.min(1, y / (floorH * 70));
        const r = Math.random();
        // never stack more than two hazard platforms in a row, otherwise the
        // shaft can become a dead drop ("the stairs just stop appearing")
        const forcedSafe = riskStreak >= 2;
        if (!forcedSafe) {
          if (r < 0.08 + 0.05 * f) type = 'spiky';
          else if (r < 0.2 + 0.07 * f) type = 'crumbly';
          else if (r < 0.33 + 0.07 * f) type = 'mover';
          else if (r < 0.44 + 0.08 * f) type = 'saw';
        }
        riskStreak = type === 'normal' ? 0 : riskStreak + 1;
        pw = (type === 'saw' ? rand(0.42, 0.54) : rand(0.31, 0.48)) * SW;
        // a guaranteed safe ledge is a little wider so it is easy to land on
        if (forcedSafe) pw = rand(0.42, 0.54) * SW;
        const minCx = shaftL + pw / 2 + 0.025 * SW;
        const maxCx = shaftR - pw / 2 - 0.025 * SW;
        cx = clamp(prevCx + rand(-0.36, 0.36) * SW, minCx, maxCx);
      }
      const gap = idx === 0 ? 0.22 * h : idx === 1 ? 0.21 * h : rand(0.19, 0.245) * h;
      nextSpawnY = y + gap;
      prevCx = cx;
      plats.push({
        x: cx,
        y,
        w: pw,
        type,
        vx: type === 'mover' ? (Math.random() < 0.5 ? -1 : 1) * rand(0.1, 0.17) * SW : 0,
        broken: false,
        breakT: -1,
        alpha: 1,
        seed: Math.random() * 100,
        sawT: Math.random() * TAU,
        shake: 0,
      });
    }

    function resetRun() {
      applyLayout(api.stage.width, api.stage.height);
      camY = 0;
      floors = 0;
      lastMilestone = 0;
      dead = false;
      deathT = 0;
      deathKind = '';
      newBest = false;
      shake = 0;
      dustT = 0;
      parts.clear();
      const startPlat: Plat = {
        x: shaftL + SW / 2,
        y: h * 0.3,
        w: 0.56 * SW,
        type: 'normal',
        vx: 0,
        broken: false,
        breakT: -1,
        alpha: 1,
        seed: 1,
        sawT: 0,
        shake: 0,
      };
      plats = [startPlat];
      startCx = startPlat.x;
      prevCx = startPlat.x;
      spawnedCount = 0;
      riskStreak = 0;
      nextSpawnY = startPlat.y + 0.22 * h;
      player = { x: startPlat.x, y: startPlat.y - pr, vx: 0, vy: 0, r: pr, on: startPlat, squash: 0, face: 1 };
      while (nextSpawnY < camY + h + 0.45 * h) spawnOne();
      updateScore(true);
    }

    /* -------------------------------- death ------------------------------- */
    function die(kind: string) {
      if (dead) return;
      dead = true;
      deathKind = kind;
      deathT = 0;
      shake = api.reducedMotion ? 0 : 1;
      const sy = player.y - camY;
      const cols = ['#7df0b0', '#30d158', '#ffffff', '#ff9f0a'];
      parts.burst(player.x, sy, {
        count: api.reducedMotion ? 10 : 24,
        colors: cols,
        speed: Math.max(180, h * 0.5),
        life: 0.85,
        size: Math.max(3, pr * 0.34),
        gravity: h * 1.8,
        drag: 0.985,
      });
      if (kind === 'crushed') audio.play('thud', { pitch: 0.7, gain: 0.45 });
      else if (kind === 'saw' || kind === 'spikes') audio.play('slice', { pitch: 0.85, gain: 0.32 });
      else audio.play('thud', { pitch: 0.8, gain: 0.3 });
      audio.play('error', { gain: 0.16 });
      if (floors > best) {
        best = floors;
        newBest = true;
        storage.set('ninety-nine-floor:best', best);
      }
      updateScore(true);
      api.hint('Tap, click or press Space to drop again');
    }

    /* -------------------------------- update ------------------------------ */
    let lastMilestone = 0;

    function step(dt: number) {
      time += dt;
      shake = Math.max(0, shake - dt * 3.4);
      parts.update(dt);
      if (dead) {
        deathT += dt;
        return;
      }

      // camera descends continuously, gently accelerating with depth
      const scroll = h * (0.075 + Math.min(0.17, (camY / floorH) * 0.0016));
      camY += scroll * dt;

      while (nextSpawnY < camY + h + 0.45 * h) spawnOne();
      for (let i = plats.length - 1; i >= 0; i--) {
        const p = plats[i];
        if (p.y - camY > h + 0.3 * h) plats.splice(i, 1);
        else if (p.y - camY < -0.35 * h) plats.splice(i, 1);
        else if (p.broken && p.alpha <= 0) plats.splice(i, 1);
      }

      // platform behaviour
      for (const p of plats) {
        p.sawT += dt * 1.9;
        p.shake = Math.max(0, p.shake - dt * 5);
        if (p.type === 'mover' && !p.broken) {
          p.x += p.vx * dt;
          const minCx = shaftL + p.w / 2 + 0.02 * SW;
          const maxCx = shaftR - p.w / 2 - 0.02 * SW;
          if (p.x < minCx) {
            p.x = minCx;
            p.vx = Math.abs(p.vx);
          } else if (p.x > maxCx) {
            p.x = maxCx;
            p.vx = -Math.abs(p.vx);
          }
        }
        if (p.broken) {
          p.alpha = Math.max(0, p.alpha - dt * 2.4);
        } else if (p.type === 'crumbly' && p.breakT >= 0) {
          p.breakT -= dt;
          p.shake = 1;
          if (p.breakT <= 0) {
            p.broken = true;
            p.shake = 0;
            if (player.on === p) player.on = null;
            audio.play('crack', { pitch: 0.85, gain: 0.28 });
            parts.burst(p.x, p.y - camY + pt * 0.5, {
              count: 12,
              colors: ['#ffd98a', '#d99a3a', '#8a5a1c'],
              speed: h * 0.35,
              life: 0.7,
              size: Math.max(3, pt * 0.4),
              gravity: h * 1.9,
              drag: 0.985,
              shape: 'square',
            });
          }
        }
      }

      // steering
      let ax = 0;
      if (keys.left) ax -= 1;
      if (keys.right) ax += 1;
      if (ax === 0 && pointer.isDown) {
        const tx = clamp(pointer.hoverX, shaftL + pr, shaftR - pr);
        const dx = tx - player.x;
        if (Math.abs(dx) > pr * 0.35) ax = clamp(dx / (SW * 0.1), -1, 1);
      }
      player.vx = lerp(player.vx, ax * moveSpeed, 1 - Math.exp(-14 * dt));
      if (Math.abs(ax) > 0.1) player.face = ax > 0 ? 1 : -1;
      player.squash = Math.max(0, player.squash - dt * 5.5);

      // standing on a platform
      if (player.on) {
        const p = player.on;
        if (p.broken) {
          player.on = null;
        } else {
          player.x += p.vx * dt;
          player.y = p.y - pr;
          if (Math.abs(player.x - p.x) > p.w / 2 + pr * 0.25) player.on = null;
        }
      }
      player.x += player.vx * dt;
      player.x = clamp(player.x, shaftL + pr, shaftR - pr);

      // falling
      if (!player.on) {
        player.vy = Math.min(player.vy + G * dt, term);
        const prevBottom = player.y + pr;
        player.y += player.vy * dt;
        const newBottom = player.y + pr;
        for (const p of plats) {
          if (p.broken) continue;
          const withinX = player.x >= p.x - p.w / 2 - pr * 0.22 && player.x <= p.x + p.w / 2 + pr * 0.22;
          if (p.type === 'spiky') {
            if (withinX && newBottom >= p.y - pt * 1.1 && player.y - pr < p.y + pt) {
              die('spikes');
              return;
            }
            continue;
          }
          if (withinX && prevBottom <= p.y + 1.5 && newBottom >= p.y) {
            player.y = p.y - pr;
            player.vy = 0;
            player.on = p;
            player.squash = 1;
            audio.play('thud', { pitch: 1.25 + Math.random() * 0.25, gain: 0.2 });
            parts.burst(player.x, player.y - camY + pr, {
              count: 6,
              colors: ['#d6fff0', '#30d158', '#ffffff'],
              speed: h * 0.28,
              spread: Math.PI * 0.9,
              angle: -Math.PI / 2,
              life: 0.4,
              size: Math.max(2.4, pr * 0.2),
              gravity: h * 0.9,
            });
            if (p.type === 'crumbly' && p.breakT < 0) p.breakT = 0.5;
            break;
          }
        }
        // falling sparkle trail
        if (!player.on && player.vy > h * 0.45) {
          dustT += dt;
          if (dustT > 0.045 && !api.reducedMotion) {
            dustT = 0;
            parts.spawn({
              x: player.x + rand(-pr * 0.5, pr * 0.5),
              y: player.y - camY - pr * 0.4,
              vx: rand(-20, 20),
              vy: -h * 0.25 + rand(-30, 30),
              max: 0.35,
              size: Math.max(1.8, pr * 0.16),
              color: 'rgba(160,255,205,0.75)',
              gravity: 0,
              drag: 0.96,
            });
          }
        }
      }

      // saws & bounds
      for (const p of plats) {
        if (p.type !== 'saw' || p.broken) continue;
        const s = sawPos(p);
        if (Math.hypot(player.x - s.x, player.y - s.y) < pr * 0.82 + s.r * 0.95) {
          die('saw');
          return;
        }
      }
      const sy = player.y - camY;
      if (sy - pr < killY) {
        die('crushed');
        return;
      }
      if (sy - pr > h + pr) {
        die('fell');
        return;
      }

      // depth score
      const f = Math.floor(camY / floorH);
      if (f !== floors) {
        floors = f;
        updateScore();
        if (floors >= lastMilestone + 10) {
          lastMilestone = Math.floor(floors / 10) * 10;
          audio.play('drop', { pitch: 1.2, gain: 0.12 });
        }
      }
    }

    /* --------------------------------- input ------------------------------ */
    pointer.onDown = () => {
      if (dead && deathT > 0.45) resetRun();
    };

    /* --------------------------------- draw ------------------------------- */
    function drawWall(x: number, ww: number) {
      const g = ctx.createLinearGradient(x, 0, x + ww, 0);
      g.addColorStop(0, '#0a1520');
      g.addColorStop(0.5, '#152536');
      g.addColorStop(1, '#0a1520');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, ww, h);
      // brick courses
      const bh = Math.max(12, h * 0.045);
      const off = camY * 0.55;
      ctx.strokeStyle = 'rgba(160,205,235,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const firstRow = Math.floor((off - bh) / bh);
      for (let r = firstRow; r < firstRow + Math.ceil(h / bh) + 3; r++) {
        const y = r * bh - off;
        ctx.moveTo(x, y);
        ctx.lineTo(x + ww, y);
        const step = bh * 2.2;
        for (let bx = (r % 2 ? step / 2 : 0) + x; bx < x + ww; bx += step) {
          ctx.moveTo(bx, y);
          ctx.lineTo(bx, y + bh);
        }
      }
      ctx.stroke();
      // floor markers on the wall every 5 floors
      if (ww > 34) {
        const f0 = Math.max(0, Math.floor(camY / (floorH * 5)) - 1);
        const f1 = Math.ceil((camY + h) / (floorH * 5)) + 1;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const fs = Math.round(clamp(ww * 0.085, 10, 20));
        ctx.font = `800 ${fs}px ${FONT}`;
        for (let f = f0; f <= f1; f++) {
          const y = f * 5 * floorH - camY;
          if (y < -fs) continue;
          ctx.fillStyle = 'rgba(48,209,88,0.5)';
          ctx.fillRect(x + ww - 14, y - 1.5, 12, 3);
          ctx.fillStyle = 'rgba(190,235,215,0.34)';
          ctx.fillText(`${f * 5}`, x + ww * 0.5, y);
        }
      }
      // dust specks
      ctx.fillStyle = '#bfe6ff';
      for (const s of wallSpecks) {
        ctx.globalAlpha = s.a;
        const yy = (((s.y * h - camY * 0.55) % h) + h) % h;
        ctx.beginPath();
        ctx.arc(x + s.x * ww, yy, s.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawCeiling(t: number) {
      const g = ctx.createLinearGradient(0, 0, 0, killY);
      g.addColorStop(0, '#230d12');
      g.addColorStop(0.6, '#5a1a20');
      g.addColorStop(1, '#8e2329');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, killY + 2);
      // crusher teeth
      const tw = Math.max(14, 0.03 * Math.min(w, h) * 1.35);
      const n = Math.ceil(w / tw) + 1;
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      for (let i = 0; i < n; i++) {
        const x0 = i * tw;
        const tg = ctx.createLinearGradient(0, ceilingY - 2, 0, killY);
        tg.addColorStop(0, '#ffb3ab');
        tg.addColorStop(0.45, '#ff5a4a');
        tg.addColorStop(1, '#b3201c');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.moveTo(x0, ceilingY - 2);
        ctx.lineTo(x0 + tw, ceilingY - 2);
        ctx.lineTo(x0 + tw / 2, killY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = `rgba(255,120,105,${0.35 + 0.4 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, ceilingY);
      ctx.lineTo(w, ceilingY);
      ctx.stroke();
    }

    function drawPlatform(p: Plat) {
      const y = p.y - camY;
      if (y < -pt * 4 || y > h + pt * 4) return;
      if (p.broken && p.alpha <= 0) return;
      let cTop = '#eef4fa';
      let cMid = '#aebccb';
      let cBot = '#5f6f82';
      let stroke = '#26323f';
      if (p.type === 'crumbly') {
        cTop = '#ffd98a';
        cMid = '#d99a3a';
        cBot = '#8a5a1c';
        stroke = '#4a2f0e';
      } else if (p.type === 'mover') {
        cTop = '#c9efff';
        cMid = '#5fb6e8';
        cBot = '#2a6f9e';
        stroke = '#143c5a';
      } else if (p.type === 'spiky') {
        cTop = '#d97a6e';
        cMid = '#a13a2e';
        cBot = '#5e1c16';
        stroke = '#2e0c09';
      } else if (p.type === 'saw') {
        cTop = '#dfe6ee';
        cMid = '#93a1b1';
        cBot = '#4c5a6b';
        stroke = '#26313d';
      }
      const jit = p.shake > 0 ? Math.sin(time * 70 + p.seed) * pt * 0.16 * p.shake : 0;
      const x = p.x - p.w / 2 + jit;
      ctx.save();
      ctx.globalAlpha = p.alpha;
      // soft shadow below
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      roundRectPath(ctx, x + pt * 0.3, y + pt * 0.75, p.w, pt, pt * 0.45);
      ctx.fill();
      const g = ctx.createLinearGradient(0, y, 0, y + pt);
      g.addColorStop(0, cTop);
      g.addColorStop(0.45, cMid);
      g.addColorStop(1, cBot);
      roundRectPath(ctx, x, y, p.w, pt, pt * 0.45);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(1.2, pt * 0.14);
      ctx.stroke();
      // top highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(1, pt * 0.1);
      ctx.beginPath();
      ctx.moveTo(x + pt * 0.6, y + pt * 0.22);
      ctx.lineTo(x + p.w - pt * 0.6, y + pt * 0.22);
      ctx.stroke();

      if (p.type === 'crumbly') {
        ctx.strokeStyle = 'rgba(70,40,10,0.75)';
        ctx.lineWidth = Math.max(1.2, pt * 0.13);
        ctx.beginPath();
        const n = Math.max(3, Math.round(p.w / (pt * 2.2)));
        for (let i = 0; i < n; i++) {
          const cx = x + ((i + 0.5) / n) * p.w;
          ctx.moveTo(cx - pt * 0.35, y + pt * 0.12);
          ctx.lineTo(cx, y + pt * 0.5);
          ctx.lineTo(cx + pt * 0.3, y + pt * 0.88);
        }
        ctx.stroke();
        if (p.breakT >= 0) {
          ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.3 * Math.sin(time * 30)})`;
          roundRectPath(ctx, x, y, p.w, pt, pt * 0.45);
          ctx.fill();
        }
      } else if (p.type === 'mover') {
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        const dir = p.vx >= 0 ? 1 : -1;
        const n = Math.max(2, Math.round(p.w / (pt * 2.6)));
        for (let i = 0; i < n; i++) {
          const cx = x + ((i + 0.5) / n) * p.w;
          ctx.beginPath();
          ctx.moveTo(cx - dir * pt * 0.34, y + pt * 0.5);
          ctx.lineTo(cx + dir * pt * 0.3, y + pt * 0.24);
          ctx.lineTo(cx + dir * pt * 0.3, y + pt * 0.76);
          ctx.closePath();
          ctx.fill();
        }
      } else if (p.type === 'spiky') {
        const sh = pt * 1.15;
        const sn = Math.max(4, Math.floor(p.w / (pt * 1.15)));
        const step = p.w / sn;
        for (let i = 0; i < sn; i++) {
          const sx = x + i * step;
          const sg = ctx.createLinearGradient(0, y - sh, 0, y + 2);
          sg.addColorStop(0, '#fff1ef');
          sg.addColorStop(0.5, '#ff6b5e');
          sg.addColorStop(1, '#b01f1a');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.moveTo(sx + step * 0.06, y + 1);
          ctx.lineTo(sx + step * 0.5, y - sh);
          ctx.lineTo(sx + step * 0.94, y + 1);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(110,18,14,0.7)';
          ctx.lineWidth = Math.max(1, pt * 0.09);
          ctx.stroke();
        }
      }
      ctx.restore();

      if (p.type === 'saw' && !p.broken) {
        const s = sawPos(p);
        const sy = s.y - camY;
        const sr = s.r;
        if (sy > -sr * 3 && sy < h + sr * 3) {
          const glow = ctx.createRadialGradient(s.x, sy, sr * 0.3, s.x, sy, sr * 1.9);
          glow.addColorStop(0, 'rgba(255,90,79,0.34)');
          glow.addColorStop(1, 'rgba(255,90,79,0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(s.x, sy, sr * 1.9, 0, TAU);
          ctx.fill();
          ctx.save();
          ctx.translate(s.x, sy);
          ctx.rotate(p.sawT * 3.2);
          ctx.beginPath();
          const teeth = 10;
          for (let i = 0; i < teeth; i++) {
            const a0 = (i / teeth) * TAU;
            const a1 = a0 + TAU / (teeth * 2.4);
            ctx.lineTo(Math.cos(a0) * sr * 0.78, Math.sin(a0) * sr * 0.78);
            ctx.lineTo(Math.cos(a1) * sr * 1.12, Math.sin(a1) * sr * 1.12);
          }
          ctx.closePath();
          const g2 = ctx.createRadialGradient(-sr * 0.3, -sr * 0.3, sr * 0.1, 0, 0, sr * 1.15);
          g2.addColorStop(0, '#ffffff');
          g2.addColorStop(0.5, '#c9d3de');
          g2.addColorStop(1, '#78879a');
          ctx.fillStyle = g2;
          ctx.fill();
          ctx.strokeStyle = '#2e3a48';
          ctx.lineWidth = Math.max(1.2, sr * 0.12);
          ctx.stroke();
          ctx.fillStyle = '#ff453a';
          ctx.beginPath();
          ctx.arc(0, 0, sr * 0.3, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#ffe1de';
          ctx.beginPath();
          ctx.arc(0, 0, sr * 0.12, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    function drawPlayer(t: number) {
      const sx = player.x;
      const sy = player.y - camY;
      const r = pr;
      const sq = player.squash;
      const st = clamp(player.vy / (h * 1.1), 0, 1);
      const sp = Math.hypot(player.vx, player.vy);
      // scarf trail behind the body
      if (sp > moveSpeed * 0.15) {
        const tx = -player.vx / Math.max(1, moveSpeed);
        const ty = -player.vy / Math.max(1, h) * 0.7;
        for (let i = 3; i >= 1; i--) {
          ctx.fillStyle = `rgba(255,159,10,${0.78 - i * 0.17})`;
          ctx.beginPath();
          ctx.arc(sx + tx * r * 1.55 * i, sy - r * 0.05 + ty * r * 1.3 * i + Math.sin(t * 15 + i * 1.3) * r * 0.1, r * (0.36 - i * 0.07), 0, TAU);
          ctx.fill();
        }
      }
      const scaleX = 1 + 0.24 * sq - 0.08 * st;
      const scaleY = 1 - 0.28 * sq + 0.22 * st;
      ctx.save();
      ctx.translate(sx, sy + r * (1 - scaleY));
      ctx.scale(scaleX, scaleY);
      // sprout
      ctx.strokeStyle = '#0f5a28';
      ctx.lineWidth = Math.max(1.4, r * 0.12);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.95);
      ctx.lineTo(0, -r * 1.3);
      ctx.stroke();
      ctx.fillStyle = '#30d158';
      ctx.beginPath();
      ctx.ellipse(-r * 0.2, -r * 1.36, r * 0.22, r * 0.12, -0.6, 0, TAU);
      ctx.ellipse(r * 0.22, -r * 1.42, r * 0.22, r * 0.12, 0.5, 0, TAU);
      ctx.fill();
      // body
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.12);
      g.addColorStop(0, '#e2fff0');
      g.addColorStop(0.4, '#5fe88f');
      g.addColorStop(1, '#1f9a48');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#0f5a28';
      ctx.lineWidth = Math.max(1.5, r * 0.13);
      ctx.stroke();
      // feet
      ctx.fillStyle = '#0e4a22';
      ctx.beginPath();
      ctx.ellipse(-r * 0.4, r * 0.94, r * 0.27, r * 0.16, 0, 0, TAU);
      ctx.ellipse(r * 0.4, r * 0.94, r * 0.27, r * 0.16, 0, 0, TAU);
      ctx.fill();
      // eyes
      const look = player.face * r * 0.14 + clamp(player.vx / Math.max(1, moveSpeed), -1, 1) * r * 0.08;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-r * 0.3 + look, -r * 0.1, r * 0.25, r * 0.29, 0, 0, TAU);
      ctx.ellipse(r * 0.3 + look, -r * 0.1, r * 0.25, r * 0.29, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#10261a';
      ctx.beginPath();
      ctx.arc(-r * 0.24 + look * 1.7, -r * 0.08, r * 0.125, 0, TAU);
      ctx.arc(r * 0.36 + look * 1.7, -r * 0.08, r * 0.125, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(-r * 0.28 + look * 1.7, -r * 0.13, r * 0.045, 0, TAU);
      ctx.arc(r * 0.32 + look * 1.7, -r * 0.13, r * 0.045, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawHud() {
      const ph = clamp(h * 0.07, 22, 32);
      const pad = clamp(h * 0.03, 8, 14);
      const fs = Math.round(ph * 0.44);
      const txt = `BEST ${best}`;
      ctx.font = `800 ${fs}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const pw = ctx.measureText(txt).width + ph * 0.9;
      const px = w - pad - pw;
      const py = killY + pad;
      roundRectPath(ctx, px, py, pw, ph, ph / 2);
      ctx.fillStyle = 'rgba(9,14,24,0.66)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(48,209,88,0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#7bf08e';
      ctx.fillText(txt, px + pw / 2, py + ph / 2 + 1);

      // depth counter big on the right wall in wide layouts, else under the pill
      if (shaftL > 90) {
        const cx = shaftR + shaftL / 2;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = `800 ${Math.round(clamp(shaftL * 0.16, 20, 52))}px ${FONT}`;
        ctx.fillText(`${floors}`, cx, h * 0.3);
        ctx.fillStyle = 'rgba(190,235,215,0.6)';
        ctx.font = `700 ${Math.round(clamp(shaftL * 0.052, 10, 15))}px ${FONT}`;
        ctx.fillText('FLOORS DOWN', cx, h * 0.3 + clamp(shaftL * 0.13, 18, 40));
      }
    }

    function drawOverlay() {
      if (!dead || deathT < 0.2) return;
      const k = easeOutCubic(clamp((deathT - 0.2) / 0.3, 0, 1));
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgba(4,10,16,0.55)';
      ctx.fillRect(0, 0, w, h);
      const bw = Math.min(w * 0.8, 420);
      const bh = Math.min(h * 0.36, 150);
      const bx = (w - bw) / 2;
      const by = (h - bh) / 2;
      roundRectPath(ctx, bx, by, bw, bh, Math.min(20, bh * 0.16));
      ctx.fillStyle = 'rgba(12,22,30,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,90,79,0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const title =
        deathKind === 'crushed' ? 'Crushed!' : deathKind === 'spikes' ? 'Ouch — spikes!' : deathKind === 'saw' ? 'Sliced!' : 'Lost in the dark!';
      ctx.font = `800 ${Math.round(clamp(bh * 0.27, 16, 32))}px ${FONT}`;
      ctx.fillStyle = '#ff8a80';
      ctx.fillText(title, w / 2, by + bh * 0.32);
      ctx.font = `700 ${Math.round(clamp(bh * 0.19, 12, 20))}px ${FONT}`;
      ctx.fillStyle = '#7bf08e';
      ctx.fillText(`${floors} floor${floors === 1 ? '' : 's'} down${newBest ? ' · New best!' : ''}`, w / 2, by + bh * 0.58);
      ctx.font = `600 ${Math.round(clamp(bh * 0.14, 10, 15))}px ${FONT}`;
      ctx.fillStyle = `rgba(255,255,255,${0.6 + 0.4 * Math.sin(time * 5)})`;
      ctx.fillText('Tap or press Space to drop again', w / 2, by + bh * 0.82);
      ctx.restore();
    }

    function draw(t: number) {
      // shaft interior
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a1a25');
      bg.addColorStop(0.45, '#103340');
      bg.addColorStop(1, '#081620');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // glow that follows the explorer
      if (!dead) {
        const px = player.x;
        const py = player.y - camY;
        const gr = Math.max(SW * 0.5, h * 0.4);
        const gl = ctx.createRadialGradient(px, py, 4, px, py, gr);
        gl.addColorStop(0, 'rgba(48,209,88,0.16)');
        gl.addColorStop(1, 'rgba(48,209,88,0)');
        ctx.fillStyle = gl;
        ctx.fillRect(0, 0, w, h);
      }
      // floor lines + ticks
      const f0 = Math.max(0, Math.floor(camY / floorH) - 1);
      const f1 = Math.ceil((camY + h) / floorH) + 1;
      ctx.lineWidth = 1;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const lfs = Math.round(clamp(h * 0.022, 10, 15));
      for (let f = f0; f <= f1; f++) {
        const y = f * floorH - camY;
        ctx.strokeStyle = 'rgba(160,220,240,0.07)';
        ctx.beginPath();
        ctx.moveTo(shaftL, y);
        ctx.lineTo(shaftR, y);
        ctx.stroke();
        if (f % 5 === 0 && f > 0) {
          ctx.strokeStyle = 'rgba(48,209,88,0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(shaftL, y);
          ctx.lineTo(shaftL + Math.min(14, SW * 0.05), y);
          ctx.moveTo(shaftR - Math.min(14, SW * 0.05), y);
          ctx.lineTo(shaftR, y);
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.fillStyle = 'rgba(190,240,215,0.4)';
          ctx.font = `700 ${lfs}px ${FONT}`;
          ctx.fillText(`${f}F`, shaftL + 16, y - lfs * 0.8);
        }
      }
      // side walls
      if (shaftL > 1) {
        drawWall(0, shaftL);
        drawWall(shaftR, w - shaftR);
      }
      // inner edge shading
      if (shaftL > 1) {
        const e = Math.min(26, shaftL * 0.4);
        const sg = ctx.createLinearGradient(shaftL, 0, shaftL + e, 0);
        sg.addColorStop(0, 'rgba(0,0,0,0.45)');
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(shaftL, 0, e, h);
        const sg2 = ctx.createLinearGradient(shaftR - e, 0, shaftR, 0);
        sg2.addColorStop(0, 'rgba(0,0,0,0)');
        sg2.addColorStop(1, 'rgba(0,0,0,0.45)');
        ctx.fillStyle = sg2;
        ctx.fillRect(shaftR - e, 0, e, h);
      }
      // shaft edge rails
      ctx.fillStyle = 'rgba(48,209,88,0.28)';
      ctx.fillRect(shaftL - 1.5, 0, 3, h);
      ctx.fillRect(shaftR - 1.5, 0, 3, h);

      ctx.save();
      if (shake > 0.01 && !api.reducedMotion) {
        const m = shake * shake * 6;
        ctx.translate(Math.sin(t * 63) * m, Math.cos(t * 49) * m);
      }
      for (const p of plats) drawPlatform(p);
      drawCeiling(t);
      parts.draw(ctx);
      if (!dead) drawPlayer(t);
      ctx.restore();

      // bottom void hint
      if (!dead) {
        const vg = ctx.createLinearGradient(0, h * 0.9, 0, h);
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, 'rgba(0,0,0,0.45)');
        ctx.fillStyle = vg;
        ctx.fillRect(0, h * 0.9, w, h * 0.1);
      }

      drawHud();
      drawOverlay();
    }

    /* -------------------------------- frame ------------------------------- */
    api.onFrame((dt, t) => {
      const nw = api.stage.width;
      const nh = api.stage.height;
      if (nw !== w || nh !== h) resetRun();
      if (keys.consume('Space', 'Enter')) {
        if (dead && deathT > 0.45) resetRun();
      }
      step(dt);
      draw(t);
    });

    resetRun();
    api.setProgress(null);
    api.hint('Arrow keys, A / D or drag to move — hop down before the ceiling catches you');

    return {
      destroy() {
        parts.clear();
        plats = [];
      },
    };
  },
};

export default game;

import type { GameApi, GameModule } from './types';
import { clamp, rand, TAU, roundRectPath, hexToRgba, seeded } from '../lib/math';
import { Particles } from '../lib/particles';

const START_COUNT = 20;
const MAX_COUNT = 36;
const ACCENT = '#ffd60a';
const TRIGGER = 0.16;

const PIPS: [number, number][][] = [
  [],
  [[0, 0]],
  [[-1, -1], [1, 1]],
  [[-1, -1], [0, 0], [1, 1]],
  [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
];

type Mode = 'idle' | 'running' | 'done' | 'resetting';

interface Domino {
  cx: number;
  targetX: number;
  angle: number;
  vel: number;
  /** 0 upright, 1 falling, 2 down/resting */
  state: 0 | 1 | 2;
  a: number;
  b: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio } = api;
    const particles = new Particles(220);
    const pipRnd = seeded(20261226);

    let layoutW = 0;
    let layoutH = 0;
    let base = 0;
    let floorY = 0;
    let x0 = 0;
    let x1 = 0;
    let spacing = 0;
    let domH = 60;
    let domW = 24;
    let restAngle = 0.55;

    let chipX = 0;
    let chipY = 0;
    let chipW = 0;
    let chipH = 0;
    let chipFs = 13;

    let dominoes: Domino[] = [];
    let mode: Mode = 'idle';
    let fallen = 0;
    let resetTimer = 0;
    let pendingPush = false;
    let shake = 0;

    let chipDown = false;
    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let insertIdx = 0;

    function makeDomino(): Domino {
      return {
        cx: x0,
        targetX: x0,
        angle: 0,
        vel: 0,
        state: 0,
        a: Math.floor(pipRnd() * 7),
        b: Math.floor(pipRnd() * 7),
      };
    }

    function geom() {
      const n = dominoes.length;
      spacing = (x1 - x0) / Math.max(1, n - 1);
      domH = clamp(Math.min(spacing * 1.9, base * 0.46), 22, 160);
      domW = clamp(Math.min(domH * 0.44, spacing * 0.9), 8, 70);
      restAngle = Math.asin(clamp(spacing / domH, 0.2, 0.92));
      for (let i = 0; i < n; i++) dominoes[i].targetX = x0 + i * spacing;
    }

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      base = Math.min(w, h);
      floorY = Math.round(h * 0.72);
      const pad = clamp(base * 0.045, 10, 24);
      x0 = w * 0.17;
      x1 = w * 0.86;
      chipFs = clamp(base * 0.04, 11, 15);
      chipW = chipFs * 4.6;
      chipH = chipFs * 2.1;
      chipX = w - pad - chipW;
      chipY = pad;
      if (dominoes.length === 0) {
        for (let i = 0; i < START_COUNT; i++) dominoes.push(makeDomino());
        mode = 'idle';
        fallen = 0;
      }
      geom();
      for (const d of dominoes) d.cx = d.targetX;
      updateScore();
    }

    function updateScore() {
      api.setScore('Fallen', `${fallen} / ${dominoes.length}`);
      api.setProgress(mode === 'running' ? fallen / Math.max(1, dominoes.length) : null);
    }

    function push() {
      if (mode !== 'idle' || dominoes.length === 0) return;
      mode = 'running';
      fallen = 0;
      resetTimer = 0;
      const first = dominoes[0];
      first.state = 1;
      first.vel = 3.2;
      audio.play('click', { pitch: 1.2, gain: 0.1 });
      audio.play('whoosh', { pitch: 1.5, gain: 0.05 });
      updateScore();
    }

    function reset(auto: boolean, thenPush = false) {
      if (mode === 'resetting') {
        pendingPush = pendingPush || thenPush;
        return;
      }
      mode = 'resetting';
      pendingPush = thenPush;
      resetTimer = 0;
      fallen = 0;
      for (const d of dominoes) {
        d.state = 0;
        d.vel = 0;
      }
      updateScore();
      if (!auto) audio.play('drop', { pitch: 0.85, gain: 0.1 });
    }

    function dust(x: number, y: number, count: number) {
      const n = api.reducedMotion ? Math.ceil(count / 2) : count;
      for (let i = 0; i < n; i++) {
        particles.spawn({
          x: x + rand(-domW * 0.6, domW * 0.6),
          y: y - rand(0, 4),
          vx: rand(-base * 0.09, base * 0.11),
          vy: rand(-base * 0.12, -base * 0.02),
          max: rand(0.28, 0.55),
          size: rand(1.6, 3.4),
          color: i % 2 === 0 ? '#e8cf9a' : '#fff3d6',
          gravity: base * 0.35,
          drag: 0.92,
          shape: 'circle',
        });
      }
    }

    function clack(idx: number) {
      const p = 0.6 + (idx / Math.max(1, dominoes.length)) * 0.8 + rand(-0.03, 0.03);
      audio.play('tick', { pitch: 0.95 + p * 0.85, gain: 0.11 });
      audio.play('thud', { pitch: 1.35 + p * 0.7, gain: 0.055 });
      audio.tone(150 + p * 260, 0.05, { type: 'triangle', gain: 0.045, slideTo: 105 + p * 170 });
      const d = dominoes[idx];
      if (d) dust(d.cx, floorY, api.reducedMotion ? 1 : 3);
      shake = Math.min(3.2, shake + 0.55 + p * 0.35);
    }

    function lastClack(idx: number) {
      audio.play('thud', { pitch: 1.05, gain: 0.2 });
      audio.play('tick', { pitch: 0.75, gain: 0.11 });
      const d = dominoes[idx];
      if (d) dust(d.cx, floorY, api.reducedMotion ? 3 : 8);
      shake = Math.min(6, shake + 2.2);
    }

    function addDomino(idx: number) {
      if (dominoes.length >= MAX_COUNT) {
        audio.play('click', { pitch: 0.7, gain: 0.08 });
        return;
      }
      const d = makeDomino();
      dominoes.splice(idx, 0, d);
      geom();
      d.cx = d.targetX;
      d.state = 0;
      d.angle = 0;
      d.vel = 0;
      audio.play('drop', { pitch: 0.9 + rand(0, 0.25), gain: 0.14 });
      dust(d.cx, floorY, api.reducedMotion ? 2 : 5);
      if (mode === 'running') {
        // a tile dropped in front of the rolling wave gets nudged along with it
        let active = false;
        for (const dd of dominoes) if (dd.state !== 0) active = true;
        if (active) {
          for (let i = 0; i <= idx; i++) {
            const dd = dominoes[i];
            if (dd.state === 0) {
              dd.state = 1;
              dd.vel = 2.8;
            }
          }
        }
      }
      if (mode === 'done') resetTimer = Math.min(resetTimer, 0.9);
      updateScore();
    }

    function hitChip(x: number, y: number) {
      return x >= chipX && x <= chipX + chipW && y >= chipY && y <= chipY + chipH;
    }

    pointer.onDown = (p) => {
      if (layoutW <= 0) return;
      if (hitChip(p.x, p.y)) {
        chipDown = true;
        dragging = false;
        reset(false);
        return;
      }
      chipDown = false;
      dragging = false;
      dragStartX = p.x;
      dragStartY = p.y;
    };

    pointer.onMove = (p) => {
      if (!p.down || chipDown || layoutW <= 0) return;
      if (!dragging && Math.hypot(p.x - dragStartX, p.y - dragStartY) > Math.max(16, base * 0.04)) dragging = true;
      if (dragging) {
        const n = dominoes.length;
        const raw = (p.x - x0) / Math.max(1, spacing);
        insertIdx = Math.round(clamp(raw, 0, n));
      }
    };

    pointer.onUp = (p) => {
      if (chipDown) {
        chipDown = false;
        return;
      }
      if (layoutW <= 0) return;
      if (dragging) {
        dragging = false;
        // insert at the snapped slot nearest to the release point
        const n = dominoes.length;
        const raw = (p.x - x0) / Math.max(1, spacing);
        addDomino(Math.round(clamp(raw, 0, n)));
        return;
      }
      if (mode === 'idle') push();
      else if (mode === 'done') reset(false, true);
      else if (mode === 'resetting') pendingPush = true;
    };

    function update(dt: number) {
      shake = Math.max(0, shake - dt * 24);
      for (const d of dominoes) d.cx += (d.targetX - d.cx) * Math.min(1, dt * 14);

      if (mode === 'resetting') {
        let maxA = 0;
        for (const d of dominoes) {
          d.vel = 0;
          d.angle *= Math.exp(-dt * 10);
          if (d.angle < 0.008) d.angle = 0;
          if (d.angle > maxA) maxA = d.angle;
        }
        if (maxA === 0) {
          mode = 'idle';
          if (pendingPush) {
            pendingPush = false;
            push();
          } else {
            audio.play('tick', { pitch: 0.8, gain: 0.05 });
          }
        }
        return;
      }

      if (mode === 'running') {
        const n = dominoes.length;
        // fill any gaps left by dominoes inserted while the wave is rolling
        let knocked = false;
        for (let i = 0; i < n; i++) {
          const cur = dominoes[i];
          if (cur.state === 0 && knocked) {
            cur.state = 1;
            cur.vel = 2.8;
            clack(i);
            continue;
          }
          if (cur.state !== 0 && cur.angle >= TRIGGER) knocked = true;
        }
        for (let i = 0; i < n; i++) {
          const d = dominoes[i];
          if (d.state !== 1) continue;
          const last = i === n - 1;
          const maxA = last ? Math.PI * 0.5 : restAngle;
          d.vel = Math.min(11, d.vel + 34 * Math.sin(d.angle + 0.1) * dt);
          d.angle += d.vel * dt;
          if (!last && d.angle >= TRIGGER && dominoes[i + 1].state === 0) {
            const nx = dominoes[i + 1];
            nx.state = 1;
            nx.vel = 2.8;
            clack(i + 1);
          }
          if (d.angle >= maxA) {
            d.angle = maxA;
            d.vel = 0;
            d.state = 2;
            fallen++;
            if (last) lastClack(i);
            updateScore();
          }
        }
        if (fallen >= n) {
          mode = 'done';
          resetTimer = 0;
          audio.play('chime', { pitch: 0.9, gain: 0.08 });
          api.setProgress(null);
        }
      } else if (mode === 'done') {
        resetTimer += dt;
        if (resetTimer > 1.35) reset(true);
      }
    }

    function drawPips(n: number, ox: number, oy: number) {
      const dx = domW * 0.17;
      const dy = domH * 0.085;
      const r = Math.max(1.1, domW * 0.088);
      ctx.fillStyle = '#2a2016';
      for (const [px, py] of PIPS[n]) {
        ctx.beginPath();
        ctx.arc(ox + px * dx, oy + py * dy, r, 0, TAU);
        ctx.fill();
      }
    }

    function drawDomino(d: Domino, dark: boolean) {
      const hw = domW / 2;
      const pivotX = d.cx + hw;
      const reach = Math.sin(d.angle) * domH;
      // contact shadow
      ctx.fillStyle = dark ? 'rgba(0,0,0,0.34)' : 'rgba(95,55,20,0.2)';
      ctx.beginPath();
      ctx.ellipse(pivotX - hw + reach * 0.5, floorY + domW * 0.2 + 2, hw + reach * 0.5 + 2, domW * 0.22 + 1.5, 0, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.translate(pivotX, floorY);
      ctx.rotate(d.angle);
      const rr = Math.min(domW * 0.22, 5);
      roundRectPath(ctx, -domW, -domH, domW, domH, rr);
      const bg = ctx.createLinearGradient(-domW, 0, 0, 0);
      bg.addColorStop(0, '#fffef8');
      bg.addColorStop(0.5, '#fbf1da');
      bg.addColorStop(1, '#e6cfa0');
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(95,62,20,0.42)';
      ctx.lineWidth = Math.max(1, domW * 0.06);
      ctx.stroke();
      // centre divider
      ctx.fillStyle = 'rgba(70,45,15,0.5)';
      ctx.fillRect(-domW * 0.8, -domH * 0.5 - domW * 0.04, domW * 0.6, Math.max(1.2, domW * 0.08));
      // pips
      drawPips(d.a, -domW * 0.5, -domH * 0.75);
      drawPips(d.b, -domW * 0.5, -domH * 0.25);
      // edge highlight
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(-domW * 0.86, -domH + domW * 0.26, Math.max(1, domW * 0.08), domH - domW * 0.52);
      // warm accent tick at the top
      ctx.fillStyle = hexToRgba(ACCENT, 0.9);
      roundRectPath(ctx, -domW * 0.62, -domH + domW * 0.14, domW * 0.24, Math.max(2, domW * 0.12), 1);
      ctx.fill();
      ctx.restore();
    }

    function drawChip(pal: ReturnType<typeof api.palette>) {
      const hover = hitChip(pointer.hoverX, pointer.hoverY);
      ctx.save();
      roundRectPath(ctx, chipX, chipY, chipW, chipH, chipH / 2);
      ctx.fillStyle = pal.dark ? (hover ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)') : hover ? 'rgba(255,255,255,0.98)' : 'rgba(255,255,255,0.76)';
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.2)' : 'rgba(80,55,20,0.2)';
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

      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (dark) {
        bg.addColorStop(0, '#1c140d');
        bg.addColorStop(0.7, '#261a10');
        bg.addColorStop(1, '#2e2014');
      } else {
        bg.addColorStop(0, '#fff7e6');
        bg.addColorStop(0.7, '#ffefd2');
        bg.addColorStop(1, '#ffe6bf');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const glow = ctx.createRadialGradient(w * 0.5, floorY * 0.55, 0, w * 0.5, floorY * 0.55, Math.max(w, h) * 0.72);
      glow.addColorStop(0, dark ? 'rgba(255,200,90,0.15)' : 'rgba(255,255,255,0.9)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      const sh = api.reducedMotion ? 0 : shake;
      ctx.save();
      if (sh > 0.05) ctx.translate(rand(-sh, sh) * 0.55, rand(-sh, sh) * 0.55);

      // wooden floor
      const floorH = h - floorY;
      const fg = ctx.createLinearGradient(0, floorY, 0, h);
      if (dark) {
        fg.addColorStop(0, '#4d3621');
        fg.addColorStop(0.3, '#3b2918');
        fg.addColorStop(1, '#21160c');
      } else {
        fg.addColorStop(0, '#e6ba7e');
        fg.addColorStop(0.3, '#d8a260');
        fg.addColorStop(1, '#b77f43');
      }
      ctx.fillStyle = fg;
      ctx.fillRect(0, floorY, w, floorH);
      const rows = 5;
      const seamRnd = seeded(77);
      ctx.strokeStyle = dark ? 'rgba(0,0,0,0.3)' : 'rgba(110,65,25,0.22)';
      ctx.lineWidth = 1;
      for (let r = 1; r < rows; r++) {
        const y = Math.round(floorY + (floorH * r) / rows) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let r = 0; r < rows; r++) {
        const ya = floorY + (floorH * r) / rows;
        const yb = floorY + (floorH * (r + 1)) / rows;
        const step = clamp(base * 0.3, 90, 240);
        const off = seamRnd() * step;
        for (let x = -off; x < w; x += step) {
          ctx.beginPath();
          ctx.moveTo(Math.round(x) + 0.5, ya);
          ctx.lineTo(Math.round(x) + 0.5, yb);
          ctx.stroke();
        }
      }
      // baseboard highlight + shadow line
      ctx.fillStyle = dark ? 'rgba(255,220,150,0.2)' : 'rgba(255,255,255,0.7)';
      ctx.fillRect(0, floorY - 2, w, 3);
      ctx.fillStyle = dark ? 'rgba(0,0,0,0.4)' : 'rgba(120,70,25,0.25)';
      ctx.fillRect(0, floorY + 1, w, 3);

      // fade of the wall to floor
      const wallShadow = ctx.createLinearGradient(0, floorY - clamp(base * 0.12, 30, 70), 0, floorY);
      wallShadow.addColorStop(0, 'rgba(0,0,0,0)');
      wallShadow.addColorStop(1, dark ? 'rgba(0,0,0,0.28)' : 'rgba(140,90,30,0.14)');
      ctx.fillStyle = wallShadow;
      ctx.fillRect(0, floorY - clamp(base * 0.12, 30, 70), w, clamp(base * 0.12, 30, 70));

      // ghost insertion preview while dragging
      if (dragging) {
        const n = dominoes.length;
        const previewX = x0 + clamp(insertIdx, 0, n) * ((x1 - x0) / Math.max(1, n));
        const gx = previewX - domW / 2;
        ctx.save();
        ctx.globalAlpha = 0.75;
        roundRectPath(ctx, gx, floorY - domH, domW, domH, Math.min(domW * 0.22, 5));
        ctx.fillStyle = hexToRgba(ACCENT, 0.28);
        ctx.fill();
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -t * 18;
        ctx.strokeStyle = ACCENT;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = dark ? '#ffe873' : '#7a5200';
        const fs = clamp(base * 0.05, 14, 24);
        ctx.font = `800 ${fs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+', previewX, floorY - domH - fs * 0.8);
        ctx.restore();
      }

      for (const d of dominoes) drawDomino(d, dark);
      particles.draw(ctx);
      ctx.globalAlpha = 1;

      // idle push cue above the first domino
      if (mode === 'idle' && dominoes.length > 0) {
        const d0 = dominoes[0];
        const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
        const pw = clamp(base * 0.2, 76, 128);
        const ph = clamp(base * 0.075, 28, 40);
        const fs = clamp(base * 0.04, 11, 15);
        let cx = d0.cx + domW / 2;
        cx = clamp(cx, pw / 2 + 8, w - pw / 2 - 8);
        const cy = floorY - domH - clamp(base * 0.085, 30, 52) - pulse * 4;
        ctx.save();
        roundRectPath(ctx, cx - pw / 2, cy - ph / 2, pw, ph, ph / 2);
        ctx.fillStyle = dark ? hexToRgba(ACCENT, 0.18 + pulse * 0.1) : '#2b2116';
        ctx.fill();
        ctx.strokeStyle = hexToRgba(ACCENT, 0.45 + pulse * 0.35);
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // play triangle
        const tx = cx - pw * 0.28;
        ctx.fillStyle = ACCENT;
        ctx.beginPath();
        ctx.moveTo(tx - fs * 0.32, cy - fs * 0.36);
        ctx.lineTo(tx + fs * 0.4, cy);
        ctx.lineTo(tx - fs * 0.32, cy + fs * 0.36);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = ACCENT;
        ctx.font = `800 ${fs}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PUSH', cx + pw * 0.09, cy + 1);
        ctx.restore();
      }

      ctx.restore();

      // soft vignette
      const vig = ctx.createRadialGradient(w / 2, h / 2, base * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, dark ? 'rgba(0,0,0,0.4)' : 'rgba(120,70,20,0.12)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      drawChip(pal);
    }

    api.onFrame((dt, t) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      if (api.keys.consume('Space', 'Enter')) {
        if (mode === 'idle') push();
        else if (mode === 'done') reset(false, true);
        else if (mode === 'resetting') pendingPush = true;
      }
      if (api.keys.consume('KeyR')) reset(false);
      particles.update(dt);
      update(dt);
      draw(t);
    });

    api.hint('Click anywhere to push the first domino — drag on the floor to add tiles');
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

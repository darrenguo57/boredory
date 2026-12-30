import type { GameApi, GameModule } from './types';
import { clamp, rand, TAU, easeOutCubic, easeOutBack, roundRectPath, fmtTime } from '../lib/math';
import { Particles } from '../lib/particles';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const SYMBOLS = [
  { id: 'star', color: '#ffd60a' },
  { id: 'heart', color: '#ff375f' },
  { id: 'drop', color: '#0a84ff' },
  { id: 'leaf', color: '#30d158' },
  { id: 'bolt', color: '#ff9f0a' },
  { id: 'moon', color: '#bf5af2' },
  { id: 'sun', color: '#ff6b00' },
  { id: 'smile', color: '#5ac8fa' },
];

function drawSymbol(c: CanvasRenderingContext2D, id: string, r: number) {
  c.fillStyle = c.strokeStyle as string;
  switch (id) {
    case 'star': {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 === 0 ? r : r * 0.46;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        if (i === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
      break;
    }
    case 'heart': {
      c.beginPath();
      c.moveTo(0, r * 0.92);
      c.bezierCurveTo(-r * 1.35, r * 0.1, -r * 0.72, -r * 1.05, 0, -r * 0.36);
      c.bezierCurveTo(r * 0.72, -r * 1.05, r * 1.35, r * 0.1, 0, r * 0.92);
      c.fill();
      break;
    }
    case 'drop': {
      c.beginPath();
      c.moveTo(0, -r);
      c.bezierCurveTo(r * 0.28, -r * 0.36, r * 0.76, -r * 0.02, r * 0.76, r * 0.32);
      c.arc(0, r * 0.32, r * 0.76, 0, Math.PI);
      c.bezierCurveTo(-r * 0.76, -r * 0.02, -r * 0.28, -r * 0.36, 0, -r);
      c.fill();
      break;
    }
    case 'leaf': {
      c.save();
      c.rotate(-0.5);
      c.beginPath();
      c.moveTo(-r * 0.9, 0);
      c.quadraticCurveTo(0, -r * 0.95, r * 0.95, 0);
      c.quadraticCurveTo(0, r * 0.95, -r * 0.9, 0);
      c.fill();
      c.restore();
      c.strokeStyle = 'rgba(255,255,255,0.75)';
      c.lineWidth = r * 0.11;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-r * 0.6, r * 0.34);
      c.lineTo(r * 0.62, -r * 0.36);
      c.stroke();
      break;
    }
    case 'bolt': {
      const p: [number, number][] = [
        [0.14, -1],
        [-0.6, 0.12],
        [-0.06, 0.12],
        [-0.2, 1],
        [0.62, -0.16],
        [0.08, -0.16],
      ];
      c.beginPath();
      p.forEach(([x, y], i) => (i ? c.lineTo(x * r, y * r) : c.moveTo(x * r, y * r)));
      c.closePath();
      c.fill();
      break;
    }
    case 'moon': {
      c.beginPath();
      c.arc(0, 0, r * 0.95, 0.32 * Math.PI, 1.68 * Math.PI, false);
      c.arc(r * 0.42, -r * 0.04, r * 0.8, 1.55 * Math.PI, 0.45 * Math.PI, true);
      c.closePath();
      c.fill();
      break;
    }
    case 'sun': {
      c.beginPath();
      c.arc(0, 0, r * 0.5, 0, TAU);
      c.fill();
      c.lineWidth = r * 0.17;
      c.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8;
        c.beginPath();
        c.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
        c.lineTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
        c.stroke();
      }
      break;
    }
    case 'smile': {
      c.beginPath();
      c.arc(0, 0, r * 0.95, 0, TAU);
      c.fill();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(-r * 0.32, -r * 0.2, r * 0.14, 0, TAU);
      c.arc(r * 0.32, -r * 0.2, r * 0.14, 0, TAU);
      c.fill();
      c.strokeStyle = '#ffffff';
      c.lineWidth = r * 0.14;
      c.lineCap = 'round';
      c.beginPath();
      c.arc(0, r * 0.06, r * 0.46, 0.18 * Math.PI, 0.82 * Math.PI);
      c.stroke();
      break;
    }
  }
}

interface Card {
  sym: number;
  state: 'down' | 'up' | 'matched';
  flip: number;
  wob: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const particles = new Particles(260);

    let W = 0;
    let H = 0;
    let time = 0;
    let cards: Card[] = [];
    let gridX = 0;
    let gridY = 0;
    let pitch = 0;
    let cell = 0;
    let first = -1;
    let second = -1;
    let mismatchT = 0;
    let moves = 0;
    let elapsed = 0;
    let started = false;
    let state: 'play' | 'won' = 'play';
    let stateT = 0;
    let bestMoves = storage.get<number>('memory-match:best', 0);

    function layout(w: number, h: number) {
      const avail = Math.min(w * 0.82, h * 0.84, 560);
      pitch = avail / 4;
      cell = pitch * 0.88;
      gridX = (w - pitch * 4) / 2;
      gridY = (h - pitch * 4) / 2;
    }

    function cardRect(i: number) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      return {
        x: gridX + col * pitch + (pitch - cell) / 2,
        y: gridY + row * pitch + (pitch - cell) / 2,
        w: cell,
        h: cell,
        cx: gridX + (col + 0.5) * pitch,
        cy: gridY + (row + 0.5) * pitch,
      };
    }

    function deal() {
      const deck: number[] = [];
      for (let i = 0; i < 8; i++) deck.push(i, i);
      // shuffle
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
      cards = deck.map((sym) => ({ sym, state: 'down', flip: 0, wob: 0 }));
      first = -1;
      second = -1;
      mismatchT = 0;
      moves = 0;
      elapsed = 0;
      started = false;
      state = 'play';
      stateT = 0;
      particles.clear();
      setScore();
    }

    function setScore() {
      api.setScore('Moves', moves, bestMoves || undefined);
    }

    function flipCard(i: number) {
      if (state !== 'play' || mismatchT > 0) return;
      const c = cards[i];
      if (!c || c.state !== 'down') return;
      c.state = 'up';
      started = true;
      audio.play('tick', { pitch: 0.95 + c.sym * 0.06, gain: 0.24 });
      audio.play('pop', { pitch: 0.9 + c.sym * 0.07, gain: 0.16 });
      const r = cardRect(i);
      particles.burst(r.cx, r.cy, { count: 5, colors: ['#ffffff', '#ffe9a8'], speed: 110, life: 0.4, size: 2.5 });
      if (first < 0) {
        first = i;
        return;
      }
      second = i;
      moves++;
      if (cards[first].sym === cards[second].sym) {
        const a = first;
        const b = second;
        cards[a].state = 'matched';
        cards[b].state = 'matched';
        cards[a].wob = 1;
        cards[b].wob = 1;
        first = -1;
        second = -1;
        audio.play('chime', { pitch: 1 + cards[a].sym * 0.05 });
        for (const idx of [a, b]) {
          const r = cardRect(idx);
          particles.burst(r.cx, r.cy, {
            count: 14,
            colors: [SYMBOLS[cards[a].sym].color, '#ffffff', '#ffe9a8'],
            speed: 200,
            life: 0.6,
            size: 3.2,
            gravity: 90,
            shape: 'spark',
          });
        }
        if (cards.every((c) => c.state === 'matched')) winGame();
      } else {
        mismatchT = 0.9;
        audio.play('error', { gain: 0.1, pitch: 1.1 });
      }
      setScore();
    }

    function winGame() {
      state = 'won';
      stateT = 0;
      audio.play('success');
      audio.play('bell', { gain: 0.16 });
      if (!bestMoves || moves < bestMoves) {
        bestMoves = moves;
        storage.set('memory-match:best', bestMoves);
      }
      for (let i = 0; i < 3; i++) {
        particles.burst(W * (0.25 + i * 0.25), H * 0.42, {
          count: 24,
          colors: ['#ff375f', '#ffd60a', '#0a84ff', '#30d158', '#bf5af2', '#ffffff'],
          speed: 330,
          life: 1.2,
          size: 4,
          gravity: 360,
          shape: 'square',
        });
      }
      setScore();
    }

    /* -------------------------------- pointer ------------------------------- */
    pointer.onDown = (p) => {
      if (state === 'won') {
        if (stateT > 0.35) deal();
        return;
      }
      const hitR = pitch * 0.74;
      let best = -1;
      let bd = Infinity;
      for (let i = 0; i < cards.length; i++) {
        const r = cardRect(i);
        const d = Math.hypot(p.x - r.cx, p.y - r.cy);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      if (best >= 0 && bd <= hitR) flipCard(best);
    };

    /* --------------------------------- frame -------------------------------- */
    api.onFrame((dt, t) => {
      time = t;
      if (W !== api.stage.width || H !== api.stage.height) {
        W = api.stage.width;
        H = api.stage.height;
        layout(W, H);
      }
      stateT += dt;
      if (state === 'play' && started && cards.length && !cards.every((c) => c.state === 'matched')) elapsed += dt;
      // flip animation
      for (const c of cards) {
        const target = c.state === 'down' ? 0 : 1;
        c.flip += (target - c.flip) * Math.min(1, dt * 14);
        if (Math.abs(target - c.flip) < 0.01) c.flip = target;
        c.wob = Math.max(0, c.wob - dt * 2);
      }
      if (mismatchT > 0) {
        mismatchT -= dt;
        if (mismatchT <= 0 && first >= 0 && second >= 0) {
          cards[first].state = 'down';
          cards[second].state = 'down';
          first = -1;
          second = -1;
        }
      }
      particles.update(dt);
      draw();
    });

    function draw() {
      const w = W;
      const h = H;
      const pal = api.palette();
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (pal.dark) {
        bg.addColorStop(0, '#191426');
        bg.addColorStop(1, '#101527');
      } else {
        bg.addColorStop(0, '#fff1f4');
        bg.addColorStop(1, '#f0f0ff');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        const r = cardRect(i);
        const k = easeOutCubic(clamp(c.flip, 0, 1));
        const sx = Math.abs(Math.cos(k * Math.PI));
        const wob = c.wob > 0 ? Math.sin(time * 2 * TAU + i) * c.wob * 0.06 : 0;
        ctx.save();
        ctx.translate(r.cx, r.cy);
        ctx.rotate(wob);
        ctx.scale(Math.max(0.04, sx), 1);
        const hw = r.w / 2;
        const hh = r.h / 2;
        const rad = cell * 0.16;

        // shadow
        ctx.save();
        ctx.shadowColor = 'rgba(30,20,50,0.22)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 5;
        roundRectPath(ctx, -hw, -hh, r.w, r.h, rad);
        ctx.fillStyle = k < 0.5 ? '#ff375f' : '#ffffff';
        ctx.fill();
        ctx.restore();

        if (k < 0.5) {
          // face-down back: gradient + pattern
          const g = ctx.createLinearGradient(-hw, -hh, hw, hh);
          g.addColorStop(0, '#ff5f7e');
          g.addColorStop(1, '#e01e5a');
          roundRectPath(ctx, -hw, -hh, r.w, r.h, rad);
          ctx.fillStyle = g;
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 1.6;
          roundRectPath(ctx, -hw + 5, -hh + 5, r.w - 10, r.h - 10, rad * 0.8);
          ctx.stroke();
          // diamond emblem
          ctx.save();
          ctx.rotate(Math.PI / 4);
          const d = cell * 0.2;
          roundRectPath(ctx, -d, -d, d * 2, d * 2, d * 0.3);
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.beginPath();
          ctx.arc(0, 0, cell * 0.075, 0, TAU);
          ctx.fill();
        } else {
          // face-up: white card + symbol
          const g = ctx.createLinearGradient(-hw, -hh, hw, hh);
          g.addColorStop(0, pal.dark ? '#2a2740' : '#ffffff');
          g.addColorStop(1, pal.dark ? '#1f1c33' : '#f4f1fb');
          roundRectPath(ctx, -hw, -hh, r.w, r.h, rad);
          ctx.fillStyle = g;
          ctx.fill();
          const sym = SYMBOLS[c.sym];
          if (c.state === 'matched') {
            roundRectPath(ctx, -hw, -hh, r.w, r.h, rad);
            ctx.fillStyle = c.sym % 2 ? 'rgba(48,209,88,0.14)' : 'rgba(10,132,255,0.12)';
            ctx.fill();
          }
          ctx.strokeStyle = c.state === 'matched' ? sym.color : pal.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)';
          ctx.lineWidth = c.state === 'matched' ? 3 : 1.4;
          roundRectPath(ctx, -hw, -hh, r.w, r.h, rad);
          ctx.stroke();
          ctx.fillStyle = sym.color;
          ctx.strokeStyle = sym.color;
          drawSymbol(ctx, sym.id, cell * 0.22);
          if (c.state === 'matched') {
            // little check badge
            ctx.fillStyle = '#30d158';
            ctx.beginPath();
            ctx.arc(hw - cell * 0.13, -hh + cell * 0.13, cell * 0.085, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(hw - cell * 0.16, -hh + cell * 0.13);
            ctx.lineTo(hw - cell * 0.14, -hh + cell * 0.16);
            ctx.lineTo(hw - cell * 0.1, -hh + cell * 0.1);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      particles.draw(ctx);

      // footer info
      const fs = clamp(w * 0.02, 12, 16);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `600 ${fs}px ${FONT}`;
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.7)' : 'rgba(29,29,31,0.65)';
      const matched = cards.filter((c) => c.state === 'matched').length / 2;
      ctx.fillText(`Pairs ${matched} / 8  ·  Moves ${moves}  ·  ${fmtTime(elapsed)}${bestMoves ? `  ·  Best ${bestMoves} moves` : ''}`, w / 2, clamp(h * 0.028, 8, 20));

      if (state === 'won') drawWon(pal);
    }

    function drawWon(pal: ReturnType<typeof api.palette>) {
      const k = easeOutBack(clamp(stateT / 0.35, 0, 1));
      const w = Math.min(W * 0.6, 400);
      const h = Math.min(H * 0.42, 180);
      const cx = W / 2;
      const cy = H * 0.46;
      ctx.save();
      ctx.globalAlpha = clamp(stateT / 0.2, 0, 1);
      ctx.translate(cx, cy);
      ctx.scale(k, k);
      ctx.translate(-cx, -cy);
      ctx.fillStyle = pal.dark ? 'rgba(28,26,44,0.96)' : 'rgba(255,255,255,0.97)';
      roundRectPath(ctx, cx - w / 2, cy - h / 2, w, h, 24);
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.08)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.dark ? '#f5f5f7' : '#1d1d1f';
      ctx.font = `700 ${clamp(w * 0.09, 20, 30)}px ${FONT}`;
      ctx.fillText('All pairs matched!', cx, cy - h * 0.22);
      ctx.fillStyle = '#ff375f';
      ctx.font = `700 ${clamp(w * 0.06, 14, 20)}px ${FONT}`;
      ctx.fillText(`${moves} moves  ·  ${fmtTime(elapsed)}${bestMoves ? `  ·  Best ${bestMoves}` : ''}`, cx, cy + h * 0.04);
      ctx.fillStyle = pal.dark ? '#a1a1a6' : '#6e6e73';
      ctx.font = `500 ${clamp(w * 0.05, 12, 16)}px ${FONT}`;
      ctx.fillText('Tap anywhere to deal a new board', cx, cy + h * 0.28);
      ctx.restore();
    }

    void easeOutCubic;
    void rand;
    layout(api.stage.width || 960, api.stage.height || 496);
    W = api.stage.width;
    H = api.stage.height;
    deal();
    api.hint('Tap two cards to find a matching pair');

    return {
      destroy() {
        pointer.onDown = undefined;
        particles.clear();
      },
    };
  },
};

export default game;

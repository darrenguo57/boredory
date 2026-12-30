import type { GameApi, GameModule } from './types';
import { clamp, rand, TAU, easeOutCubic, easeOutBack, roundRectPath, seeded, fmtTime } from '../lib/math';
import { Particles } from '../lib/particles';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const STAGES = [
  { cols: 3, rows: 3 },
  { cols: 4, rows: 3 },
  { cols: 5, rows: 4 },
];

interface Piece {
  col: number;
  row: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  placed: boolean;
  pop: number;
  jx: number;
  jy: number;
}

function paintPicture(c: CanvasRenderingContext2D, W: number, H: number, variant: number) {
  const rnd = seeded(77 + variant * 131);
  // sky
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#26338c');
  sky.addColorStop(0.3, '#6f45a6');
  sky.addColorStop(0.5, '#d9578c');
  sky.addColorStop(0.64, '#ff9160');
  sky.addColorStop(0.72, '#ffd27a');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  // stars
  for (let i = 0; i < 26; i++) {
    c.globalAlpha = 0.25 + rnd() * 0.5;
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(rnd() * W, rnd() * H * 0.28, (0.6 + rnd() * 1.1) * (W / 480), 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
  // sun + glow
  const sx = W * (0.62 + rnd() * 0.06);
  const sy = H * 0.56;
  const sr = H * 0.085;
  const glow = c.createRadialGradient(sx, sy, sr * 0.4, sx, sy, sr * 5.2);
  glow.addColorStop(0, 'rgba(255,240,190,0.85)');
  glow.addColorStop(0.3, 'rgba(255,190,110,0.35)');
  glow.addColorStop(1, 'rgba(255,160,90,0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, W, H);
  const sun = c.createRadialGradient(sx, sy, sr * 0.1, sx, sy, sr);
  sun.addColorStop(0, '#fffbe0');
  sun.addColorStop(0.7, '#ffe08a');
  sun.addColorStop(1, '#ffb84d');
  c.fillStyle = sun;
  c.beginPath();
  c.arc(sx, sy, sr, 0, TAU);
  c.fill();
  // clouds
  for (let i = 0; i < 5; i++) {
    const cx = rnd() * W;
    const cy = H * (0.16 + rnd() * 0.28);
    const cw = W * (0.1 + rnd() * 0.12);
    c.fillStyle = i % 2 ? 'rgba(255,190,200,0.35)' : 'rgba(255,220,190,0.28)';
    c.beginPath();
    c.ellipse(cx, cy, cw, cw * 0.22, 0, 0, TAU);
    c.ellipse(cx + cw * 0.4, cy - cw * 0.1, cw * 0.55, cw * 0.18, 0, 0, TAU);
    c.fill();
  }
  // far mountains
  const drawRange = (baseY: number, amp: number, color: string, seedShift: number) => {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, H);
    const seg = 9;
    for (let i = 0; i <= seg; i++) {
      const x = (i / seg) * W;
      const y = baseY - Math.abs(Math.sin(i * 1.7 + seedShift + rnd() * 0.4)) * amp;
      c.lineTo(x, y);
    }
    c.lineTo(W, H);
    c.closePath();
    c.fill();
  };
  drawRange(H * 0.62, H * 0.16, '#6b4b9e', 0.4);
  drawRange(H * 0.66, H * 0.12, '#4c3a80', 2.1);
  // snow caps (few triangles on the far ridge)
  c.fillStyle = 'rgba(255,235,240,0.55)';
  for (let i = 0; i < 4; i++) {
    const px = W * (0.08 + i * 0.24 + (rnd() - 0.5) * 0.06);
    const py = H * (0.48 + rnd() * 0.03);
    c.beginPath();
    c.moveTo(px - H * 0.035, py + H * 0.04);
    c.lineTo(px, py);
    c.lineTo(px + H * 0.035, py + H * 0.04);
    c.closePath();
    c.fill();
  }
  // lake
  const lakeTop = H * 0.69;
  const lake = c.createLinearGradient(0, lakeTop, 0, H);
  lake.addColorStop(0, '#ffb87a');
  lake.addColorStop(0.25, '#b06a9a');
  lake.addColorStop(0.6, '#4a3f8f');
  lake.addColorStop(1, '#1e2258');
  c.fillStyle = lake;
  c.fillRect(0, lakeTop, W, H - lakeTop);
  // sun reflection on water
  for (let i = 0; i < 26; i++) {
    const t = i / 26;
    const y = lakeTop + t * (H - lakeTop);
    const spread = 0.02 + t * 0.09;
    const wdt = W * (0.11 - t * 0.055) * (0.6 + rnd() * 0.8);
    c.fillStyle = `rgba(255,226,150,${0.55 * (1 - t * 0.7)})`;
    c.beginPath();
    c.ellipse(sx + (rnd() - 0.5) * W * spread * 2, y, wdt, H * 0.008, 0, 0, TAU);
    c.fill();
  }
  // water shimmer
  for (let i = 0; i < 22; i++) {
    const x = rnd() * W;
    const y = lakeTop + rnd() * (H - lakeTop);
    c.strokeStyle = `rgba(255,255,255,${0.06 + rnd() * 0.1})`;
    c.lineWidth = 1.4 * (W / 480);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + W * (0.04 + rnd() * 0.08), y);
    c.stroke();
  }
  // near banks with pine trees
  const bank = (side: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    if (side < 0) {
      c.moveTo(0, H * 0.86);
      c.quadraticCurveTo(W * 0.16, H * 0.8, W * 0.34, H);
      c.lineTo(0, H);
    } else {
      c.moveTo(W, H * 0.82);
      c.quadraticCurveTo(W * 0.82, H * 0.78, W * 0.66, H);
      c.lineTo(W, H);
    }
    c.closePath();
    c.fill();
  };
  bank(-1, '#221e4d');
  bank(1, '#1b1942');
  const pine = (x: number, baseY: number, hgt: number, col: string) => {
    c.fillStyle = col;
    for (let k = 0; k < 3; k++) {
      const yy = baseY - hgt * 0.34 * k;
      const ww = hgt * (0.32 - k * 0.08);
      c.beginPath();
      c.moveTo(x, yy - hgt * 0.5);
      c.lineTo(x - ww, yy);
      c.lineTo(x + ww, yy);
      c.closePath();
      c.fill();
    }
    c.fillRect(x - hgt * 0.03, baseY, hgt * 0.06, hgt * 0.16);
  };
  pine(W * 0.08, H * 0.93, H * 0.3, '#15132f');
  pine(W * 0.17, H * 0.97, H * 0.24, '#191638');
  pine(W * 0.9, H * 0.91, H * 0.32, '#15132f');
  pine(W * 0.8, H * 0.97, H * 0.22, '#171435');
  // birds
  c.strokeStyle = 'rgba(30,20,50,0.75)';
  c.lineWidth = 1.8 * (W / 480);
  c.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const bx = W * (0.24 + i * 0.07 + rnd() * 0.04);
    const by = H * (0.2 + rnd() * 0.1);
    const s = H * 0.018;
    c.beginPath();
    c.moveTo(bx - s, by);
    c.quadraticCurveTo(bx - s * 0.4, by - s * 0.7, bx, by);
    c.quadraticCurveTo(bx + s * 0.4, by - s * 0.7, bx + s, by);
    c.stroke();
  }
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const particles = new Particles(320);

    let W = 0;
    let H = 0;
    let time = 0;
    let state: 'play' | 'won' = 'play';
    let stateT = 0;
    let stage = 0;
    let cols = 3;
    let rows = 3;
    let pieces: Piece[] = [];
    let placedCount = 0;
    let dragIdx = -1;
    let dragOffX = 0;
    let dragOffY = 0;
    let started = false;
    let elapsed = 0;
    let bestTime = storage.get<number>('jigsaw-puzzle:best', 0);

    // geometry
    let bw = 0;
    let bh = 0;
    let bx = 0;
    let by = 0;
    let trayX = 0;
    let trayY = 0;
    let trayW = 0;
    let trayH = 0;
    let cellW = 0;
    let cellH = 0;
    let trayCols = 3;
    let trayRows = 3;
    let dispW = 0;
    let dispH = 0;
    let pic: HTMLCanvasElement | null = null;
    let picW = 0;
    let picH = 0;

    function totalPieces() {
      return cols * rows;
    }

    function buildPicture() {
      if (!bw || !bh) return;
      pic = document.createElement('canvas');
      picW = Math.max(64, Math.round(bw * 2));
      picH = Math.max(48, Math.round(bh * 2));
      pic.width = picW;
      pic.height = picH;
      const c = pic.getContext('2d');
      if (c) paintPicture(c, picW, picH, stage);
    }

    function layout(w: number, h: number) {
      const st = STAGES[stage];
      cols = st.cols;
      rows = st.rows;
      const pad = clamp(Math.min(w, h) * 0.04, 8, 24);
      bw = Math.min((h - pad * 2) * (4 / 3), w * 0.52);
      bh = bw * 0.75;
      bx = pad;
      by = (h - bh) / 2;
      trayX = bx + bw + pad * 1.25;
      trayY = pad * 0.5;
      trayW = Math.max(40, w - trayX - pad);
      trayH = h - trayY * 2;
      cellW = bw / cols;
      cellH = bh / rows;
      trayCols = cols === 3 ? 3 : cols === 4 ? 3 : 4;
      trayRows = Math.ceil(totalPieces() / trayCols);
      const tcW = trayW / trayCols;
      const tcH = trayH / trayRows;
      const sc = Math.min((tcW * 0.86) / cellW, (tcH * 0.86) / cellH);
      dispW = cellW * sc;
      dispH = cellH * sc;
      buildPicture();

      // keep piece objects but recompute target and tray positions
      if (pieces.length !== totalPieces()) {
        pieces = [];
        const rnd = seeded(99 + stage);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const slot = r * cols + c;
            pieces.push({
              col: c,
              row: r,
              x: 0,
              y: 0,
              tx: bx + (c + 0.5) * cellW,
              ty: by + (r + 0.5) * cellH,
              placed: false,
              pop: 0,
              jx: (rnd() - 0.5) * tcW * 0.16,
              jy: (rnd() - 0.5) * tcH * 0.16,
            });
          }
        }
        // shuffle the tray slots so pieces are genuinely scrambled, not just
        // lifted off the board in reading order
        const trayOrder = pieces.map((_, i) => i);
        for (let i = trayOrder.length - 1; i > 0; i--) {
          const j = Math.floor(rnd() * (i + 1));
          [trayOrder[i], trayOrder[j]] = [trayOrder[j], trayOrder[i]];
        }
        for (let slot = 0; slot < pieces.length; slot++) {
          const p = pieces[slot];
          const traySlot = trayOrder[slot];
          const sc2 = traySlot % trayCols;
          const sr2 = Math.floor(traySlot / trayCols);
          p.x = trayX + (sc2 + 0.5) * tcW + p.jx;
          p.y = trayY + (sr2 + 0.5) * tcH + p.jy;
        }
        placedCount = 0;
        dragIdx = -1;
        started = false;
        elapsed = 0;
      } else {
        for (const p of pieces) {
          p.tx = bx + (p.col + 0.5) * cellW;
          p.ty = by + (p.row + 0.5) * cellH;
          if (p.placed) {
            p.x = p.tx;
            p.y = p.ty;
          }
        }
      }
    }

    function setScore() {
      api.setScore('Pieces', `${placedCount} / ${totalPieces()}`, bestTime ? fmtTime(bestTime) : undefined);
    }

    function loadStage(i: number) {
      stage = ((i % STAGES.length) + STAGES.length) % STAGES.length;
      pieces = [];
      state = 'play';
      stateT = 0;
      placedCount = 0;
      dragIdx = -1;
      started = false;
      elapsed = 0;
      if (W && H) layout(W, H);
      setScore();
      api.setProgress(0);
    }

    function nextStage() {
      loadStage(stage + 1);
    }

    function win() {
      state = 'won';
      stateT = 0;
      audio.play('success');
      audio.play('bell', { gain: 0.16 });
      if (!bestTime || elapsed < bestTime) {
        bestTime = Math.round(elapsed * 10) / 10;
        storage.set('jigsaw-puzzle:best', bestTime);
      }
      for (let i = 0; i < 4; i++) {
        particles.burst(W * (0.2 + i * 0.2), H * 0.4, {
          count: 22,
          colors: ['#ffd60a', '#ff9f0a', '#ff375f', '#bf5af2', '#5ac8fa', '#30d158'],
          speed: 340,
          life: 1.2,
          size: 4,
          gravity: 380,
          shape: 'square',
        });
      }
      setScore();
      api.setProgress(1);
    }

    /* -------------------------------- pointer ------------------------------- */
    pointer.onDown = (p) => {
      if (state === 'won') {
        if (stateT > 0.35) nextStage();
        return;
      }
      const hitR = Math.max(dispW, dispH) * 0.62 + 8;
      let best = -1;
      let bd = Infinity;
      for (let i = pieces.length - 1; i >= 0; i--) {
        const pc = pieces[i];
        if (pc.placed) continue;
        const d = Math.hypot(p.x - pc.x, p.y - pc.y);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      if (best >= 0 && bd <= hitR) {
        dragIdx = best;
        const pc = pieces[best];
        dragOffX = pc.x - p.x;
        dragOffY = pc.y - p.y;
        pc.pop = 0;
        started = true;
        audio.play('tick', { pitch: 1.15, gain: 0.22 });
        // bring to front
        pieces.splice(best, 1);
        pieces.push(pc);
        dragIdx = pieces.length - 1;
      }
    };
    pointer.onMove = (p) => {
      if (dragIdx < 0 || state !== 'play') return;
      const pc = pieces[dragIdx];
      pc.x = clamp(p.x + dragOffX, 8, W - 8);
      pc.y = clamp(p.y + dragOffY, 8, H - 8);
    };
    pointer.onUp = () => {
      if (dragIdx < 0 || state !== 'play') return;
      const idx = dragIdx;
      dragIdx = -1;
      const pc = pieces[idx];
      const snapR = Math.min(cellW, cellH) * 0.36;
      if (Math.hypot(pc.x - pc.tx, pc.y - pc.ty) <= snapR) {
        pc.placed = true;
        pc.x = pc.tx;
        pc.y = pc.ty;
        pc.pop = 1;
        placedCount++;
        audio.play('pop', { pitch: 0.9 + placedCount * 0.035 });
        audio.play('click', { pitch: 1.4, gain: 0.1 });
        particles.burst(pc.tx, pc.ty, {
          count: 10,
          colors: ['#ffd60a', '#ffffff', '#ff9f0a'],
          speed: 190,
          life: 0.55,
          size: 3,
          gravity: 120,
          shape: 'spark',
        });
        setScore();
        api.setProgress(placedCount / totalPieces());
        if (placedCount === totalPieces()) win();
      } else {
        audio.play('drop', { pitch: 0.8, gain: 0.12 });
      }
    };

    /* --------------------------------- frame -------------------------------- */
    api.onFrame((dt, t) => {
      time = t;
      if (W !== api.stage.width || H !== api.stage.height) {
        W = api.stage.width;
        H = api.stage.height;
        layout(W, H);
        setScore();
      }
      stateT += dt;
      if (state === 'play' && started) elapsed += dt;
      if (state === 'won') {
        if (stateT > 2.0) nextStage();
      }
      for (const p of pieces) p.pop = Math.max(0, p.pop - dt * 3);
      particles.update(dt);
      draw();
    });

    function draw() {
      const w = W;
      const h = H;
      const pal = api.palette();

      // backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (pal.dark) {
        bg.addColorStop(0, '#141420');
        bg.addColorStop(1, '#1d1b2c');
      } else {
        bg.addColorStop(0, '#f3f1ea');
        bg.addColorStop(1, '#e7e2d6');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // board panel
      const boardBg = ctx.createLinearGradient(bx, by, bx, by + bh);
      if (pal.dark) {
        boardBg.addColorStop(0, '#232134');
        boardBg.addColorStop(1, '#1b1a29');
      } else {
        boardBg.addColorStop(0, '#ffffff');
        boardBg.addColorStop(1, '#f5f1e6');
      }
      roundRectPath(ctx, bx - 6, by - 6, bw + 12, bh + 12, 14);
      ctx.fillStyle = boardBg;
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // faint guide image
      if (pic) {
        ctx.save();
        roundRectPath(ctx, bx, by, bw, bh, 6);
        ctx.clip();
        ctx.globalAlpha = pal.dark ? 0.16 : 0.2;
        ctx.drawImage(pic, bx, by, bw, bh);
        ctx.restore();
        // cell grid
        ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)';
        ctx.lineWidth = 1;
        for (let c = 1; c < cols; c++) {
          ctx.beginPath();
          ctx.moveTo(bx + c * cellW, by);
          ctx.lineTo(bx + c * cellW, by + bh);
          ctx.stroke();
        }
        for (let r = 1; r < rows; r++) {
          ctx.beginPath();
          ctx.moveTo(bx, by + r * cellH);
          ctx.lineTo(bx + bw, by + r * cellH);
          ctx.stroke();
        }
      }

      // tray panel
      ctx.save();
      roundRectPath(ctx, trayX - 4, trayY, trayW + 8, trayH, 14);
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.5)';
      ctx.fill();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // pieces (placed first, then unplaced, dragging last)
      for (const p of pieces) if (p.placed) drawPiece(p, 1);
      for (const p of pieces) if (!p.placed && p !== pieces[dragIdx]) drawPiece(p, 1);
      if (dragIdx >= 0) drawPiece(pieces[dragIdx], 1.05);

      particles.draw(ctx);

      // timer text (top-right)
      const fs = clamp(w * 0.02, 12, 17);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.font = `600 ${fs}px ${FONT}`;
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.75)' : 'rgba(29,29,31,0.7)';
      ctx.fillText(
        `Puzzle ${stage + 1}/${STAGES.length}  ·  ${fmtTime(elapsed)}${bestTime ? `  ·  Best ${fmtTime(bestTime)}` : ''}`,
        w - clamp(w * 0.02, 10, 20),
        clamp(w * 0.02, 10, 20),
      );

      if (state === 'won') drawWon(pal);
    }

    function drawPiece(p: Piece, scale: number) {
      if (!pic) return;
      const dragging = p === pieces[dragIdx];
      const pw = (p.placed ? cellW : dispW) * (dragging ? 1.04 : 1) * (1 + p.pop * 0.12);
      const ph = (p.placed ? cellH : dispH) * (dragging ? 1.04 : 1) * (1 + p.pop * 0.12);
      const sx = (p.col * picW) / cols;
      const sy = (p.row * picH) / rows;
      const sw = picW / cols;
      const sh = picH / rows;
      ctx.save();
      if (!p.placed) {
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = dragging ? 22 : 8;
        ctx.shadowOffsetY = dragging ? 10 : 3;
      }
      // shadow pass
      roundRectPath(ctx, p.x - pw / 2, p.y - ph / 2, pw, ph, Math.min(pw, ph) * 0.12);
      ctx.fillStyle = '#000';
      ctx.globalAlpha = p.placed ? 0.001 : 0.9;
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRectPath(ctx, p.x - pw / 2, p.y - ph / 2, pw, ph, Math.min(pw, ph) * 0.12);
      ctx.clip();
      ctx.drawImage(pic, sx, sy, sw, sh, p.x - pw / 2, p.y - ph / 2, pw, ph);
      // subtle top highlight
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(p.x - pw / 2, p.y - ph / 2, pw, ph * 0.16);
      // inner border
      roundRectPath(ctx, p.x - pw / 2 + 1, p.y - ph / 2 + 1, pw - 2, ph - 2, Math.min(pw, ph) * 0.12);
      ctx.strokeStyle = p.placed ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.6)';
      ctx.lineWidth = dragging ? 2.4 : 1.6;
      ctx.stroke();
      ctx.restore();
      void scale;
    }

    function drawWon(pal: ReturnType<typeof api.palette>) {
      const k = easeOutBack(clamp(stateT / 0.35, 0, 1));
      const w = Math.min(W * 0.56, 380);
      const h = Math.min(H * 0.36, 150);
      const cx = W * 0.24;
      const cy = H * 0.42;
      ctx.save();
      ctx.globalAlpha = clamp(stateT / 0.2, 0, 1);
      ctx.translate(cx, cy);
      ctx.scale(k, k);
      ctx.translate(-cx, -cy);
      ctx.fillStyle = pal.dark ? 'rgba(28,26,44,0.95)' : 'rgba(255,255,255,0.97)';
      roundRectPath(ctx, cx - w / 2, cy - h / 2, w, h, 22);
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.08)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.dark ? '#f5f5f7' : '#1d1d1f';
      ctx.font = `700 ${clamp(w * 0.085, 18, 28)}px ${FONT}`;
      ctx.fillText('Puzzle complete!', cx, cy - h * 0.18);
      ctx.fillStyle = '#ffb800';
      ctx.font = `700 ${clamp(w * 0.06, 14, 20)}px ${FONT}`;
      ctx.fillText(`Time ${fmtTime(elapsed)}${bestTime ? `  ·  Best ${fmtTime(bestTime)}` : ''}`, cx, cy + h * 0.08);
      ctx.fillStyle = pal.dark ? '#a1a1a6' : '#6e6e73';
      ctx.font = `500 ${clamp(w * 0.05, 12, 16)}px ${FONT}`;
      ctx.fillText(stage + 1 >= STAGES.length ? 'Tap for a fresh puzzle' : 'Tap to start the next puzzle size', cx, cy + h * 0.3);
      ctx.restore();
    }

    void time;
    void easeOutCubic;
    void rand;
    loadStage(0);
    api.hint('Drag pieces from the tray onto the board');

    return {
      destroy() {
        pointer.onDown = undefined;
        pointer.onMove = undefined;
        pointer.onUp = undefined;
        particles.clear();
        pic = null;
      },
    };
  },
};

export default game;

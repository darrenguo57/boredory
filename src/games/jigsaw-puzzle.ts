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
  const style = ((variant % 3) + 3) % 3;
  const rnd = seeded(77 + variant * 131);
  c.save();
  if (style === 1) paintAurora(c, W, H, rnd);
  else if (style === 2) paintBlossom(c, W, H, rnd);
  else paintSunset(c, W, H, rnd);
  c.restore();
}

/* ------------------------- variant 0: sunset lake ------------------------- */
function paintSunset(c: CanvasRenderingContext2D, W: number, H: number, rnd: () => number) {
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

/* ------------------------------ variant 1: aurora ------------------------------ */
function paintAurora(c: CanvasRenderingContext2D, W: number, H: number, rnd: () => number) {
  const u = W / 480;
  // deep polar night sky
  const sky = c.createLinearGradient(0, 0, 0, H * 0.7);
  sky.addColorStop(0, '#040a22');
  sky.addColorStop(0.25, '#07183f');
  sky.addColorStop(0.5, '#0c2d5f');
  sky.addColorStop(0.78, '#124273');
  sky.addColorStop(1, '#1f5b86');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);

  // stars
  for (let i = 0; i < 120; i++) {
    const x = rnd() * W;
    const y = rnd() * H * 0.6;
    const r = (0.5 + rnd() * 1.2) * u;
    c.globalAlpha = 0.25 + rnd() * 0.7;
    c.fillStyle = rnd() > 0.8 ? '#cfe4ff' : '#ffffff';
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
  // bright sparkle stars
  for (let i = 0; i < 8; i++) {
    const x = rnd() * W;
    const y = rnd() * H * 0.52;
    const r = (2 + rnd() * 2.4) * u;
    const halo = c.createRadialGradient(x, y, 0, x, y, r * 2.4);
    halo.addColorStop(0, 'rgba(214,236,255,0.6)');
    halo.addColorStop(1, 'rgba(214,236,255,0)');
    c.fillStyle = halo;
    c.beginPath();
    c.arc(x, y, r * 2.4, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = 1.1 * u;
    c.beginPath();
    c.moveTo(x - r, y);
    c.lineTo(x + r, y);
    c.moveTo(x, y - r * 1.25);
    c.lineTo(x, y + r * 1.25);
    c.stroke();
  }

  // moon
  const mx = W * 0.8;
  const my = H * 0.15;
  const mr = H * 0.05;
  const mglow = c.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 6);
  mglow.addColorStop(0, 'rgba(200,225,255,0.5)');
  mglow.addColorStop(0.35, 'rgba(150,190,255,0.18)');
  mglow.addColorStop(1, 'rgba(120,160,255,0)');
  c.fillStyle = mglow;
  c.fillRect(mx - mr * 6, my - mr * 6, mr * 12, mr * 12);
  const moon = c.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
  moon.addColorStop(0, '#fffef4');
  moon.addColorStop(0.75, '#e8f0ff');
  moon.addColorStop(1, '#c3d6f5');
  c.fillStyle = moon;
  c.beginPath();
  c.arc(mx, my, mr, 0, TAU);
  c.fill();
  c.fillStyle = 'rgba(160,185,225,0.4)';
  for (const [dx, dy, cr] of [[-0.3, -0.15, 0.2], [0.28, 0.3, 0.15], [0.1, -0.45, 0.1]]) {
    c.beginPath();
    c.arc(mx + mr * dx, my + mr * dy, mr * cr, 0, TAU);
    c.fill();
  }

  // diffuse aurora glow
  const g1 = c.createRadialGradient(W * 0.38, H * 0.3, 0, W * 0.38, H * 0.3, W * 0.55);
  g1.addColorStop(0, 'rgba(60,230,160,0.22)');
  g1.addColorStop(0.55, 'rgba(60,200,200,0.08)');
  g1.addColorStop(1, 'rgba(60,180,200,0)');
  c.fillStyle = g1;
  c.fillRect(0, 0, W, H);
  const g2 = c.createRadialGradient(W * 0.75, H * 0.26, 0, W * 0.75, H * 0.26, W * 0.42);
  g2.addColorStop(0, 'rgba(170,110,255,0.2)');
  g2.addColorStop(1, 'rgba(170,110,255,0)');
  c.fillStyle = g2;
  c.fillRect(0, 0, W, H);

  // wavy aurora ribbon helpers
  const wave = (t: number, yMid: number, amp: number, freq: number, phase: number) =>
    yMid +
    Math.sin(t * TAU * freq + phase) * amp +
    Math.sin(t * TAU * freq * 2.3 + phase * 1.7) * amp * 0.32;
  const band = (
    yMid: number,
    amp: number,
    freq: number,
    phase: number,
    thick: number,
    top: string,
    mid: string,
    bot: string,
    alpha: number,
  ) => {
    const steps = 44;
    c.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const th = thick * (0.65 + 0.35 * Math.sin(t * TAU * freq * 1.5 + phase * 0.7));
      const y = wave(t, yMid, amp, freq, phase) - th * 0.5;
      if (i === 0) c.moveTo(t * W, y);
      else c.lineTo(t * W, y);
    }
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const th = thick * (0.65 + 0.35 * Math.sin(t * TAU * freq * 1.5 + phase * 0.7));
      c.lineTo(t * W, wave(t, yMid, amp, freq, phase) + th * 0.5);
    }
    c.closePath();
    const g = c.createLinearGradient(0, yMid - amp * 1.35 - thick * 0.6, 0, yMid + amp * 1.35 + thick * 0.6);
    g.addColorStop(0, top);
    g.addColorStop(0.5, mid);
    g.addColorStop(1, bot);
    c.globalAlpha = alpha;
    c.fillStyle = g;
    c.fill();
    c.globalAlpha = 1;
  };
  // vertical curtain rays along a ribbon
  const rays = (
    yMid: number,
    amp: number,
    freq: number,
    phase: number,
    len: number,
    c0: string,
    c1: string,
    c2: string,
    count: number,
    alpha: number,
  ) => {
    for (let i = 0; i < count; i++) {
      const t = (i + rnd() * 0.7) / count;
      const x = t * W;
      const y = wave(t, yMid, amp, freq, phase);
      const hh = len * (0.45 + rnd() * 0.9);
      const ww = (1.4 + rnd() * 3.6) * u;
      const g = c.createLinearGradient(0, y - hh, 0, y + hh * 0.3);
      g.addColorStop(0, c0);
      g.addColorStop(0.55, c1);
      g.addColorStop(1, c2);
      c.globalAlpha = alpha * (0.5 + rnd() * 0.6);
      c.fillStyle = g;
      c.fillRect(x - ww / 2, y - hh, ww, hh * 1.3);
    }
    c.globalAlpha = 1;
  };

  // soft veils first
  band(H * 0.34, H * 0.07, 0.9, 0.5, H * 0.22, 'rgba(40,220,150,0)', 'rgba(40,220,150,0.2)', 'rgba(40,160,220,0)', 0.9);
  band(H * 0.27, H * 0.08, 1.1, 3.4, H * 0.2, 'rgba(150,90,255,0)', 'rgba(150,90,255,0.18)', 'rgba(255,100,190,0)', 0.9);
  // purple ribbon
  band(H * 0.24, H * 0.075, 0.85, 3.6, H * 0.12, 'rgba(140,90,255,0)', 'rgba(165,110,255,0.5)', 'rgba(255,105,190,0.12)', 1);
  // main green ribbon
  band(H * 0.34, H * 0.07, 1.15, 0.6, H * 0.15, 'rgba(40,255,160,0)', 'rgba(58,245,165,0.55)', 'rgba(80,200,255,0.1)', 1);
  // cyan ribbon
  band(H * 0.43, H * 0.055, 1.5, 2.4, H * 0.1, 'rgba(70,225,255,0)', 'rgba(80,225,255,0.4)', 'rgba(60,150,255,0.06)', 1);
  // thin pink wisp
  band(H * 0.3, H * 0.06, 1.8, 4.4, H * 0.05, 'rgba(255,125,205,0)', 'rgba(255,125,205,0.4)', 'rgba(255,125,205,0)', 1);
  // curtain rays
  rays(H * 0.33, H * 0.07, 1.15, 0.6, H * 0.19, 'rgba(60,255,180,0)', 'rgba(85,250,175,0.34)', 'rgba(80,220,255,0)', 30, 1);
  rays(H * 0.25, H * 0.075, 0.85, 3.6, H * 0.16, 'rgba(150,95,255,0)', 'rgba(175,120,255,0.3)', 'rgba(255,110,200,0)', 22, 0.9);
  rays(H * 0.42, H * 0.055, 1.5, 2.4, H * 0.13, 'rgba(80,225,255,0)', 'rgba(105,230,255,0.26)', 'rgba(60,150,255,0)', 20, 0.8);

  // greenish mist above the horizon
  const haze = c.createLinearGradient(0, H * 0.52, 0, H * 0.7);
  haze.addColorStop(0, 'rgba(90,200,220,0)');
  haze.addColorStop(0.55, 'rgba(110,220,230,0.22)');
  haze.addColorStop(1, 'rgba(130,200,240,0)');
  c.fillStyle = haze;
  c.fillRect(0, H * 0.52, W, H * 0.18);

  // jagged snowy range: fill snow first, then slide the rock body down to leave caps
  const ridge = (
    baseY: number,
    peakH: number,
    count: number,
    snowFrac: number,
    phase: number,
    snowA: string,
    snowB: string,
    rockA: string,
    rockB: string,
  ) => {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= count; i++) {
      const x = (i / count) * W;
      const y =
        i % 2 === 1
          ? baseY - peakH * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(i * 1.9 + phase)) + rnd() * 0.22)
          : baseY - peakH * (0.03 + 0.2 * rnd());
      pts.push({ x, y: Math.min(y, baseY) });
    }
    const lower = baseY + H * 0.03;
    c.beginPath();
    c.moveTo(0, lower);
    for (const p of pts) c.lineTo(p.x, p.y);
    c.lineTo(W, lower);
    c.closePath();
    const sg = c.createLinearGradient(0, baseY - peakH, 0, baseY);
    sg.addColorStop(0, snowA);
    sg.addColorStop(1, snowB);
    c.fillStyle = sg;
    c.fill();
    c.beginPath();
    c.moveTo(0, H);
    for (const p of pts) {
      const d = peakH * snowFrac * (0.7 + rnd() * 0.55);
      c.lineTo(p.x, p.y + d);
    }
    c.lineTo(W, H);
    c.closePath();
    const rg = c.createLinearGradient(0, baseY - peakH, 0, lower);
    rg.addColorStop(0, rockA);
    rg.addColorStop(1, rockB);
    c.fillStyle = rg;
    c.fill();
    c.strokeStyle = 'rgba(215,236,255,0.3)';
    c.lineWidth = 1.2 * u;
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.stroke();
    return pts;
  };
  ridge(H * 0.64, H * 0.2, 14, 0.42, 0.7, '#f2f8ff', '#b9d4f2', '#3a5f9a', '#1d3664');
  const nearPts = ridge(H * 0.705, H * 0.13, 12, 0.22, 2.6, '#dbe9fb', '#86a8d6', '#17305c', '#0a1631');

  // frozen lake
  const lakeTop = H * 0.67;
  const lake = c.createLinearGradient(0, lakeTop, 0, H);
  lake.addColorStop(0, '#2a6796');
  lake.addColorStop(0.18, '#154a7e');
  lake.addColorStop(0.55, '#0b2c58');
  lake.addColorStop(1, '#061a3a');
  c.fillStyle = lake;
  c.fillRect(0, lakeTop, W, H - lakeTop);
  // bright horizon line
  const hz = c.createLinearGradient(0, lakeTop - H * 0.012, 0, lakeTop + H * 0.03);
  hz.addColorStop(0, 'rgba(160,230,255,0)');
  hz.addColorStop(0.5, 'rgba(180,240,255,0.28)');
  hz.addColorStop(1, 'rgba(160,230,255,0)');
  c.fillStyle = hz;
  c.fillRect(0, lakeTop - H * 0.012, W, H * 0.042);
  // mirrored mountains
  c.fillStyle = 'rgba(6,18,42,0.5)';
  c.beginPath();
  c.moveTo(0, lakeTop);
  for (const p of nearPts) c.lineTo(p.x, lakeTop + Math.max(0, lakeTop - p.y) * 0.42);
  c.lineTo(W, lakeTop);
  c.closePath();
  c.fill();
  // aurora reflected as soft vertical sheen columns
  for (let i = 0; i < 16; i++) {
    const x = rnd() * W;
    const ww = (8 + rnd() * 24) * u;
    const hh = H * (0.1 + rnd() * 0.2);
    const col = i % 3 === 0 ? '160,110,255' : i % 3 === 1 ? '70,240,170' : '85,215,255';
    const g = c.createLinearGradient(0, lakeTop, 0, lakeTop + hh);
    g.addColorStop(0, `rgba(${col},0.22)`);
    g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.fillRect(x - ww / 2, lakeTop, ww, hh);
  }
  // broken colour ripples on the ice
  for (let i = 0; i < 40; i++) {
    const x = rnd() * W;
    const y = lakeTop + Math.pow(rnd(), 1.6) * H * 0.27;
    const rx = W * (0.015 + rnd() * 0.045);
    const ry = H * (0.006 + rnd() * 0.016);
    const col = i % 3 === 0 ? '80,245,175' : i % 3 === 1 ? '150,110,255' : '85,215,255';
    c.fillStyle = `rgba(${col},${0.09 + rnd() * 0.15})`;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, TAU);
    c.fill();
  }
  // ice cracks
  c.strokeStyle = 'rgba(190,225,255,0.24)';
  c.lineWidth = 1 * u;
  for (let i = 0; i < 6; i++) {
    let x = W * (0.08 + rnd() * 0.84);
    let y = lakeTop + H * (0.06 + rnd() * 0.2);
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (rnd() - 0.35) * W * 0.09;
      y += (rnd() - 0.3) * H * 0.035;
      c.lineTo(x, y);
    }
    c.stroke();
  }
  // water shimmer
  for (let i = 0; i < 26; i++) {
    const x = rnd() * W;
    const y = lakeTop + rnd() * (H - lakeTop);
    c.strokeStyle = `rgba(220,240,255,${0.07 + rnd() * 0.12})`;
    c.lineWidth = 1.4 * u;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + W * (0.03 + rnd() * 0.07), y);
    c.stroke();
  }

  // foreground snow banks
  const rightBank = c.createLinearGradient(0, H * 0.78, 0, H);
  rightBank.addColorStop(0, '#e3f0ff');
  rightBank.addColorStop(0.45, '#aecbe9');
  rightBank.addColorStop(1, '#7897c2');
  c.fillStyle = rightBank;
  c.beginPath();
  c.moveTo(W, H * 0.8);
  c.bezierCurveTo(W * 0.88, H * 0.79, W * 0.78, H * 0.88, W * 0.66, H);
  c.lineTo(W, H);
  c.closePath();
  c.fill();
  const leftBank = c.createLinearGradient(0, H * 0.78, 0, H);
  leftBank.addColorStop(0, '#eff7ff');
  leftBank.addColorStop(0.45, '#bcd6ef');
  leftBank.addColorStop(1, '#86a4cc');
  c.fillStyle = leftBank;
  c.beginPath();
  c.moveTo(0, H * 0.83);
  c.bezierCurveTo(W * 0.12, H * 0.8, W * 0.2, H * 0.88, W * 0.31, H * 0.97);
  c.lineTo(W * 0.36, H);
  c.lineTo(0, H);
  c.closePath();
  c.fill();
  // soft snow mounds
  for (let i = 0; i < 10; i++) {
    const onLeft = i % 2 === 0;
    const x = onLeft ? rnd() * W * 0.3 : W * (0.7 + rnd() * 0.3);
    const y = H * (0.88 + rnd() * 0.1);
    const rx = W * (0.03 + rnd() * 0.05);
    c.fillStyle = 'rgba(255,255,255,0.4)';
    c.beginPath();
    c.ellipse(x, y, rx, rx * 0.3, 0, 0, TAU);
    c.fill();
    c.fillStyle = 'rgba(120,155,200,0.25)';
    c.beginPath();
    c.ellipse(x + rx * 0.15, y + rx * 0.2, rx * 0.8, rx * 0.2, 0, 0, TAU);
    c.fill();
  }

  // snow-laden pines
  const snowPine = (x: number, baseY: number, hgt: number, tone: number) => {
    c.fillStyle = '#0c1a2c';
    c.fillRect(x - hgt * 0.025, baseY - hgt * 0.1, hgt * 0.05, hgt * 0.2);
    for (let k = 0; k < 4; k++) {
      const tierBase = baseY - hgt * (0.08 + k * 0.2);
      const hh = hgt * 0.34;
      const ww = hgt * (0.3 - k * 0.045);
      c.fillStyle = tone === 0 ? '#0e2a3d' : '#123249';
      c.beginPath();
      c.moveTo(x, tierBase - hh);
      c.lineTo(x - ww, tierBase);
      c.lineTo(x + ww, tierBase);
      c.closePath();
      c.fill();
      c.fillStyle = 'rgba(228,242,255,0.9)';
      c.beginPath();
      c.moveTo(x, tierBase - hh);
      c.lineTo(x - ww * 0.42, tierBase - hh * 0.32);
      c.quadraticCurveTo(x - ww * 0.15, tierBase - hh * 0.42, x, tierBase - hh * 0.28);
      c.quadraticCurveTo(x + ww * 0.18, tierBase - hh * 0.42, x + ww * 0.42, tierBase - hh * 0.32);
      c.closePath();
      c.fill();
    }
  };
  snowPine(W * 0.035, H * 0.865, H * 0.3, 0);
  snowPine(W * 0.1, H * 0.915, H * 0.24, 1);
  snowPine(W * 0.315, H * 0.985, H * 0.17, 0);
  snowPine(W * 0.96, H * 0.84, H * 0.33, 1);
  snowPine(W * 0.86, H * 0.89, H * 0.26, 0);
  snowPine(W * 0.775, H * 0.96, H * 0.2, 1);

  // tiny warm cabin on the left bank
  const cbx = W * 0.2;
  const cby = H * 0.975;
  const cbw = W * 0.105;
  const cbh = H * 0.072;
  const wg = c.createRadialGradient(cbx, cby - cbh * 0.5, 0, cbx, cby - cbh * 0.5, cbw * 1.8);
  wg.addColorStop(0, 'rgba(255,200,110,0.38)');
  wg.addColorStop(1, 'rgba(255,200,110,0)');
  c.fillStyle = wg;
  c.fillRect(cbx - cbw * 1.8, cby - cbh * 0.5 - cbw * 1.8, cbw * 3.6, cbw * 3.6);
  c.fillStyle = '#1c2c44';
  c.fillRect(cbx - cbw / 2, cby - cbh, cbw, cbh);
  c.fillStyle = '#2a3d5c';
  c.beginPath();
  c.moveTo(cbx, cby - cbh * 1.75);
  c.lineTo(cbx - cbw * 0.66, cby - cbh);
  c.lineTo(cbx + cbw * 0.66, cby - cbh);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(232,244,255,0.95)';
  c.beginPath();
  c.moveTo(cbx, cby - cbh * 1.75);
  c.lineTo(cbx - cbw * 0.68, cby - cbh * 0.98);
  c.lineTo(cbx - cbw * 0.36, cby - cbh * 1.1);
  c.lineTo(cbx, cby - cbh * 1.38);
  c.lineTo(cbx + cbw * 0.36, cby - cbh * 1.08);
  c.lineTo(cbx + cbw * 0.68, cby - cbh * 0.98);
  c.closePath();
  c.fill();
  c.fillStyle = '#ffd27a';
  c.fillRect(cbx - cbw * 0.16, cby - cbh * 0.76, cbw * 0.32, cbh * 0.34);
  c.fillStyle = 'rgba(255,240,190,0.9)';
  c.fillRect(cbx - cbw * 0.11, cby - cbh * 0.72, cbw * 0.13, cbh * 0.14);

  // snowfall across the whole picture
  for (let i = 0; i < 115; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = (0.6 + rnd() * 2.1) * u;
    c.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.6})`;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
  for (let i = 0; i < 14; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = (2.6 + rnd() * 2.8) * u;
    c.fillStyle = `rgba(235,245,255,${0.1 + rnd() * 0.12})`;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
}

/* ----------------------------- variant 2: sakura lane ----------------------------- */
function paintBlossom(c: CanvasRenderingContext2D, W: number, H: number, rnd: () => number) {
  const u = W / 480;
  // soft spring sky
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#b9d5f2');
  sky.addColorStop(0.2, '#dfd9f0');
  sky.addColorStop(0.38, '#ffe2ec');
  sky.addColorStop(0.56, '#fff2e0');
  sky.addColorStop(0.72, '#ffe9d8');
  sky.addColorStop(1, '#ffdfd0');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);

  // warm sun glow
  const snx = W * 0.74;
  const sny = H * 0.16;
  const sg = c.createRadialGradient(snx, sny, 0, snx, sny, H * 0.55);
  sg.addColorStop(0, 'rgba(255,252,238,0.95)');
  sg.addColorStop(0.18, 'rgba(255,240,225,0.55)');
  sg.addColorStop(0.5, 'rgba(255,220,225,0.18)');
  sg.addColorStop(1, 'rgba(255,215,225,0)');
  c.fillStyle = sg;
  c.fillRect(0, 0, W, H);
  const sd = c.createRadialGradient(snx, sny, 0, snx, sny, H * 0.055);
  sd.addColorStop(0, '#fffdf2');
  sd.addColorStop(0.7, '#fff3d8');
  sd.addColorStop(1, 'rgba(255,238,205,0)');
  c.fillStyle = sd;
  c.beginPath();
  c.arc(snx, sny, H * 0.055, 0, TAU);
  c.fill();

  // soft clouds
  for (let i = 0; i < 7; i++) {
    const cx = rnd() * W;
    const cy = H * (0.08 + rnd() * 0.3);
    const cw = W * (0.09 + rnd() * 0.12);
    c.fillStyle = i % 2 ? 'rgba(255,255,255,0.5)' : 'rgba(255,240,248,0.45)';
    c.beginPath();
    c.ellipse(cx, cy, cw, cw * 0.24, 0, 0, TAU);
    c.ellipse(cx + cw * 0.45, cy - cw * 0.12, cw * 0.6, cw * 0.2, 0, 0, TAU);
    c.ellipse(cx - cw * 0.5, cy + cw * 0.04, cw * 0.5, cw * 0.16, 0, 0, TAU);
    c.fill();
  }

  // birds
  c.strokeStyle = 'rgba(90,70,100,0.55)';
  c.lineWidth = 1.5 * u;
  c.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const bx = W * (0.16 + i * 0.05 + rnd() * 0.03);
    const by = H * (0.16 + rnd() * 0.14);
    const s = H * (0.013 + rnd() * 0.008);
    c.beginPath();
    c.moveTo(bx - s, by);
    c.quadraticCurveTo(bx - s * 0.4, by - s * 0.75, bx, by);
    c.quadraticCurveTo(bx + s * 0.4, by - s * 0.75, bx + s, by);
    c.stroke();
  }

  // layered distant hills
  const hillY = (t: number, baseY: number, amp: number, freq: number, phase: number) =>
    baseY - Math.sin(t * TAU * freq + phase) * amp - Math.sin(t * TAU * freq * 2.1 + phase * 1.3) * amp * 0.24;
  const hill = (baseY: number, amp: number, freq: number, phase: number, top: string, bot: string) => {
    const g = c.createLinearGradient(0, baseY - amp * 1.3, 0, baseY + H * 0.08);
    g.addColorStop(0, top);
    g.addColorStop(1, bot);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, H);
    for (let i = 0; i <= 64; i++) {
      const t = i / 64;
      c.lineTo(t * W, hillY(t, baseY, amp, freq, phase));
    }
    c.lineTo(W, H);
    c.closePath();
    c.fill();
  };
  hill(H * 0.5, H * 0.055, 0.85, 0.6, '#d9d1f0', '#c3bae4');
  hill(H * 0.555, H * 0.06, 1.1, 2.1, '#cdb4e4', '#b79bd6');
  hill(H * 0.615, H * 0.05, 1.5, 4.0, '#b3d2b0', '#8fb791');

  // row of tiny blossom trees along the nearest ridge
  for (let i = 0; i < 26; i++) {
    const t = (i + rnd() * 0.6) / 26;
    const x = t * W;
    const y = hillY(t, H * 0.615, H * 0.05, 1.5, 4.0);
    const r = (3 + rnd() * 4) * u;
    c.fillStyle = 'rgba(110,80,105,0.55)';
    c.fillRect(x - r * 0.12, y - r * 0.25, r * 0.24, r * 1.15);
    c.fillStyle = i % 3 === 0 ? 'rgba(240,150,190,0.85)' : i % 3 === 1 ? 'rgba(255,180,210,0.85)' : 'rgba(255,205,225,0.8)';
    c.beginPath();
    c.ellipse(x, y - r * 0.45, r * 1.3, r, 0, 0, TAU);
    c.fill();
  }

  // meadow
  const groundTop = (x: number) => H * 0.63 - Math.sin((x / W) * TAU * 1.3 + 0.8) * H * 0.012;
  const mg = c.createLinearGradient(0, H * 0.6, 0, H);
  mg.addColorStop(0, '#b6d9a4');
  mg.addColorStop(0.35, '#9ccb92');
  mg.addColorStop(0.75, '#84b985');
  mg.addColorStop(1, '#6da578');
  c.fillStyle = mg;
  c.beginPath();
  c.moveTo(0, H);
  for (let i = 0; i <= 48; i++) {
    const x = (i / 48) * W;
    c.lineTo(x, groundTop(x));
  }
  c.lineTo(W, H);
  c.closePath();
  c.fill();

  // grass tufts
  for (let i = 0; i < 90; i++) {
    const x = rnd() * W;
    const y = H * (0.66 + rnd() * 0.32);
    const len = (4 + rnd() * 8) * u;
    const lean = (rnd() - 0.5) * len * 0.7;
    c.strokeStyle = i % 3 === 0 ? 'rgba(220,245,190,0.32)' : 'rgba(70,130,85,0.32)';
    c.lineWidth = 1.2 * u;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + lean * 0.4, y - len * 0.6, x + lean, y - len);
    c.stroke();
  }

  // winding path running to the vanishing point
  const vpX = W * 0.52;
  const vpY = H * 0.6;
  const pcx = (t: number) => vpX + Math.sin(t * Math.PI * 1.1) * W * 0.085 - t * W * 0.03;
  const pcy = (t: number) => vpY + (H - vpY) * t;
  const phw = (t: number) => W * (0.02 + 0.17 * Math.pow(t, 1.3));
  const PN = 34;
  const pathMid: { x: number; y: number; hw: number }[] = [];
  for (let i = 0; i <= PN; i++) {
    const t = i / PN;
    pathMid.push({ x: pcx(t), y: pcy(t), hw: phw(t) });
  }
  // grass shoulder beside the path
  c.fillStyle = 'rgba(88,136,92,0.5)';
  c.beginPath();
  pathMid.forEach((p, i) => (i ? c.lineTo(p.x - p.hw * 1.14, p.y) : c.moveTo(p.x - p.hw * 1.14, p.y)));
  for (let i = PN; i >= 0; i--) c.lineTo(pathMid[i].x + pathMid[i].hw * 1.14, pathMid[i].y);
  c.closePath();
  c.fill();
  // sandy surface
  const pg = c.createLinearGradient(0, vpY, 0, H);
  pg.addColorStop(0, '#fff0e0');
  pg.addColorStop(0.3, '#f9dcc9');
  pg.addColorStop(0.7, '#efc7b2');
  pg.addColorStop(1, '#e3b09c');
  c.fillStyle = pg;
  c.beginPath();
  pathMid.forEach((p, i) => (i ? c.lineTo(p.x - p.hw, p.y) : c.moveTo(p.x - p.hw, p.y)));
  for (let i = PN; i >= 0; i--) c.lineTo(pathMid[i].x + pathMid[i].hw, pathMid[i].y);
  c.closePath();
  c.fill();
  // bright path edges
  c.strokeStyle = 'rgba(255,250,242,0.65)';
  c.lineWidth = 1.6 * u;
  c.beginPath();
  pathMid.forEach((p, i) => (i ? c.lineTo(p.x - p.hw, p.y) : c.moveTo(p.x - p.hw, p.y)));
  c.stroke();
  c.beginPath();
  pathMid.forEach((p, i) => (i ? c.lineTo(p.x + p.hw, p.y) : c.moveTo(p.x + p.hw, p.y)));
  c.stroke();
  // two ruts converging into the distance
  c.strokeStyle = 'rgba(190,140,125,0.35)';
  c.lineWidth = 1.4 * u;
  for (let k = -1; k <= 1; k += 2) {
    c.beginPath();
    pathMid.forEach((p, i) => {
      const x = p.x + p.hw * k * 0.42;
      if (i) c.lineTo(x, p.y);
      else c.moveTo(x, p.y);
    });
    c.stroke();
  }
  // sunlit pebbles / patches on the path
  for (let i = 0; i < 16; i++) {
    const t = Math.pow(rnd(), 0.8);
    const x = pcx(t) + (rnd() - 0.5) * phw(t) * 1.3;
    const y = pcy(t);
    const rx = W * (0.012 + 0.035 * t) * (0.6 + rnd() * 0.8);
    c.fillStyle = `rgba(255,246,238,${0.25 + rnd() * 0.3})`;
    c.beginPath();
    c.ellipse(x, y, rx, rx * 0.32, 0, 0, TAU);
    c.fill();
  }

  // fallen petals on the path and the grass
  const petalCols = ['#ffb4d2', '#ff9fc6', '#ffd2e5', '#ffe4ef', '#ffc2dc', '#ff8fbc'];
  const petal = (x: number, y: number, r: number, rot: number, col: string, alpha: number) => {
    c.globalAlpha = alpha;
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, r, r * 0.55, rot, 0, TAU);
    c.fill();
    c.globalAlpha = alpha * 0.5;
    c.fillStyle = '#fff6fa';
    c.beginPath();
    c.ellipse(x - r * 0.2, y - r * 0.08, r * 0.42, r * 0.22, rot, 0, TAU);
    c.fill();
    c.globalAlpha = 1;
  };
  for (let i = 0; i < 70; i++) {
    const t = Math.pow(rnd(), 0.7);
    const side = rnd() > 0.5 ? 1 : -1;
    const x = pcx(t) + side * phw(t) * (0.15 + rnd() * 1.05);
    const y = pcy(t);
    petal(
      x,
      y,
      (1.6 + rnd() * 2.6) * u * (0.55 + t * 0.6),
      rnd() * TAU * 0.25 - 0.1,
      petalCols[Math.floor(rnd() * petalCols.length)],
      0.65 + rnd() * 0.3,
    );
  }
  for (let i = 0; i < 40; i++) {
    petal(
      rnd() * W,
      H * (0.68 + rnd() * 0.3),
      (1.4 + rnd() * 2.2) * u,
      rnd() * TAU * 0.3,
      petalCols[Math.floor(rnd() * petalCols.length)],
      0.55 + rnd() * 0.35,
    );
  }

  // row of cherry trees lining the lane
  const TREE_PAL = [
    {
      dark: ['#d76a9c', '#cf5f93', '#e07aa8'],
      mid: ['#ff97c1', '#ff86b5', '#ffa6c9'],
      light: ['#ffc0da', '#ffd0e4', '#ffb5d3'],
      hi: ['#fff0f7', '#ffe4ef', '#fff7fb'],
    },
    {
      dark: ['#e08aa8', '#d97c9e', '#e695b2'],
      mid: ['#ffb0cc', '#ffa2c2', '#ffbcd4'],
      light: ['#ffd6e6', '#ffe2ee', '#ffcbe0'],
      hi: ['#fffafc', '#fff2f8', '#ffffff'],
    },
    {
      dark: ['#cc5f96', '#c2558c', '#d86ca0'],
      mid: ['#ff8fbd', '#fb7fb0', '#ff9fc6'],
      light: ['#ffb8d5', '#ffc6de', '#ffaecf'],
      hi: ['#ffe9f3', '#ffdcea', '#fff2f8'],
    },
  ];
  const blossomTree = (x: number, baseY: number, hgt: number, palIdx: number) => {
    const pal = TREE_PAL[palIdx % TREE_PAL.length];
    // trunk
    const tw = hgt * 0.06;
    const tg = c.createLinearGradient(x - tw, 0, x + tw, 0);
    tg.addColorStop(0, '#40242e');
    tg.addColorStop(0.45, '#6d424c');
    tg.addColorStop(1, '#3a2029');
    c.fillStyle = tg;
    c.beginPath();
    c.moveTo(x - tw * 0.85, baseY);
    c.quadraticCurveTo(x - tw * 0.5, baseY - hgt * 0.25, x - tw * 0.42, baseY - hgt * 0.56);
    c.lineTo(x + tw * 0.42, baseY - hgt * 0.56);
    c.quadraticCurveTo(x + tw * 0.5, baseY - hgt * 0.25, x + tw * 0.85, baseY);
    c.closePath();
    c.fill();
    // branches
    c.strokeStyle = '#573440';
    c.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const dir = i % 2 === 0 ? -1 : 1;
      const k = Math.floor(i / 2);
      const reach = hgt * (0.2 + k * 0.16);
      const tipX = x + dir * reach * (0.85 + rnd() * 0.3);
      const tipY = baseY - hgt * (0.62 + k * 0.08 + rnd() * 0.08);
      c.lineWidth = hgt * (0.034 - i * 0.005);
      c.beginPath();
      c.moveTo(x + dir * tw * 0.2, baseY - hgt * 0.5);
      c.quadraticCurveTo(x + dir * reach * 0.35, baseY - hgt * 0.66, tipX, tipY);
      c.stroke();
    }
    // layered blossom canopy
    const ccy = baseY - hgt * 0.76;
    const crx = hgt * 0.42;
    const cry = hgt * 0.24;
    const blob = (bx: number, by: number, rx: number, ry: number, col: string, a: number) => {
      c.globalAlpha = a;
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(bx, by, rx, ry, 0, 0, TAU);
      c.fill();
    };
    // shadow layer, sitting slightly lower
    for (let i = 0; i < 12; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd());
      const bx = x + Math.cos(a) * crx * 0.82 * rr;
      const by = ccy + cry * 0.55 + Math.sin(a) * cry * 0.65 * rr;
      const r = hgt * (0.15 + rnd() * 0.08);
      blob(bx, by, r * 1.1, r, pal.dark[i % 3], 0.95);
    }
    // mid pink mass
    for (let i = 0; i < 18; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd());
      const bx = x + Math.cos(a) * crx * 0.85 * rr;
      const by = ccy + Math.sin(a) * cry * 0.8 * rr;
      const r = hgt * (0.13 + rnd() * 0.08);
      blob(bx, by, r * 1.1, r, pal.mid[i % 3], 0.95);
    }
    // light pink, biased upward
    for (let i = 0; i < 16; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd());
      const bx = x + Math.cos(a) * crx * 0.76 * rr;
      const by = ccy - cry * 0.22 + Math.sin(a) * cry * 0.52 * rr;
      const r = hgt * (0.09 + rnd() * 0.07);
      blob(bx, by, r * 1.12, r, pal.light[i % 3], 0.95);
    }
    // bright highlights near the top
    for (let i = 0; i < 12; i++) {
      const a = rnd() * TAU;
      const rr = Math.sqrt(rnd());
      const bx = x + Math.cos(a) * crx * 0.62 * rr;
      const by = ccy - cry * 0.42 + Math.sin(a) * cry * 0.38 * rr;
      const r = hgt * (0.055 + rnd() * 0.05);
      blob(bx, by, r * 1.15, r, pal.hi[i % 3], 0.9);
    }
    // loose blossoms around the rim
    for (let i = 0; i < 22; i++) {
      const a = rnd() * TAU;
      const bx = x + Math.cos(a) * crx * (0.9 + rnd() * 0.35);
      const by = ccy + Math.sin(a) * cry * (0.85 + rnd() * 0.5) + cry * 0.25;
      const r = hgt * (0.022 + rnd() * 0.03);
      blob(bx, by, r, r, pal.light[i % 3], 0.85);
    }
    c.globalAlpha = 1;
  };
  const trees: Array<[number, number, number, number]> = [
    [0.435, 0.668, 0.27, 1],
    [0.635, 0.668, 0.29, 2],
    [0.03, 0.7, 0.37, 0],
    [0.975, 0.71, 0.39, 1],
    [0.265, 0.79, 0.53, 2],
    [0.77, 0.815, 0.55, 0],
    [0.115, 0.885, 0.68, 1],
    [0.925, 0.9, 0.7, 2],
  ];
  for (const [tx, ty, th, tp] of trees) blossomTree(W * tx, H * ty, H * th, tp);

  // drifting petals across the whole picture
  for (let i = 0; i < 95; i++) {
    const x = rnd() * W;
    const y = rnd() * H * 0.97;
    const depth = 0.55 + rnd() * 0.95;
    const r = (2.0 + rnd() * 2.6) * u * depth;
    petal(x, y, r, rnd() * TAU, petalCols[Math.floor(rnd() * petalCols.length)], 0.6 + rnd() * 0.35);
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
    let replayCount = 0;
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
      // stage picks 0/1/2 on the first run; every finished run rotates the pictures
      if (c) paintPicture(c, picW, picH, stage + replayCount);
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
      // wrapping back to the first size means the whole set was cleared once
      if (i >= STAGES.length || i < 0) replayCount++;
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

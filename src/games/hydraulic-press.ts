import type { GameApi, GameModule } from './types';
import { TAU, clamp, lerp, rand, pick, chance, seeded, easeInOutSine, easeOutCubic } from '../lib/math';
import { Particles } from '../lib/particles';

type PathSink = {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, r: number): void;
  closePath(): void;
};

function rr(p: PathSink, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2);
  p.moveTo(x + k, y);
  p.arcTo(x + w, y, x + w, y + h, k);
  p.arcTo(x + w, y + h, x, y + h, k);
  p.arcTo(x, y + h, x, y, k);
  p.arcTo(x, y, x + w, y, k);
  p.closePath();
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, rot = 0) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.35;
    const a = (i / 8) * TAU + rot;
    if (i === 0) c.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    else c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  c.closePath();
}

const ITEM_COLORS: string[][] = [
  ['#ff5d6c', '#ff8a94', '#ffb3ba', '#2f9e5b', '#1d7a44', '#1b1b1b'],
  ['#e11d2e', '#ff6b6b', '#f3f4f6', '#cbd5e1', '#9ca3af', '#ffffff'],
  ['#ffd23f', '#f59e0b', '#fde68a', '#2b2f36', '#ffffff'],
  ['#cbd5e1', '#94a3b8', '#f1f5f9', '#ffb347', '#ffffff'],
];
const SPLAT_TEXTS = ['SPLAT!', 'CRUNCH!', 'CRACK!', 'CLANG!'];

type Crack = { x: number; y: number }[];

function makeCracks(seed: number): Crack[] {
  const rnd = seeded(seed);
  const out: Crack[] = [];
  for (let c = 0; c < 5; c++) {
    const pts: Crack = [];
    let x = (rnd() - 0.5) * 0.86;
    let y = -rnd() * 0.24 - 0.74;
    const n = 4 + Math.floor(rnd() * 2);
    for (let k = 0; k < n; k++) {
      pts.push({ x, y });
      x += (rnd() - 0.5) * 0.52;
      y += 0.13 + rnd() * 0.18;
    }
    out.push(pts);
  }
  return out;
}

/* --------------------------- procedural item art -------------------------- */
function drawMelon(c: CanvasRenderingContext2D, IW: number, IH: number) {
  const rx = IW * 0.41;
  const ry = IH * 0.5;
  const cy = -ry - IH * 0.01;
  // stem
  c.strokeStyle = '#3f6b2a';
  c.lineWidth = Math.max(2, rx * 0.07);
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(rx * 0.08, cy - ry * 0.96);
  c.quadraticCurveTo(rx * 0.16, cy - ry * 1.14, rx * 0.3, cy - ry * 1.1);
  c.stroke();

  c.save();
  c.translate(0, cy);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(-rx * 0.32, -rx * 0.42, rx * 0.08, 0, 0, rx);
  g.addColorStop(0, '#9be072');
  g.addColorStop(0.45, '#4caf50');
  g.addColorStop(0.85, '#2b8a45');
  g.addColorStop(1, '#155c33');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, rx, 0, TAU);
  c.fill();
  // stripes
  c.save();
  c.beginPath();
  c.arc(0, 0, rx, 0, TAU);
  c.clip();
  c.strokeStyle = 'rgba(14, 78, 40, 0.82)';
  c.lineWidth = rx * 0.12;
  for (let i = -3; i <= 3; i++) {
    const bx = i * rx * 0.29;
    c.beginPath();
    c.moveTo(bx - rx * 0.06, -rx * 1.06);
    c.quadraticCurveTo(bx + i * rx * 0.1 + rx * 0.04, 0, bx - rx * 0.06, rx * 1.06);
    c.stroke();
  }
  // top sheen
  const sh = c.createRadialGradient(-rx * 0.36, -rx * 0.46, rx * 0.02, -rx * 0.2, -rx * 0.3, rx * 0.7);
  sh.addColorStop(0, 'rgba(255,255,255,0.55)');
  sh.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  sh.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = sh;
  c.beginPath();
  c.arc(0, 0, rx, 0, TAU);
  c.fill();
  c.restore();
  c.restore();
}

function drawCan(c: CanvasRenderingContext2D, IW: number, IH: number) {
  const w = IH * 0.56;
  const h = IH * 0.96;
  const x0 = -w / 2;
  const top = -h;
  // body
  const g = c.createLinearGradient(x0, 0, x0 + w, 0);
  g.addColorStop(0, '#8f1420');
  g.addColorStop(0.22, '#e63946');
  g.addColorStop(0.48, '#ff7b7b');
  g.addColorStop(0.72, '#d62839');
  g.addColorStop(1, '#7a0f1c');
  c.fillStyle = g;
  c.beginPath();
  rr(c, x0, top + h * 0.045, w, h * 0.915, w * 0.16);
  c.fill();
  // label
  c.save();
  c.beginPath();
  rr(c, x0, top + h * 0.045, w, h * 0.915, w * 0.16);
  c.clip();
  c.fillStyle = '#f8fafc';
  c.beginPath();
  c.moveTo(x0, top + h * 0.4);
  c.quadraticCurveTo(0, top + h * 0.54, x0 + w, top + h * 0.38);
  c.lineTo(x0 + w, top + h * 0.5);
  c.quadraticCurveTo(0, top + h * 0.66, x0, top + h * 0.52);
  c.closePath();
  c.fill();
  c.fillStyle = '#e63946';
  star(c, 0, top + h * 0.47, w * 0.14, 0.2);
  c.fill();
  c.restore();
  // top rim
  const sr = c.createLinearGradient(x0, 0, x0 + w, 0);
  sr.addColorStop(0, '#8d97a5');
  sr.addColorStop(0.35, '#f8fafc');
  sr.addColorStop(0.65, '#cbd5e1');
  sr.addColorStop(1, '#7c8797');
  c.fillStyle = sr;
  c.beginPath();
  c.ellipse(0, top + h * 0.06, w * 0.47, h * 0.05, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#b6c0cd';
  c.beginPath();
  c.ellipse(0, top + h * 0.04, w * 0.34, h * 0.028, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#eef2f7';
  c.beginPath();
  c.ellipse(-w * 0.08, top + h * 0.036, w * 0.13, h * 0.013, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#94a3b8';
  c.beginPath();
  c.ellipse(w * 0.09, top + h * 0.04, w * 0.1, h * 0.014, 0.2, 0, TAU);
  c.fill();
  // bottom rim
  c.fillStyle = '#9aa5b4';
  c.beginPath();
  c.ellipse(0, top + h * 0.955, w * 0.47, h * 0.032, 0, 0, TAU);
  c.fill();
  // highlight
  c.fillStyle = 'rgba(255,255,255,0.38)';
  c.beginPath();
  rr(c, x0 + w * 0.17, top + h * 0.12, w * 0.09, h * 0.72, w * 0.045);
  c.fill();
}

function drawToyCar(c: CanvasRenderingContext2D, IW: number, IH: number) {
  const w = IW * 0.88;
  const h = IH * 0.88;
  const x0 = -w / 2;
  const wr = h * 0.2;
  const wy = -wr;
  const bodyTop = -h * 0.66;
  const bodyBot = -h * 0.18;

  // cabin
  const cab = c.createLinearGradient(0, -h, 0, bodyTop);
  cab.addColorStop(0, '#ffe680');
  cab.addColorStop(1, '#f7b32b');
  c.fillStyle = cab;
  c.beginPath();
  c.moveTo(x0 + w * 0.17, bodyTop + h * 0.06);
  c.lineTo(x0 + w * 0.3, -h * 0.97);
  c.quadraticCurveTo(x0 + w * 0.32, -h * 1.0, x0 + w * 0.38, -h * 1.0);
  c.lineTo(x0 + w * 0.62, -h * 1.0);
  c.quadraticCurveTo(x0 + w * 0.68, -h * 1.0, x0 + w * 0.72, -h * 0.94);
  c.lineTo(x0 + w * 0.85, bodyTop + h * 0.06);
  c.closePath();
  c.fill();
  // window
  const wg = c.createLinearGradient(0, -h * 0.97, 0, bodyTop);
  wg.addColorStop(0, '#d8f1ff');
  wg.addColorStop(1, '#6aa6d8');
  c.fillStyle = wg;
  c.beginPath();
  c.moveTo(x0 + w * 0.3, bodyTop - 1);
  c.lineTo(x0 + w * 0.39, -h * 0.9);
  c.lineTo(x0 + w * 0.62, -h * 0.9);
  c.lineTo(x0 + w * 0.71, bodyTop - 1);
  c.closePath();
  c.fill();

  // body
  const bg = c.createLinearGradient(0, bodyTop, 0, bodyBot);
  bg.addColorStop(0, '#ffe066');
  bg.addColorStop(0.45, '#ffc93c');
  bg.addColorStop(1, '#e08a0b');
  c.fillStyle = bg;
  c.beginPath();
  rr(c, x0 + w * 0.02, bodyTop, w * 0.96, bodyBot - bodyTop, h * 0.16);
  c.fill();
  c.strokeStyle = 'rgba(110, 60, 0, 0.45)';
  c.lineWidth = Math.max(1.2, w * 0.014);
  c.beginPath();
  rr(c, x0 + w * 0.02, bodyTop, w * 0.96, bodyBot - bodyTop, h * 0.16);
  c.stroke();
  // body highlight
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.beginPath();
  rr(c, x0 + w * 0.08, bodyTop + h * 0.045, w * 0.8, Math.max(2, h * 0.06), h * 0.03);
  c.fill();
  // stripe
  c.fillStyle = '#2b2f36';
  c.beginPath();
  rr(c, x0 + w * 0.06, bodyTop + h * 0.26, w * 0.88, Math.max(3, h * 0.065), h * 0.03);
  c.fill();
  // headlight + tail light
  c.fillStyle = '#fffbe0';
  c.beginPath();
  c.ellipse(x0 + w * 0.93, bodyTop + h * 0.16, w * 0.045, h * 0.075, 0, 0, TAU);
  c.fill();
  c.fillStyle = '#ff6b5a';
  c.beginPath();
  c.ellipse(x0 + w * 0.07, bodyTop + h * 0.16, w * 0.035, h * 0.065, 0, 0, TAU);
  c.fill();

  // wheels
  for (const sx of [-w * 0.28, w * 0.28]) {
    const tg = c.createRadialGradient(sx - wr * 0.25, wy - wr * 0.25, wr * 0.1, sx, wy, wr);
    tg.addColorStop(0, '#4a5060');
    tg.addColorStop(0.65, '#23262f');
    tg.addColorStop(1, '#0d0f14');
    c.fillStyle = tg;
    c.beginPath();
    c.arc(sx, wy, wr, 0, TAU);
    c.fill();
    const rg = c.createRadialGradient(sx - wr * 0.2, wy - wr * 0.2, wr * 0.05, sx, wy, wr * 0.56);
    rg.addColorStop(0, '#ffffff');
    rg.addColorStop(0.6, '#c9d2de');
    rg.addColorStop(1, '#7d8799');
    c.fillStyle = rg;
    c.beginPath();
    c.arc(sx, wy, wr * 0.54, 0, TAU);
    c.fill();
    c.fillStyle = '#5b6474';
    c.beginPath();
    c.arc(sx, wy, wr * 0.2, 0, TAU);
    c.fill();
  }
}

function drawBlock(c: CanvasRenderingContext2D, IW: number, IH: number) {
  const w = IW * 0.7;
  const h = IH * 0.9;
  const x0 = -w / 2;
  const y0 = -h;
  const g = c.createLinearGradient(x0, 0, x0 + w, 0);
  g.addColorStop(0, '#7f8b9c');
  g.addColorStop(0.18, '#dfe6ef');
  g.addColorStop(0.45, '#b3bfce');
  g.addColorStop(0.75, '#7d8898');
  g.addColorStop(1, '#555e6e');
  c.fillStyle = g;
  c.beginPath();
  rr(c, x0, y0, w, h, w * 0.08);
  c.fill();
  // top face
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.beginPath();
  c.moveTo(x0 + w * 0.12, y0 + h * 0.015);
  c.lineTo(x0 + w * 0.88, y0 + h * 0.015);
  c.lineTo(x0 + w * 0.8, y0 + h * 0.1);
  c.lineTo(x0 + w * 0.2, y0 + h * 0.1);
  c.closePath();
  c.fill();
  // panel
  c.strokeStyle = 'rgba(44, 54, 70, 0.5)';
  c.lineWidth = Math.max(1.2, w * 0.018);
  c.beginPath();
  rr(c, x0 + w * 0.14, y0 + h * 0.16, w * 0.72, h * 0.44, w * 0.05);
  c.stroke();
  // hazard band
  c.save();
  c.beginPath();
  rr(c, x0 + w * 0.14, y0 + h * 0.66, w * 0.72, h * 0.17, w * 0.03);
  c.clip();
  c.fillStyle = '#facc15';
  c.fillRect(x0, y0 + h * 0.66, w, h * 0.17);
  c.fillStyle = '#1f2937';
  for (let i = -2; i < 9; i++) {
    c.beginPath();
    c.moveTo(x0 + i * w * 0.12, y0 + h * 0.83);
    c.lineTo(x0 + i * w * 0.12 + w * 0.06, y0 + h * 0.83);
    c.lineTo(x0 + i * w * 0.12 + w * 0.12, y0 + h * 0.66);
    c.lineTo(x0 + i * w * 0.12 + w * 0.06, y0 + h * 0.66);
    c.closePath();
    c.fill();
  }
  c.restore();
  // rivets
  for (const [ux, uy] of [
    [0.2, 0.24],
    [0.8, 0.24],
    [0.2, 0.52],
    [0.8, 0.52],
  ]) {
    const rx = x0 + w * ux;
    const ry = y0 + h * uy;
    const rg = c.createRadialGradient(rx - 1, ry - 1.5, 0.5, rx, ry, w * 0.035);
    rg.addColorStop(0, '#ffffff');
    rg.addColorStop(0.6, '#b5bfcb');
    rg.addColorStop(1, '#4f5968');
    c.fillStyle = rg;
    c.beginPath();
    c.arc(rx, ry, w * 0.032, 0, TAU);
    c.fill();
  }
  // shine stripe
  c.fillStyle = 'rgba(255,255,255,0.45)';
  c.beginPath();
  rr(c, x0 + w * 0.07, y0 + h * 0.09, w * 0.045, h * 0.8, w * 0.022);
  c.fill();
}

function drawItem(type: number, c: CanvasRenderingContext2D, IW: number, IH: number, k: number, cracksOn: boolean, crackSets: Crack[][]) {
  if (type === 0) drawMelon(c, IW, IH);
  else if (type === 1) drawCan(c, IW, IH);
  else if (type === 2) drawToyCar(c, IW, IH);
  else drawBlock(c, IW, IH);

  /* studio-style lighting pass: warm key light top-left, cool rim bottom-right,
     plus contact darkening at the base so the object reads as 3D rather than flat */
  c.save();
  c.globalCompositeOperation = 'source-atop';
  const light = c.createLinearGradient(-IW * 0.5, -IH * 3, IW * 0.5, 0);
  light.addColorStop(0, 'rgba(255, 250, 235, 0.30)');
  light.addColorStop(0.4, 'rgba(255, 255, 255, 0.02)');
  light.addColorStop(0.72, 'rgba(0, 0, 0, 0.10)');
  light.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
  c.fillStyle = light;
  c.fillRect(-IW, -IH * 3, IW * 2, IH * 3);
  // cool bounce light from the machine shell
  const bounce = c.createLinearGradient(0, -IH * 0.55, 0, 0);
  bounce.addColorStop(0, 'rgba(120, 170, 235, 0)');
  bounce.addColorStop(1, 'rgba(120, 170, 235, 0.16)');
  c.fillStyle = bounce;
  c.fillRect(-IW, -IH * 0.55, IW * 2, IH * 0.55);
  // specular sheen streak
  const sheen = c.createLinearGradient(-IW * 0.42, -IH * 3, -IW * 0.1, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = sheen;
  c.fillRect(-IW, -IH * 3, IW * 2, IH * 3);
  c.restore();

  if (cracksOn && k > 0.2) {
    const a = clamp((k - 0.2) / 0.5, 0, 1);
    const sets = crackSets[type];
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const pts of sets) {
      if (pts.length < 2) continue;
      c.strokeStyle = `rgba(30, 14, 20, ${0.6 * a})`;
      c.lineWidth = Math.max(1.6, IW * 0.014);
      c.beginPath();
      c.moveTo(pts[0].x * IW, pts[0].y * IH);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x * IW, pts[i].y * IH);
      c.stroke();
      c.strokeStyle = `rgba(255, 255, 255, ${0.4 * a})`;
      c.lineWidth = Math.max(0.9, IW * 0.006);
      c.beginPath();
      c.moveTo(pts[0].x * IW + 1.4, pts[0].y * IH + 1.2);
      for (let i = 1; i < pts.length; i++) c.lineTo(pts[i].x * IW + 1.4, pts[i].y * IH + 1.2);
      c.stroke();
    }
    c.restore();
  }
}

/* ---------------------------------- game ---------------------------------- */
type MachineState = 'ready' | 'pressing' | 'crushed' | 'retract' | 'swap';

const PRESS_DUR = 0.36;
const CRUSH_HOLD = 0.55;
const RETRACT_DUR = 0.3;
const SWAP_DUR = 0.42;
const easeInCubic = (t: number) => t * t * t;

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const parts = new Particles(420);
    const crackSets: Crack[][] = [0, 1, 2, 3].map((i) => makeCracks(500 + i * 37));

    // layout
    let W = 0;
    let H = 0;
    let ready = false;
    let cx = 0;
    let bedY = 0;
    let bedW = 0;
    let bedH = 0;
    let floorY = 0;
    let plateW = 0;
    let plateH = 0;
    let IH = 0;
    let IW = 0;
    let gapY = 0;
    let ramUp = 0;
    let ramDown = 0;
    let colW = 0;
    let colOff = 0;
    let beamY = 0;
    let beamH = 0;
    let beamW = 0;
    let barrelBot = 0;
    let rodW = 0;
    let chipSize = 0;
    let chipGap = 0;
    let chipY = 0;
    let chipX0 = 0;

    // machine state
    let state: MachineState = 'ready';
    let stateT = 0;
    let cur = 0;
    let next = 1;
    let fromItem = 0;
    let k = 0;
    let crushed = 0;
    let best = storage.get<number>('hydraulic-press:best', 0);
    let time = 0;
    let shake = 0;
    let flash = 0;
    let splatAlpha = 0;
    let splatItem = 0;
    let floats: { text: string; t: number; life: number; color: string }[] = [];
    let rings: { t: number; life: number; maxR: number; w: number; hot: boolean }[] = [];
    let crunchT = -1;

    function layout(w: number, h: number) {
      W = w;
      H = h;
      cx = w / 2;
      bedW = Math.min(w * 0.72, h * 0.86);
      bedH = clamp(h * 0.085, 22, 70);
      bedY = h * 0.66;
      floorY = bedY + bedH;
      plateW = bedW * 0.74;
      plateH = clamp(h * 0.085, 20, 68);
      IH = clamp(h * 0.22, 46, 200);
      IW = plateW * 0.8;
      gapY = Math.max(8, h * 0.045);
      ramUp = bedY - IH - gapY;
      ramDown = bedY - IH * 0.13;
      colW = clamp(w * 0.048, 16, 42);
      colOff = bedW / 2 - colW * 0.5;
      beamY = Math.max(6, h * 0.03);
      beamH = clamp(h * 0.125, 26, 110);
      beamW = (colOff + colW * 1.6) * 2;
      barrelBot = beamY + beamH + h * 0.06;
      rodW = plateW * 0.16;
      chipSize = clamp(Math.min(w, h) * 0.1, 30, 50);
      chipGap = chipSize * 0.24;
      chipY = floorY + (h - floorY) * 0.4;
      chipX0 = cx - (4 * chipSize + 3 * chipGap) / 2 + chipSize / 2;

      parts.clear();
      floats = [];
      rings = [];
      state = 'ready';
      stateT = 0;
      cur = 0;
      next = 1;
      fromItem = 0;
      k = 0;
      crushed = 0;
      shake = 0;
      flash = 0;
      splatAlpha = 0;
      splatItem = 0;
      crunchT = -1;
      ready = true;
      api.setProgress(null);
      api.setScore('Crushed', 0, best ? best : undefined);
    }

    /* ------------------------------ machine logic --------------------------- */
    function startPress() {
      if (state !== 'ready') return;
      state = 'pressing';
      stateT = 0;
      k = 0;
      audio.play('click', { pitch: 0.72, gain: 0.12 });
      audio.noise({ freq: 180, q: 1.2, gain: 0.09, dur: 0.34, type: 'lowpass' });
      audio.tone(70, 0.34, { type: 'sawtooth', gain: 0.055, slideTo: 92 });
    }

    function emitSquash() {
      const cols = ITEM_COLORS[cur];
      const halfW = IW * 0.5 * (1 + 0.42 * k);
      const hNow = IH * (1 - 0.87 * k);
      for (const s of [-1, 1]) {
        parts.spawn({
          x: cx + s * halfW * 0.92,
          y: bedY - hNow * 0.5,
          vx: s * rand(70, 200),
          vy: rand(-170, -30),
          max: rand(0.35, 0.6),
          size: rand(2.5, 5),
          color: pick(cols),
          gravity: 950,
          drag: 0.98,
        });
      }
      if (cur === 3 && chance(0.6)) {
        parts.spawn({
          x: cx + rand(-halfW * 0.6, halfW * 0.6),
          y: bedY - hNow - 4,
          vx: rand(-140, 140),
          vy: rand(-150, -30),
          max: 0.45,
          size: 3,
          color: '#ffe27a',
          gravity: 520,
          drag: 0.97,
          shape: 'spark',
        });
      }
    }

    function impact() {
      crushed++;
      best = storage.best('hydraulic-press:best', crushed);
      api.setScore('Crushed', crushed, best ? best : undefined);
      shake = api.reducedMotion ? 0 : 1;
      api.feel.hitStop(0.11);
      api.feel.haptic(24);
      flash = 1;
      splatAlpha = 1;
      splatItem = cur;

      const ix = cx;
      const iy = bedY - IH * 0.1;
      if (cur === 0) {
        audio.play('thud', { pitch: 0.85, gain: 0.4 });
        audio.play('splash', { pitch: 0.8, gain: 0.34 });
        audio.play('crack', { pitch: 0.9, gain: 0.18 });
      } else if (cur === 1) {
        audio.play('thud', { pitch: 0.9, gain: 0.38 });
        audio.play('shatter', { pitch: 1.1, gain: 0.24 });
        audio.play('crack', { pitch: 1.25, gain: 0.2 });
      } else if (cur === 2) {
        audio.play('thud', { pitch: 0.95, gain: 0.38 });
        audio.play('crack', { pitch: 1.0, gain: 0.28 });
        audio.play('shatter', { pitch: 0.85, gain: 0.16 });
      } else {
        audio.play('thud', { pitch: 1.05, gain: 0.42 });
        audio.play('crack', { pitch: 0.8, gain: 0.24 });
        audio.tone(165, 0.5, { type: 'triangle', gain: 0.15, slideTo: 88 });
        audio.noise({ freq: 4800, q: 1.5, gain: 0.1, dur: 0.3, type: 'highpass' });
      }

      const n = api.reducedMotion ? 14 : 34;
      if (cur === 0) {
        parts.burst(ix, iy, {
          count: n,
          colors: ['#ff5d6c', '#ff8a94', '#ffb3ba', '#2f9e5b', '#1d7a44', '#1b1b1b'],
          speed: 520,
          spread: Math.PI * 1.4,
          angle: -Math.PI / 2,
          gravity: 1100,
          life: 0.9,
          size: 6,
          shape: 'circle',
        });
        parts.burst(ix, iy, { count: n, colors: ['#ff5d6c', '#ff8a94', '#ffd0d6'], speed: 300, gravity: 1100, life: 0.75, size: 5 });
      } else if (cur === 1) {
        parts.burst(ix, iy, {
          count: n,
          colors: ['#e11d2e', '#ff6b6b', '#f3f4f6', '#cbd5e1', '#9ca3af'],
          speed: 480,
          spread: Math.PI * 1.5,
          angle: -Math.PI / 2,
          gravity: 900,
          life: 0.8,
          size: 5.5,
          shape: 'square',
        });
        parts.burst(ix, iy, { count: 14, colors: ['#ffffff', '#e0f2fe', '#bae6fd'], speed: 360, gravity: 300, life: 0.7, size: 3.5 });
      } else if (cur === 2) {
        parts.burst(ix, iy, {
          count: n,
          colors: ['#ffd23f', '#f59e0b', '#fde68a', '#2b2f36', '#ffffff'],
          speed: 460,
          spread: Math.PI * 1.5,
          angle: -Math.PI / 2,
          gravity: 1000,
          life: 0.8,
          size: 6,
          shape: 'square',
        });
      } else {
        parts.burst(ix, iy, {
          count: n,
          colors: ['#fff7c2', '#ffd166', '#ff9f1c', '#ffffff'],
          speed: 620,
          spread: Math.PI * 1.6,
          angle: -Math.PI / 2,
          gravity: 520,
          life: 0.75,
          size: 3.6,
          shape: 'spark',
        });
        parts.burst(ix, iy, {
          count: 12,
          colors: ['#cbd5e1', '#94a3b8', '#f1f5f9'],
          speed: 380,
          spread: Math.PI * 1.4,
          angle: -Math.PI / 2,
          gravity: 1000,
          life: 0.7,
          size: 4.5,
          shape: 'square',
        });
      }
      floats.push({ text: SPLAT_TEXTS[cur], t: 0, life: 0.95, color: cur === 0 ? '#ff8a94' : cur === 1 ? '#ff6b6b' : cur === 2 ? '#ffd23f' : '#fff7c2' });

      // shockwave ring + dust cloud kicked up off the bed
      rings.push({ t: 0, life: 0.52, maxR: bedW * 0.72, w: Math.max(4, bedH * 0.22), hot: cur === 3 });
      rings.push({ t: 0.06, life: 0.34, maxR: bedW * 0.44, w: Math.max(2.5, bedH * 0.13), hot: true });
      parts.burst(cx, bedY - 2, {
        count: api.reducedMotion ? 6 : 18,
        colors: ['rgba(210,214,220,0.75)', 'rgba(170,178,188,0.7)', 'rgba(235,238,242,0.65)'],
        speed: 260,
        spread: Math.PI * 1.15,
        angle: -Math.PI / 2,
        gravity: -40,
        life: 1.05,
        size: 8,
        drag: 0.93,
        shape: 'circle',
      });
    }

    function updateMachine(dt: number) {
      stateT += dt;
      if (state === 'pressing') {
        const p = clamp(stateT / PRESS_DUR, 0, 1);
        k = Math.pow(p, 1.35);
        if (k > 0.2 && time - crunchT > 0.07) {
          crunchT = time;
          audio.noise({ freq: 900 + k * 1200, q: 2, gain: 0.05 + k * 0.06, dur: 0.07, type: 'bandpass' });
          emitSquash();
        }
        if (stateT >= PRESS_DUR) {
          k = 1;
          impact();
          state = 'crushed';
          stateT = 0;
        }
      } else if (state === 'crushed') {
        if (stateT >= CRUSH_HOLD) {
          state = 'retract';
          stateT = 0;
          audio.play('whoosh', { pitch: 0.7, gain: 0.11 });
        }
      } else if (state === 'retract') {
        if (stateT >= RETRACT_DUR) {
          state = 'swap';
          stateT = 0;
          fromItem = cur;
        }
      } else if (state === 'swap') {
        if (stateT >= SWAP_DUR) {
          state = 'ready';
          stateT = 0;
          cur = next;
          next = (cur + 1) % 4;
          k = 0;
          splatAlpha = 0;
          if (pointer.isDown) startPress();
        }
      }
      shake = Math.max(0, shake - dt * 22);
      flash = Math.max(0, flash - dt * 4.2);
      if (state === 'retract' || state === 'swap') splatAlpha = Math.max(0, splatAlpha - dt * 2.2);
      for (let i = floats.length - 1; i >= 0; i--) {
        floats[i].t += dt;
        if (floats[i].t >= floats[i].life) floats.splice(i, 1);
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        rings[i].t += dt;
        if (rings[i].t >= rings[i].life) rings.splice(i, 1);
      }
    }

    function chipAt(x: number, y: number) {
      for (let i = 0; i < 4; i++) {
        const x0 = chipX0 + i * (chipSize + chipGap);
        if (Math.abs(x - x0) <= chipSize * 0.56 && Math.abs(y - chipY) <= chipSize * 0.56) return i;
      }
      return -1;
    }

    function selectChip(i: number) {
      if (next === i && state === 'ready') return;
      audio.play('tick', { pitch: 0.9 + i * 0.08 });
      audio.play('drop', { pitch: 0.9 + i * 0.1, gain: 0.14 });
      next = i;
      if (state === 'ready') {
        state = 'swap';
        stateT = 0;
        fromItem = cur;
      }
    }

    pointer.onDown = (p) => {
      if (!ready) return;
      const c = chipAt(p.x, p.y);
      if (c >= 0) {
        selectChip(c);
        return;
      }
      if (state === 'ready') startPress();
    };

    /* ------------------------------- drawing -------------------------------- */
    function drawHazard(x: number, y: number, w: number, h: number, r: number, stripe: number, alpha: number) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      rr(ctx, x, y, w, h, r);
      ctx.clip();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#1b2029';
      const n = Math.ceil(w / stripe) + 3;
      for (let i = -2; i < n; i++) {
        const sx = x + i * stripe;
        ctx.beginPath();
        ctx.moveTo(sx, y + h);
        ctx.lineTo(sx + stripe * 0.5, y + h);
        ctx.lineTo(sx + stripe * 0.5 + h, y);
        ctx.lineTo(sx + h, y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawGauge(t: number, dark: boolean) {
      const gr = clamp(Math.min(W, H) * 0.055, 15, 32);
      const gx0 = cx - colOff - colW * 2.6;
      const gy0 = beamY + beamH * 1.2;
      if (gx0 - gr < 2) return;
      // pipe down to the machine
      ctx.strokeStyle = dark ? '#2c3644' : '#5b6878';
      ctx.lineWidth = Math.max(3, gr * 0.22);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx0, gy0 + gr * 0.9);
      ctx.quadraticCurveTo(gx0 + gr * 0.9, gy0 + gr * 1.5, gx0 + gr * 3, gy0 + gr * 1.55);
      ctx.stroke();
      // housing
      const hg = ctx.createLinearGradient(gx0 - gr, gy0 - gr, gx0 + gr, gy0 + gr);
      hg.addColorStop(0, '#9aa7b8');
      hg.addColorStop(0.5, '#5d6a7c');
      hg.addColorStop(1, '#2f3843');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(gx0, gy0, gr, 0, TAU);
      ctx.fill();
      // face
      const fg = ctx.createRadialGradient(gx0 - gr * 0.3, gy0 - gr * 0.3, gr * 0.1, gx0, gy0, gr * 0.82);
      fg.addColorStop(0, '#ffffff');
      fg.addColorStop(1, '#d3dbe4');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(gx0, gy0, gr * 0.8, 0, TAU);
      ctx.fill();
      // ticks
      ctx.strokeStyle = 'rgba(40, 50, 64, 0.7)';
      ctx.lineWidth = Math.max(1.2, gr * 0.06);
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (1.1 + i * 0.133);
        ctx.beginPath();
        ctx.moveTo(gx0 + Math.cos(a) * gr * 0.6, gy0 + Math.sin(a) * gr * 0.6);
        ctx.lineTo(gx0 + Math.cos(a) * gr * 0.74, gy0 + Math.sin(a) * gr * 0.74);
        ctx.stroke();
      }
      // needle
      const pressure = state === 'pressing' ? 0.2 + 0.8 * k : state === 'crushed' ? 0.88 : 0.14 + 0.03 * Math.sin(t * 2);
      const na = Math.PI * (1.1 + pressure * 0.8) + (state === 'pressing' ? Math.sin(t * 42) * 0.02 : 0);
      ctx.strokeStyle = '#e8452e';
      ctx.lineWidth = Math.max(1.6, gr * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx0 - Math.cos(na) * gr * 0.14, gy0 - Math.sin(na) * gr * 0.14);
      ctx.lineTo(gx0 + Math.cos(na) * gr * 0.58, gy0 + Math.sin(na) * gr * 0.58);
      ctx.stroke();
      ctx.fillStyle = '#2f3843';
      ctx.beginPath();
      ctx.arc(gx0, gy0, gr * 0.13, 0, TAU);
      ctx.fill();
    }

    function drawBackdrop(t: number, dark: boolean) {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      if (dark) {
        bg.addColorStop(0, '#0d131c');
        bg.addColorStop(0.55, '#1a2432');
        bg.addColorStop(1, '#0a0f16');
      } else {
        bg.addColorStop(0, '#eef2f7');
        bg.addColorStop(0.55, '#dbe3ec');
        bg.addColorStop(1, '#c2ccd8');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // corrugated wall ribs
      const rib = clamp(W * 0.024, 14, 30);
      for (let x = 0; x < W; x += rib) {
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.022)' : 'rgba(255,255,255,0.38)';
        ctx.fillRect(x, 0, rib * 0.45, floorY + 4);
        ctx.fillStyle = dark ? 'rgba(0,0,0,0.16)' : 'rgba(40, 52, 68, 0.05)';
        ctx.fillRect(x + rib * 0.45, 0, rib * 0.12, floorY + 4);
      }

      // spotlight glow behind the press
      const glow = ctx.createRadialGradient(cx, H * 0.42, 10, cx, H * 0.46, Math.max(W, H) * 0.6);
      glow.addColorStop(0, dark ? 'rgba(255, 150, 60, 0.16)' : 'rgba(255, 255, 255, 0.72)');
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // floor
      const fl = ctx.createLinearGradient(0, floorY, 0, H);
      if (dark) {
        fl.addColorStop(0, '#1d2633');
        fl.addColorStop(1, '#0b1017');
      } else {
        fl.addColorStop(0, '#a8b4c2');
        fl.addColorStop(1, '#7f8c9c');
      }
      ctx.fillStyle = fl;
      ctx.fillRect(0, floorY, W, H - floorY);
      ctx.fillStyle = dark ? 'rgba(255, 190, 110, 0.18)' : 'rgba(255,255,255,0.5)';
      ctx.fillRect(0, floorY - 1.5, W, 3);
      drawHazard(0, floorY + 3, W, clamp(H * 0.018, 5, 12), 0, clamp(W * 0.03, 16, 34), dark ? 0.32 : 0.45);

      // floor sheen under the bed
      const sh = ctx.createRadialGradient(cx, floorY + (H - floorY) * 0.35, 4, cx, floorY + (H - floorY) * 0.35, bedW * 0.72);
      sh.addColorStop(0, dark ? 'rgba(255, 170, 80, 0.1)' : 'rgba(255,255,255,0.35)');
      sh.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sh;
      ctx.fillRect(0, floorY, W, H - floorY);

      drawGauge(t, dark);
    }

    function drawPress(t: number, ramBottom: number) {
      // hydraulic hoses behind the barrel
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.strokeStyle = '#151a22';
        ctx.lineWidth = Math.max(4, rodW * 0.34);
        ctx.beginPath();
        ctx.moveTo(cx + s * rodW * 1.1, barrelBot - rodW * 1.1);
        ctx.bezierCurveTo(
          cx + s * rodW * 2.6,
          barrelBot - rodW * 1.7,
          cx + s * colOff * 0.64,
          beamY + beamH * 1.8,
          cx + s * colOff * 0.58,
          beamY + beamH,
        );
        ctx.stroke();
      }

      // columns
      for (const s of [-1, 1]) {
        const x = cx + s * colOff - colW / 2;
        const y0 = beamY + beamH * 0.2;
        const y1 = floorY + bedH * 0.22;
        const g = ctx.createLinearGradient(x, 0, x + colW, 0);
        g.addColorStop(0, '#313a47');
        g.addColorStop(0.22, '#93a1b3');
        g.addColorStop(0.5, '#66748a');
        g.addColorStop(0.82, '#3a4453');
        g.addColorStop(1, '#1f2630');
        ctx.fillStyle = g;
        ctx.beginPath();
        rr(ctx, x, y0, colW, y1 - y0, colW * 0.3);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        for (const by of [y0 + colW * 0.6, y1 - colW * 0.72]) {
          const bg = ctx.createRadialGradient(x + colW * 0.34, by - colW * 0.2, 0.5, x + colW / 2, by, colW * 0.44);
          bg.addColorStop(0, '#e8eef5');
          bg.addColorStop(0.6, '#8f9cad');
          bg.addColorStop(1, '#3c4655');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(x + colW / 2, by, colW * 0.36, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = 'rgba(20, 26, 34, 0.6)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(x + colW / 2, by, colW * 0.36, 0, TAU);
          ctx.stroke();
        }
      }

      // bed / anvil
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(cx, floorY + bedH * 0.24, bedW * 0.55, bedH * 0.28, 0, 0, TAU);
      ctx.fill();
      const bd = ctx.createLinearGradient(0, bedY, 0, bedY + bedH);
      bd.addColorStop(0, '#8b99ab');
      bd.addColorStop(0.22, '#5c6a7d');
      bd.addColorStop(0.75, '#333d4b');
      bd.addColorStop(1, '#1c232c');
      ctx.fillStyle = bd;
      ctx.beginPath();
      rr(ctx, cx - bedW / 2, bedY, bedW, bedH, bedH * 0.2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = 'rgba(226, 236, 246, 0.55)';
      ctx.beginPath();
      rr(ctx, cx - bedW / 2 + bedW * 0.02, bedY + 1, bedW * 0.96, bedH * 0.16, bedH * 0.08);
      ctx.fill();
      drawHazard(cx - bedW * 0.3, bedY + bedH * 0.56, bedW * 0.6, bedH * 0.26, bedH * 0.06, Math.max(10, bedH * 0.34), 0.95);
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#1b222c';
        ctx.beginPath();
        rr(ctx, cx + s * bedW * 0.36 - bedW * 0.07, bedY + bedH - 2, bedW * 0.14, bedH * 0.24, bedH * 0.08);
        ctx.fill();
      }

      // top beam
      const bx = cx - beamW / 2;
      const tg = ctx.createLinearGradient(0, beamY, 0, beamY + beamH);
      tg.addColorStop(0, '#a3b0c0');
      tg.addColorStop(0.16, '#5f6d80');
      tg.addColorStop(0.6, '#3c4756');
      tg.addColorStop(1, '#1f2630');
      ctx.fillStyle = tg;
      ctx.beginPath();
      rr(ctx, bx, beamY, beamW, beamH, beamH * 0.26);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = Math.max(1.6, beamH * 0.035);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx + beamH * 0.3, beamY + beamH * 0.13);
      ctx.lineTo(bx + beamW - beamH * 0.3, beamY + beamH * 0.13);
      ctx.stroke();
      drawHazard(cx - beamW * 0.27, beamY + beamH * 0.38, beamW * 0.54, beamH * 0.34, beamH * 0.07, Math.max(12, beamH * 0.34), 1);
      for (const s of [-1, 1]) {
        const bxx = cx + s * (beamW / 2 - beamH * 0.34);
        const byy = beamY + beamH * 0.28;
        const bg = ctx.createRadialGradient(bxx - 2, byy - 2, 0.5, bxx, byy, beamH * 0.22);
        bg.addColorStop(0, '#eef3f9');
        bg.addColorStop(0.6, '#8d9aab');
        bg.addColorStop(1, '#3b4553');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bxx, byy, beamH * 0.17, 0, TAU);
        ctx.fill();
      }
      // beacon lamp
      const lampX = cx + beamW * 0.4;
      const lampY = beamY + beamH * 0.2;
      const lampR = beamH * 0.12;
      ctx.fillStyle = '#141920';
      ctx.beginPath();
      ctx.arc(lampX, lampY, lampR * 1.3, 0, TAU);
      ctx.fill();
      const hot = state === 'pressing';
      const pulse = hot ? 0.65 + 0.35 * Math.sin(t * 28) : 0.35 + 0.25 * Math.sin(t * 2.6);
      const lg = ctx.createRadialGradient(lampX - lampR * 0.3, lampY - lampR * 0.3, 1, lampX, lampY, lampR);
      lg.addColorStop(0, hot ? '#fff3c4' : '#ffe08a');
      lg.addColorStop(0.5, hot ? '#ffb020' : '#d98b1a');
      lg.addColorStop(1, '#7a4a05');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(lampX, lampY, lampR, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.globalAlpha = pulse * 0.55;
      const lglow = ctx.createRadialGradient(lampX, lampY, lampR * 0.4, lampX, lampY, lampR * 4.2);
      lglow.addColorStop(0, 'rgba(255, 190, 80, 0.9)');
      lglow.addColorStop(1, 'rgba(255, 170, 60, 0)');
      ctx.fillStyle = lglow;
      ctx.beginPath();
      ctx.arc(lampX, lampY, lampR * 4.2, 0, TAU);
      ctx.fill();
      ctx.restore();

      // cylinder barrel
      const barrelTop = beamY + beamH * 0.86;
      const bwid = rodW * 2.15;
      const bgd = ctx.createLinearGradient(cx - bwid / 2, 0, cx + bwid / 2, 0);
      bgd.addColorStop(0, '#242c37');
      bgd.addColorStop(0.22, '#8a98ab');
      bgd.addColorStop(0.5, '#5c6b7f');
      bgd.addColorStop(0.82, '#343e4c');
      bgd.addColorStop(1, '#1b222c');
      ctx.fillStyle = bgd;
      ctx.beginPath();
      rr(ctx, cx - bwid / 2, barrelTop, bwid, barrelBot - barrelTop + rodW * 0.25, rodW * 0.3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      const cg = ctx.createLinearGradient(cx - bwid / 2, 0, cx + bwid / 2, 0);
      cg.addColorStop(0, '#b34d08');
      cg.addColorStop(0.3, '#ffb15c');
      cg.addColorStop(0.6, '#f97316');
      cg.addColorStop(1, '#9a3f06');
      ctx.fillStyle = cg;
      ctx.beginPath();
      rr(ctx, cx - bwid * 0.56, barrelBot - rodW * 0.55, bwid * 1.12, rodW * 0.62, rodW * 0.2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // piston rod
      const ramTop = ramBottom - plateH;
      const rodTop = barrelBot + rodW * 0.05;
      const rg = ctx.createLinearGradient(cx - rodW / 2, 0, cx + rodW / 2, 0);
      rg.addColorStop(0, '#5c6878');
      rg.addColorStop(0.22, '#eef3f9');
      rg.addColorStop(0.48, '#b9c5d3');
      rg.addColorStop(0.78, '#7f8b9c');
      rg.addColorStop(1, '#4a5462');
      ctx.fillStyle = rg;
      ctx.beginPath();
      rr(ctx, cx - rodW / 2, rodTop, rodW, Math.max(rodW * 0.3, ramTop - rodTop + 2), rodW * 0.1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      const sheen = Math.sin(t * 1.1) * rodW * 0.2;
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      rr(ctx, cx + sheen - rodW * 0.05, rodTop + 3, rodW * 0.1, Math.max(0, ramTop - rodTop - 6), rodW * 0.05);
      ctx.fill();

      // ram plate
      const px0 = cx - plateW / 2;
      const pg = ctx.createLinearGradient(0, ramTop, 0, ramTop + plateH);
      pg.addColorStop(0, '#b3c0cf');
      pg.addColorStop(0.16, '#6d7c90');
      pg.addColorStop(0.62, '#414d5e');
      pg.addColorStop(1, '#232a35');
      ctx.fillStyle = pg;
      ctx.beginPath();
      rr(ctx, px0, ramTop, plateW, plateH, plateH * 0.18);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = Math.max(1.5, plateH * 0.04);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px0 + plateH * 0.3, ramTop + plateH * 0.14);
      ctx.lineTo(px0 + plateW - plateH * 0.3, ramTop + plateH * 0.14);
      ctx.stroke();
      drawHazard(px0 + plateW * 0.14, ramTop + plateH * 0.62, plateW * 0.72, plateH * 0.24, plateH * 0.06, Math.max(10, plateH * 0.32), 0.95);
      for (const s of [-1, 1]) {
        const bxx = cx + s * plateW * 0.4;
        const byy = ramTop + plateH * 0.46;
        const bg = ctx.createRadialGradient(bxx - 1.5, byy - 1.5, 0.4, bxx, byy, plateH * 0.18);
        bg.addColorStop(0, '#f2f6fa');
        bg.addColorStop(0.6, '#909daf');
        bg.addColorStop(1, '#3c4655');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bxx, byy, plateH * 0.14, 0, TAU);
        ctx.fill();
      }
    }

    function drawSplat() {
      if (splatAlpha <= 0.01) return;
      const p = splatItem;
      const pal =
        p === 0
          ? ['#ff4d5e', '#ff8a94', '#2f9e5b']
          : p === 1
            ? ['#e63946', '#cbd5e1', '#f8fafc']
            : p === 2
              ? ['#ffd23f', '#f59e0b', '#2b2f36']
              : ['#94a3b8', '#cbd5e1', '#64748b'];
      ctx.save();
      ctx.translate(cx, bedY - 1);
      ctx.globalAlpha = splatAlpha * 0.9;
      ctx.fillStyle = pal[0];
      ctx.beginPath();
      ctx.ellipse(0, 0, IW * 0.56, IH * 0.095, 0, 0, TAU);
      ctx.fill();
      const rnd = seeded(70 + p * 13);
      for (let i = 0; i < 16; i++) {
        const a = rnd() * TAU;
        const d = (0.32 + rnd() * 0.62) * IW * 0.66;
        const bx = Math.cos(a) * d;
        const by = Math.sin(a) * d * 0.2;
        ctx.fillStyle = pal[i % pal.length];
        ctx.beginPath();
        ctx.ellipse(bx, by, IW * (0.02 + rnd() * 0.055), IH * (0.014 + rnd() * 0.03), 0, 0, TAU);
        ctx.fill();
      }
      if (p === 0) {
        ctx.fillStyle = '#1b1b1b';
        for (let i = 0; i < 9; i++) {
          const bx = (rnd() - 0.5) * IW * 0.85;
          const by = (rnd() - 0.5) * IH * 0.11;
          ctx.beginPath();
          ctx.ellipse(bx, by, IW * 0.014, IH * 0.024, 0.4, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    function drawItemAt(itemIdx: number, xOff: number, kk: number, alpha: number) {
      if (alpha <= 0.01) return;
      const sx = 1 + 0.42 * kk;
      const sy = 1 - 0.87 * kk;
      const jitter = state === 'pressing' && kk > 0.7 && !api.reducedMotion ? rand(-1, 1) * (kk - 0.7) * 6 : 0;
      // contact shadow on the bed
      ctx.save();
      ctx.globalAlpha = alpha * (0.28 + 0.2 * kk);
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.beginPath();
      ctx.ellipse(cx + xOff, bedY + 1, IW * 0.4 * sx, Math.max(3, IH * 0.045), 0, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx + xOff + jitter, bedY);
      ctx.scale(sx, sy);
      drawItem(itemIdx, ctx, IW, IH, kk, true, crackSets);
      ctx.restore();
    }

    function drawChips(dark: boolean) {
      const sel = state === 'swap' ? next : cur;
      for (let i = 0; i < 4; i++) {
        const x = chipX0 + i * (chipSize + chipGap);
        const isSel = i === sel;
        const s = chipSize * (isSel ? 1.06 : 0.94);
        const y = chipY + (isSel ? -chipSize * 0.05 : 0);
        ctx.save();
        ctx.fillStyle = isSel
          ? dark
            ? 'rgba(52, 62, 78, 0.98)'
            : 'rgba(255,255,255,0.98)'
          : dark
            ? 'rgba(26, 33, 44, 0.86)'
            : 'rgba(255,255,255,0.74)';
        ctx.beginPath();
        rr(ctx, x - s / 2, y - s / 2, s, s, s * 0.26);
        ctx.fill();
        ctx.strokeStyle = isSel ? '#f97316' : dark ? 'rgba(255,255,255,0.16)' : 'rgba(40, 50, 70, 0.2)';
        ctx.lineWidth = isSel ? Math.max(2.6, s * 0.07) : 1.5;
        ctx.beginPath();
        rr(ctx, x - s / 2, y - s / 2, s, s, s * 0.26);
        ctx.stroke();
        // mini item preview
        ctx.save();
        ctx.beginPath();
        rr(ctx, x - s / 2 + 2.5, y - s / 2 + 2.5, s - 5, s - 5, s * 0.22);
        ctx.clip();
        ctx.translate(x, y + s * 0.37);
        drawItem(i, ctx, s * 0.86, s * 0.56, 0, false, crackSets);
        ctx.restore();
        ctx.restore();
      }
    }

    function drawRings() {
      for (const rg of rings) {
        const kk = clamp(rg.t / rg.life, 0, 1);
        const e = easeOutCubic(kk);
        ctx.save();
        ctx.globalAlpha = (1 - kk) * 0.7;
        ctx.strokeStyle = rg.hot ? '#ffc76b' : '#dbe6f2';
        ctx.lineWidth = Math.max(1.5, rg.w * (1 - kk));
        ctx.beginPath();
        ctx.ellipse(cx, bedY - 3, rg.maxR * e, rg.maxR * e * 0.3, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawFloats() {
      const fs = clamp(IW * 0.17, 20, 56);
      for (const f of floats) {
        const kk = clamp(f.t / f.life, 0, 1);
        const pop = 1 + 0.35 * Math.sin(Math.min(1, f.t / 0.16) * Math.PI);
        const x = cx;
        const y = bedY - IH * 0.5 - easeOutCubic(kk) * IH * 0.55;
        ctx.save();
        ctx.globalAlpha = 1 - kk * kk;
        ctx.translate(x, y);
        ctx.rotate(-0.06);
        ctx.scale(pop, pop);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `900 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.lineWidth = fs * 0.22;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(14, 18, 26, 0.88)';
        ctx.strokeText(f.text, 0, 0);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, 0, 0);
        ctx.restore();
      }
    }

    function drawPressCue(t: number) {
      if (state !== 'ready') return;
      const ramTopUp = ramUp - plateH;
      const gapTop = barrelBot;
      const gapBot = ramTopUp;
      if (gapBot - gapTop < 20) return;
      const cy0 = (gapTop + gapBot) / 2;
      const fs = clamp(Math.min(W, H) * 0.034, 11, 17);
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.6);
      const label = 'TAP TO PRESS';
      ctx.save();
      ctx.globalAlpha = 0.62 + 0.38 * pulse;
      ctx.font = `800 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(label).width;
      const pw = tw + fs * 2.0;
      const ph = fs * 1.95;
      ctx.fillStyle = 'rgba(14, 20, 30, 0.88)';
      ctx.beginPath();
      rr(ctx, cx - pw / 2, cy0 - ph / 2, pw, ph, ph / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      rr(ctx, cx - pw / 2, cy0 - ph / 2, pw, ph, ph / 2);
      ctx.stroke();
      ctx.fillStyle = '#fff7ed';
      ctx.fillText(label, cx, cy0 + 0.5);
      ctx.restore();
    }

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== W || h !== H) layout(w, h);
      if (!ready) return;

      if (api.keys.consume('Space', 'Enter')) {
        if (state === 'ready') startPress();
      }
      updateMachine(dt);
      parts.update(dt);

      const pal = api.palette();
      const dark = pal.dark;

      // screen shake
      let shx = 0;
      let shy = 0;
      if (shake > 0.01) {
        const amp = shake * clamp(Math.min(W, H) * 0.014, 3, 9);
        shx = Math.sin(t * 97) * amp;
        shy = Math.cos(t * 83) * amp * 0.8;
      }

      // ram position and squash amount from the state machine
      let ramBottom = ramUp;
      let itemK = 0;
      if (state === 'pressing') {
        ramBottom = lerp(ramUp, ramDown, k);
        itemK = k;
      } else if (state === 'crushed') {
        ramBottom = ramDown;
        itemK = 1;
      } else if (state === 'retract') {
        ramBottom = lerp(ramDown, ramUp, easeInOutSine(clamp(stateT / RETRACT_DUR, 0, 1)));
        itemK = 1;
      } else if (state === 'swap') {
        ramBottom = ramUp;
        itemK = 1;
      }

      ctx.save();
      ctx.translate(shx, shy);

      drawBackdrop(t, dark);
      drawPress(t, ramBottom);
      drawSplat();
      drawRings();

      if (state === 'swap') {
        const p = clamp(stateT / SWAP_DUR, 0, 1);
        const outP = clamp(p / 0.5, 0, 1);
        drawItemAt(fromItem, -easeInCubic(outP) * W * 0.66, 1, 1 - outP * 0.4);
        const inP = clamp((p - 0.32) / 0.68, 0, 1);
        drawItemAt(next, (1 - easeOutCubic(inP)) * W * 0.66, 0, 1);
      } else {
        drawItemAt(cur, 0, itemK, 1);
      }

      parts.draw(ctx);
      drawChips(dark);
      drawFloats();
      drawPressCue(t);

      ctx.restore();

      // impact flash
      if (flash > 0.01) {
        ctx.fillStyle = `rgba(255, 244, 220, ${flash * 0.42})`;
        ctx.fillRect(0, 0, W, H);
      }
    });

    api.hint('Tap or hold anywhere to crush — pick an item with the chips below!');
  },
};

export default game;

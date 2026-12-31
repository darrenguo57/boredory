import type { GameApi, GameModule } from './types';
import type { Palette } from '../lib/palette';
import {
  clamp,
  rand,
  randInt,
  chance,
  TAU,
  easeOutCubic,
  easeOutBack,
  roundRectPath,
  hexToRgba,
  seeded,
} from '../lib/math';
import { Particles } from '../lib/particles';

/* ------------------------------------------------------------------ */
/*  Fruit art — pre-rendered procedural sprites (whole + half)         */
/* ------------------------------------------------------------------ */

type FruitKind = 'watermelon' | 'orange' | 'apple' | 'lemon' | 'kiwi';

const KINDS: FruitKind[] = ['watermelon', 'orange', 'apple', 'lemon', 'kiwi'];

const FRUIT_INFO: Record<FruitKind, { juice: string[]; scale: number }> = {
  watermelon: { juice: ['#ff4d5e', '#ff8a94', '#ffd0d6'], scale: 1.14 },
  orange: { juice: ['#ff9a1f', '#ffc64d', '#ffe3a8'], scale: 1.0 },
  apple: { juice: ['#f03a3f', '#ff8a80', '#fff0c4'], scale: 0.96 },
  lemon: { juice: ['#ffe033', '#fff58a', '#f5c518'], scale: 0.94 },
  kiwi: { juice: ['#8fc93a', '#c9e87a', '#5a9a26'], scale: 0.86 },
};

const SPR = 256; // sprite canvas size (px)
const SC = 128; // sprite centre
const SR = 78; // sprite fruit radius
const K = SC / SR; // sprite-to-fruit scale factor

function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
}

function ell(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
}

function halfClip(c: CanvasRenderingContext2D, R: number) {
  c.beginPath();
  c.arc(0, 0, R, -Math.PI / 2, Math.PI / 2);
  c.closePath();
  c.clip();
}

function drawMelonWhole(c: CanvasRenderingContext2D, R: number) {
  const g = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.1, 0, 0, R);
  g.addColorStop(0, '#63d474');
  g.addColorStop(0.55, '#2f9d48');
  g.addColorStop(1, '#14602c');
  c.save();
  c.beginPath();
  c.arc(0, 0, R, 0, TAU);
  c.clip();
  c.fillStyle = g;
  c.fillRect(-R, -R, R * 2, R * 2);
  c.strokeStyle = 'rgba(11,72,32,0.7)';
  c.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    const x = i * R * 0.4;
    c.lineWidth = R * (i === 0 ? 0.2 : 0.16);
    c.beginPath();
    c.moveTo(x, -R * 1.08);
    c.bezierCurveTo(x + R * 0.16, -R * 0.4, x - R * 0.16, R * 0.4, x, R * 1.08);
    c.stroke();
  }
  c.fillStyle = 'rgba(255,255,255,0.3)';
  ell(c, -R * 0.38, -R * 0.44, R * 0.32, R * 0.16, -0.7);
  c.restore();
  c.strokeStyle = 'rgba(0,0,0,0.16)';
  c.lineWidth = R * 0.05;
  c.beginPath();
  c.arc(0, 0, R * 0.975, 0, TAU);
  c.stroke();
  c.strokeStyle = '#6b4a22';
  c.lineWidth = R * 0.09;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(R * 0.04, -R * 0.98);
  c.quadraticCurveTo(R * 0.18, -R * 1.12, R * 0.04, -R * 1.22);
  c.stroke();
}

function drawMelonHalf(c: CanvasRenderingContext2D, R: number) {
  c.save();
  halfClip(c, R);
  c.fillStyle = '#e9f6dd';
  c.fillRect(0, -R, R, R * 2);
  const g = c.createRadialGradient(R * 0.1, 0, R * 0.05, R * 0.1, 0, R * 0.84);
  g.addColorStop(0, '#ff4d5e');
  g.addColorStop(0.7, '#ff6b78');
  g.addColorStop(1, '#ff9ea6');
  c.fillStyle = g;
  dot(c, 0, 0, R * 0.82);
  c.fillStyle = '#3a1c12';
  const seeds = [
    [0.34, -0.42], [0.46, -0.2], [0.52, 0.06], [0.44, 0.3], [0.3, 0.48],
    [0.62, -0.34], [0.68, 0.18], [0.58, 0.42],
  ];
  for (const [sx, sy] of seeds) {
    const x = sx * R;
    const y = sy * R;
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(y, x));
    c.beginPath();
    c.ellipse(0, 0, R * 0.07, R * 0.04, 0, 0, TAU);
    c.fill();
    c.restore();
  }
  // pale inner rind
  c.strokeStyle = '#eef8e2';
  c.lineWidth = R * 0.1;
  c.beginPath();
  c.arc(0, 0, R * 0.845, -Math.PI / 2, Math.PI / 2);
  c.stroke();
  // green skin
  c.strokeStyle = '#2c9a45';
  c.lineWidth = R * 0.13;
  c.beginPath();
  c.arc(0, 0, R * 0.95, -Math.PI / 2, Math.PI / 2);
  c.stroke();
  c.restore();
}

function drawOrangeWhole(c: CanvasRenderingContext2D, R: number) {
  const g = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.08, 0, 0, R);
  g.addColorStop(0, '#ffc64d');
  g.addColorStop(0.5, '#ff9a1f');
  g.addColorStop(1, '#d96a0a');
  c.fillStyle = g;
  dot(c, 0, 0, R);
  const rnd = seeded(7);
  c.fillStyle = 'rgba(150,70,0,0.22)';
  for (let i = 0; i < 42; i++) {
    const a = rnd() * TAU;
    const rr = Math.sqrt(rnd()) * R * 0.9;
    dot(c, Math.cos(a) * rr, Math.sin(a) * rr, R * 0.028);
  }
  c.fillStyle = 'rgba(255,255,255,0.42)';
  ell(c, -R * 0.36, -R * 0.42, R * 0.3, R * 0.15, -0.7);
  c.strokeStyle = '#7a5a2a';
  c.lineWidth = R * 0.07;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, -R * 0.95);
  c.lineTo(R * 0.04, -R * 1.1);
  c.stroke();
  c.fillStyle = '#3f8f3a';
  c.save();
  c.translate(R * 0.1, -R * 1.05);
  c.rotate(-0.5);
  ell(c, R * 0.2, 0, R * 0.24, R * 0.11);
  c.restore();
}

function drawOrangeHalf(c: CanvasRenderingContext2D, R: number) {
  c.save();
  halfClip(c, R);
  c.fillStyle = '#fff4dd';
  c.fillRect(0, -R, R, R * 2);
  const g = c.createRadialGradient(0, 0, R * 0.05, 0, 0, R * 0.84);
  g.addColorStop(0, '#ffd27a');
  g.addColorStop(0.6, '#ffb03a');
  g.addColorStop(1, '#ff9418');
  c.fillStyle = g;
  dot(c, 0, 0, R * 0.82);
  c.strokeStyle = 'rgba(255,240,205,0.88)';
  c.lineWidth = R * 0.035;
  c.lineCap = 'round';
  for (let i = -3; i <= 3; i++) {
    const a = (i / 3.4) * 1.32;
    c.beginPath();
    c.moveTo(Math.cos(a) * R * 0.08, Math.sin(a) * R * 0.08);
    c.quadraticCurveTo(Math.cos(a) * R * 0.45, Math.sin(a) * R * 0.45, Math.cos(a) * R * 0.79, Math.sin(a) * R * 0.79);
    c.stroke();
  }
  c.fillStyle = '#fff6e6';
  dot(c, R * 0.06, 0, R * 0.07);
  c.strokeStyle = '#f08a12';
  c.lineWidth = R * 0.12;
  c.beginPath();
  c.arc(0, 0, R * 0.94, -Math.PI / 2, Math.PI / 2);
  c.stroke();
  c.restore();
}

function drawAppleWhole(c: CanvasRenderingContext2D, R: number) {
  const g = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.08, 0, 0, R);
  g.addColorStop(0, '#ff7a70');
  g.addColorStop(0.45, '#f03a3f');
  g.addColorStop(1, '#a81424');
  c.fillStyle = g;
  dot(c, 0, 0, R);
  c.fillStyle = 'rgba(255,255,255,0.34)';
  ell(c, -R * 0.4, -R * 0.38, R * 0.2, R * 0.34, 0.5);
  c.fillStyle = 'rgba(255,220,160,0.18)';
  ell(c, R * 0.45, R * 0.2, R * 0.2, R * 0.36, 0.3);
  c.strokeStyle = '#5c3a1c';
  c.lineWidth = R * 0.085;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, -R * 0.86);
  c.quadraticCurveTo(R * 0.06, -R * 1.0, R * 0.14, -R * 1.12);
  c.stroke();
  c.save();
  c.translate(R * 0.2, -R * 1.0);
  c.rotate(-0.45);
  c.fillStyle = '#3e9a44';
  ell(c, R * 0.22, 0, R * 0.26, R * 0.12);
  c.restore();
  c.save();
  c.translate(R * 0.2, -R * 1.0);
  c.rotate(-0.45);
  c.strokeStyle = 'rgba(40,110,50,0.7)';
  c.lineWidth = R * 0.03;
  c.beginPath();
  c.moveTo(R * 0.02, 0);
  c.lineTo(R * 0.42, 0);
  c.stroke();
  c.restore();
}

function drawAppleHalf(c: CanvasRenderingContext2D, R: number) {
  c.save();
  halfClip(c, R);
  const g = c.createRadialGradient(0, 0, R * 0.1, R * 0.3, 0, R);
  g.addColorStop(0, '#fff8e2');
  g.addColorStop(0.6, '#fff0c4');
  g.addColorStop(1, '#ffe3a6');
  c.fillStyle = g;
  c.fillRect(0, -R, R, R * 2);
  c.fillStyle = 'rgba(225,200,140,0.75)';
  ell(c, R * 0.32, 0, R * 0.22, R * 0.4);
  c.fillStyle = '#4a2a12';
  const seeds: [number, number, number][] = [
    [0.34, -0.2, -0.5], [0.34, 0.2, 0.5], [0.5, -0.08, -0.2], [0.5, 0.1, 0.2],
  ];
  for (const [sx, sy, rot] of seeds) {
    c.save();
    c.translate(sx * R, sy * R);
    c.rotate(rot);
    c.beginPath();
    c.ellipse(0, 0, R * 0.075, R * 0.04, 0, 0, TAU);
    c.fill();
    c.restore();
  }
  c.strokeStyle = 'rgba(255,214,196,0.75)';
  c.lineWidth = R * 0.06;
  c.beginPath();
  c.arc(0, 0, R * 0.87, -Math.PI / 2, Math.PI / 2);
  c.stroke();
  c.strokeStyle = '#d9283a';
  c.lineWidth = R * 0.12;
  c.beginPath();
  c.arc(0, 0, R * 0.94, -Math.PI / 2, Math.PI / 2);
  c.stroke();
  c.restore();
}

function drawLemonWhole(c: CanvasRenderingContext2D, R: number) {
  c.save();
  c.scale(1.02, 0.86);
  const g = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.08, 0, 0, R);
  g.addColorStop(0, '#fff58a');
  g.addColorStop(0.5, '#ffe033');
  g.addColorStop(1, '#e0ac0e');
  c.fillStyle = g;
  dot(c, 0, 0, R);
  const rnd = seeded(21);
  c.fillStyle = 'rgba(180,130,0,0.22)';
  for (let i = 0; i < 30; i++) {
    const a = rnd() * TAU;
    const rr = Math.sqrt(rnd()) * R * 0.88;
    dot(c, Math.cos(a) * rr, Math.sin(a) * rr, R * 0.03);
  }
  c.fillStyle = 'rgba(255,255,255,0.5)';
  ell(c, -R * 0.36, -R * 0.4, R * 0.28, R * 0.14, -0.6);
  c.restore();
  c.fillStyle = '#e8c21c';
  ell(c, R * 0.99, 0, R * 0.13, R * 0.09);
  ell(c, -R * 0.99, 0, R * 0.13, R * 0.09);
}

function drawLemonHalf(c: CanvasRenderingContext2D, R: number) {
  c.save();
  halfClip(c, R);
  c.fillStyle = '#fffbe6';
  c.fillRect(0, -R, R, R * 2);
  const g = c.createRadialGradient(0, 0, R * 0.05, 0, 0, R * 0.84);
  g.addColorStop(0, '#fff7a0');
  g.addColorStop(0.55, '#ffe94d');
  g.addColorStop(1, '#ffd426');
  c.fillStyle = g;
  dot(c, 0, 0, R * 0.82);
  c.strokeStyle = 'rgba(255,253,230,0.9)';
  c.lineWidth = R * 0.035;
  c.lineCap = 'round';
  for (let i = -3; i <= 3; i++) {
    const a = (i / 3.4) * 1.32;
    c.beginPath();
    c.moveTo(Math.cos(a) * R * 0.08, Math.sin(a) * R * 0.08);
    c.quadraticCurveTo(Math.cos(a) * R * 0.45, Math.sin(a) * R * 0.45, Math.cos(a) * R * 0.79, Math.sin(a) * R * 0.79);
    c.stroke();
  }
  c.fillStyle = '#fffbe6';
  dot(c, R * 0.06, 0, R * 0.07);
  c.strokeStyle = '#f2c516';
  c.lineWidth = R * 0.12;
  c.beginPath();
  c.arc(0, 0, R * 0.94, -Math.PI / 2, Math.PI / 2);
  c.stroke();
  c.restore();
}

function drawKiwiWhole(c: CanvasRenderingContext2D, R: number) {
  const g = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.08, 0, 0, R);
  g.addColorStop(0, '#b07a45');
  g.addColorStop(0.55, '#8a5a2c');
  g.addColorStop(1, '#5c3a18');
  c.fillStyle = g;
  dot(c, 0, 0, R);
  const rnd = seeded(31);
  for (let i = 0; i < 60; i++) {
    const a = rnd() * TAU;
    const rr = Math.sqrt(rnd()) * R * 0.92;
    c.fillStyle = rnd() > 0.5 ? 'rgba(220,180,120,0.35)' : 'rgba(70,40,15,0.35)';
    dot(c, Math.cos(a) * rr, Math.sin(a) * rr, R * 0.026);
  }
  c.fillStyle = 'rgba(255,255,255,0.2)';
  ell(c, -R * 0.35, -R * 0.42, R * 0.28, R * 0.14, -0.65);
  c.strokeStyle = '#4f3315';
  c.lineWidth = R * 0.09;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(0, -R * 0.94);
  c.lineTo(-R * 0.03, -R * 1.08);
  c.stroke();
}

function drawKiwiHalf(c: CanvasRenderingContext2D, R: number) {
  c.save();
  halfClip(c, R);
  c.fillStyle = '#d9e6a8';
  c.fillRect(0, -R, R, R * 2);
  const g = c.createRadialGradient(R * 0.18, 0, R * 0.05, R * 0.18, 0, R * 0.88);
  g.addColorStop(0, '#c9e87a');
  g.addColorStop(0.45, '#8fc93a');
  g.addColorStop(1, '#5a9a26');
  c.fillStyle = g;
  dot(c, 0, 0, R * 0.88);
  c.strokeStyle = 'rgba(230,245,170,0.35)';
  c.lineWidth = R * 0.025;
  for (let i = -3; i <= 3; i++) {
    const a = (i / 4) * 1.15;
    c.beginPath();
    c.moveTo(R * 0.2, 0);
    c.lineTo(Math.cos(a) * R * 0.84, Math.sin(a) * R * 0.84);
    c.stroke();
  }
  c.fillStyle = '#f4f7dc';
  ell(c, R * 0.16, 0, R * 0.2, R * 0.34);
  c.fillStyle = '#1d1a12';
  for (let i = -4; i <= 4; i++) {
    const a = (i / 4.6) * 1.2;
    const rr = R * 0.42;
    c.save();
    c.translate(R * 0.2 + Math.cos(a) * rr, Math.sin(a) * rr);
    c.rotate(a);
    c.beginPath();
    c.ellipse(0, 0, R * 0.06, R * 0.032, 0, 0, TAU);
    c.fill();
    c.restore();
  }
  c.strokeStyle = '#7a5026';
  c.lineWidth = R * 0.08;
  c.beginPath();
  c.arc(0, 0, R * 0.96, -Math.PI / 2, Math.PI / 2);
  c.stroke();
  c.restore();
}

function makeSprite(draw: (c: CanvasRenderingContext2D, R: number) => void): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = SPR;
  cv.height = SPR;
  const c = cv.getContext('2d');
  if (c) {
    c.translate(SC, SC);
    draw(c, SR);
  }
  return cv;
}

function buildSprites(): Record<FruitKind, { whole: HTMLCanvasElement; half: HTMLCanvasElement }> {
  return {
    watermelon: { whole: makeSprite(drawMelonWhole), half: makeSprite(drawMelonHalf) },
    orange: { whole: makeSprite(drawOrangeWhole), half: makeSprite(drawOrangeHalf) },
    apple: { whole: makeSprite(drawAppleWhole), half: makeSprite(drawAppleHalf) },
    lemon: { whole: makeSprite(drawLemonWhole), half: makeSprite(drawLemonHalf) },
    kiwi: { whole: makeSprite(drawKiwiWhole), half: makeSprite(drawKiwiHalf) },
  };
}

/* ------------------------------------------------------------------ */

interface Fruit {
  kind: FruitKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vr: number;
}

interface Bomb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vr: number;
}

interface Half {
  kind: FruitKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  vr: number;
  life: number;
  alpha: number;
}

interface TrailPt {
  x: number;
  y: number;
  t: number;
}

interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
}

const ROUND = 60;
const GRAV = 0.8; // screen-heights per second^2
const MAX_LIVES = 3;
const TRAIL_LIFE = 0.24;

function segHitsCircle(x1: number, y1: number, x2: number, y2: number, cx: number, cy: number, r: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((cx - x1) * dx + (cy - y1) * dy) / l2 : 0;
  t = clamp(t, 0, 1);
  const px = x1 + dx * t;
  const py = y1 + dy * t;
  const ddx = cx - px;
  const ddy = cy - py;
  return ddx * ddx + ddy * ddy <= r * r;
}

function shuffled<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(0, i);
    const tmp = a[i];
    a[i] = a[j];
    a[j] = tmp;
  }
  return a;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const particles = new Particles(380);
    const sprites = buildSprites();

    let layoutW = 0;
    let layoutH = 0;
    let baseR = 34;

    const fruits: Fruit[] = [];
    const bombs: Bomb[] = [];
    const halves: Half[] = [];
    const texts: FloatText[] = [];
    let trail: TrailPt[] = [];

    let clock = 0;
    let phase: 'idle' | 'playing' | 'over' = 'idle';
    let overReason: 'time' | 'bomb' = 'time';
    let roundTime = 0;
    let timeLeft = ROUND;
    let score = 0;
    let lives = MAX_LIVES;
    let best = storage.get<number>('fruit-slice:best', 0);
    let newBest = false;
    let waveCount = 0;
    let spawnT = 0;
    let nextGap = 0.42;
    let overlayIn = 0;
    let shakeT = 0;
    let shakeMag = 8;
    let flash = 0;

    let slicing = false;
    let lastX = 0;
    let lastY = 0;
    let strokeSlices = 0;

    const rnd = seeded(9);
    const bokeh = Array.from({ length: 7 }, () => ({
      x: rnd(),
      y: rnd(),
      r: 0.035 + rnd() * 0.07,
      sp: 0.15 + rnd() * 0.3,
      ph: rnd() * TAU,
      a: rnd(),
    }));

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      baseR = clamp(Math.min(w, h) * 0.076, 18, 46);
    }

    function updateScore() {
      api.setScore('Score', score, best > 0 ? best : undefined);
    }

    function addText(x: number, y: number, text: string, color: string, size: number) {
      texts.push({
        x: clamp(x, 30, layoutW - 30),
        y: clamp(y, 24, layoutH - 20),
        text,
        color,
        life: 0,
        max: 0.85,
        size: clamp(size, 13, 30),
      });
    }

    function pickKinds(n: number): FruitKind[] {
      const out: FruitKind[] = [];
      const bag = shuffled(KINDS);
      for (let i = 0; i < n; i++) out.push(bag[i % bag.length]);
      return out;
    }

    function launchFruit(kind: FruitKind, apexX: number, apexY: number, tA: number, jitter: number) {
      const W = layoutW;
      const H = layoutH;
      const r = baseR * FRUIT_INFO[kind].scale;
      const g = GRAV * H;
      const y0 = H + r * 0.6;
      const rise = Math.max(0.08 * H, y0 - apexY * H);
      const v0 = Math.sqrt(2 * g * rise);
      const targetX = clamp(apexX * W, r, W - r);
      const launchX = clamp(targetX + rand(-jitter, jitter) * W, r, W - r);
      const vx = (targetX - launchX) / tA;
      fruits.push({ kind, x: launchX, y: y0, vx, vy: -v0, r, rot: rand(-0.5, 0.5), vr: rand(-1.1, 1.1) });
    }

    function launchBomb(apexX: number, apexY: number, tA: number) {
      const W = layoutW;
      const H = layoutH;
      const r = baseR * 0.92;
      const g = GRAV * H;
      const y0 = H + r * 0.6;
      const rise = Math.max(0.08 * H, y0 - apexY * H);
      const v0 = Math.sqrt(2 * g * rise);
      const targetX = clamp(apexX * W, r, W - r);
      const launchX = clamp(targetX + rand(-0.025, 0.025) * W, r, W - r);
      bombs.push({ x: launchX, y: y0, vx: (targetX - launchX) / tA, vy: -v0, r, rot: rand(0, TAU), vr: rand(-1.6, 1.6) });
    }

    function spawnWave() {
      const wave = waveCount++;
      // opening waves are hand-timed so fruit crosses the middle band ~0.9–1.8s after mount / restart
      if (wave === 0) {
        const ks = pickKinds(3);
        for (let i = 0; i < 3; i++) launchFruit(ks[i], 0.37 + i * 0.13, 0.495, 1.15, 0.012);
        nextGap = 0.42;
        return;
      }
      if (wave === 1) {
        const ks = pickKinds(2);
        launchFruit(ks[0], 0.3, 0.5, 1.1, 0.015);
        launchFruit(ks[1], 0.7, 0.505, 1.08, 0.015);
        nextGap = 1.05;
        return;
      }
      if (phase !== 'playing') {
        const n = randInt(2, 3);
        const ks = pickKinds(n);
        const slots = shuffled([0.24, 0.38, 0.5, 0.62, 0.76]).slice(0, n);
        for (let i = 0; i < n; i++) launchFruit(ks[i], slots[i], rand(0.4, 0.56), rand(1.0, 1.2), 0.03);
        nextGap = rand(0.95, 1.3);
        return;
      }
      // live round: waves grow denser and start carrying bombs
      const diff = clamp(roundTime / ROUND, 0, 1);
      const n = roundTime > 32 && chance(0.45) ? 4 : 3;
      const ks = pickKinds(n);
      const slots = shuffled([0.2, 0.3, 0.42, 0.5, 0.6, 0.7, 0.8]).slice(0, n);
      for (let i = 0; i < n; i++) launchFruit(ks[i], slots[i], rand(0.4, 0.57), rand(1.0, 1.2), 0.035);
      const bombChance = roundTime < 6 ? 0 : 0.3 + diff * 0.35;
      if (bombChance > 0 && chance(bombChance)) {
        const bn = chance(0.2 + diff * 0.3) ? 2 : 1;
        for (let i = 0; i < bn; i++) {
          const bx = bn === 1 ? rand(0.26, 0.74) : i === 0 ? rand(0.22, 0.4) : rand(0.6, 0.78);
          launchBomb(bx, rand(0.42, 0.56), rand(1.0, 1.18));
        }
      }
      nextGap = 1.15 - diff * 0.42 + rand(-0.06, 0.08);
    }

    function nudgeWorld(sec: number) {
      const g = GRAV * layoutH;
      const steps = Math.max(1, Math.round(sec / 0.02));
      const step = sec / steps;
      for (let s = 0; s < steps; s++) {
        for (const f of fruits) {
          f.vy += g * step;
          f.x += f.vx * step;
          f.y += f.vy * step;
        }
        for (const b of bombs) {
          b.vy += g * step;
          b.x += b.vx * step;
          b.y += b.vy * step;
        }
      }
    }

    function startRound() {
      phase = 'playing';
      roundTime = 0;
      timeLeft = ROUND;
      score = 0;
      lives = MAX_LIVES;
      newBest = false;
      updateScore();
      api.setProgress(1);
    }

    function endRound(reason: 'time' | 'bomb') {
      if (phase !== 'playing') return;
      phase = 'over';
      overReason = reason;
      overlayIn = 0;
      bombs.length = 0;
      api.setProgress(null);
      if (score > best) {
        best = score;
        newBest = true;
        storage.set('fruit-slice:best', best);
      }
      updateScore();
      if (reason === 'time') audio.play('bell', { pitch: 1 });
    }

    function resetRound() {
      fruits.length = 0;
      bombs.length = 0;
      halves.length = 0;
      texts.length = 0;
      particles.clear();
      trail = [];
      score = 0;
      lives = MAX_LIVES;
      strokeSlices = 0;
      waveCount = 0;
      roundTime = 0;
      timeLeft = ROUND;
      newBest = false;
      phase = 'playing';
      overlayIn = 0;
      spawnWave();
      spawnT = Math.max(0.42, nextGap);
      nudgeWorld(0.5);
      updateScore();
      api.setProgress(1);
    }

    function sliceFruit(f: Fruit, cut: number) {
      const info = FRUIT_INFO[f.kind];
      const nx = Math.cos(cut + Math.PI / 2);
      const ny = Math.sin(cut + Math.PI / 2);
      const tx = Math.cos(cut);
      const ty = Math.sin(cut);
      const g = GRAV * layoutH;
      for (const s of [-1, 1]) {
        const r = f.r;
        const kick = r * rand(3.2, 4.4);
        const along = rand(-1.1, 1.1) * r * 2;
        halves.push({
          kind: f.kind,
          x: f.x + nx * s * r * 0.06,
          y: f.y + ny * s * r * 0.06,
          vx: f.vx * 0.6 + nx * s * kick + tx * along,
          vy: f.vy * 0.6 + ny * s * kick + ty * along - r * 1.6,
          r,
          rot: cut + s * (Math.PI / 2),
          vr: s * rand(1.6, 3.4),
          life: 0,
          alpha: 1,
        });
      }
      const count = api.reducedMotion ? 10 : 20;
      particles.burst(f.x, f.y, {
        count,
        colors: info.juice,
        speed: f.r * 10,
        life: 0.62,
        size: f.r * 0.17,
        gravity: g * 2.3,
        drag: 0.975,
        shape: 'circle',
      });
      particles.burst(f.x, f.y, {
        count: api.reducedMotion ? 3 : 7,
        colors: info.juice,
        speed: f.r * 14,
        life: 0.34,
        size: f.r * 0.12,
        gravity: g * 1.4,
        drag: 0.97,
        shape: 'spark',
      });
      audio.play('slice', { pitch: 0.85 + rand(0, 0.35) });
      api.feel.haptic(6);
      if (phase !== 'playing') return;
      let pts = 10;
      strokeSlices++;
      if (strokeSlices >= 3) {
        const bonus = 5 * strokeSlices;
        pts += bonus;
        addText(f.x, f.y - f.r * 0.9, `Combo x${strokeSlices} +${bonus}`, '#ffd60a', f.r * 0.58);
        audio.play('chime', { pitch: 0.9 + Math.min(0.6, strokeSlices * 0.08), gain: 0.15 });
      } else {
        addText(f.x, f.y - f.r * 0.7, `+${pts}`, '#ffffff', f.r * 0.52);
      }
      score += pts;
      updateScore();
    }

    function hitBomb(b: Bomb) {
      const g = GRAV * layoutH;
      shakeT = 0.5;
      shakeMag = clamp(layoutH * 0.024, 4, 14);
      flash = 0.6;
      particles.burst(b.x, b.y, {
        count: api.reducedMotion ? 12 : 26,
        colors: ['#ffb703', '#ff6b00', '#ffe066', '#3a3a40', '#1a1a1e'],
        speed: b.r * 13,
        life: 0.6,
        size: b.r * 0.24,
        gravity: g * 1.6,
        drag: 0.96,
        shape: 'circle',
      });
      particles.burst(b.x, b.y, {
        count: 10,
        colors: ['#ffd166', '#ff7b00', '#ffffff'],
        speed: b.r * 17,
        life: 0.36,
        size: b.r * 0.16,
        gravity: g,
        drag: 0.95,
        shape: 'spark',
      });
      audio.play('error', { pitch: 0.85 });
      audio.play('thud', { pitch: 0.9 });
      if (phase !== 'playing') return;
      lives = Math.max(0, lives - 1);
      score = Math.max(0, score - 15);
      addText(b.x, b.y - b.r * 1.15, '-15', '#ff6b6b', b.r * 0.72);
      updateScore();
      if (lives <= 0) endRound('bomb');
    }

    function trySlice(x1: number, y1: number, x2: number, y2: number) {
      const moved = Math.hypot(x2 - x1, y2 - y1);
      let cut = moved > 6 ? Math.atan2(y2 - y1, x2 - x1) : Math.PI / 2;
      for (let i = fruits.length - 1; i >= 0; i--) {
        const f = fruits[i];
        if (segHitsCircle(x1, y1, x2, y2, f.x, f.y, f.r * 0.98)) {
          if (moved <= 6) cut = Math.atan2(f.y - y1, f.x - x1) + Math.PI / 2 + rand(-0.3, 0.3);
          fruits.splice(i, 1);
          sliceFruit(f, cut);
        }
      }
      for (let i = bombs.length - 1; i >= 0; i--) {
        const b = bombs[i];
        if (segHitsCircle(x1, y1, x2, y2, b.x, b.y, b.r * 0.86)) {
          bombs.splice(i, 1);
          hitBomb(b);
        }
      }
    }

    pointer.onDown = (p) => {
      if (!layoutW) return;
      if (phase === 'over') resetRound();
      else if (phase === 'idle') startRound();
      slicing = true;
      strokeSlices = 0;
      trail = [{ x: p.x, y: p.y, t: clock }];
      lastX = p.x;
      lastY = p.y;
      // a quick tap still cuts whatever sits under the blade
      trySlice(p.x, p.y, p.x, p.y);
    };

    pointer.onMove = (p) => {
      if (!slicing || !p.down || !layoutW) return;
      const x2 = p.x;
      const y2 = p.y;
      if (Math.hypot(x2 - lastX, y2 - lastY) < 0.5) return;
      trail.push({ x: x2, y: y2, t: clock });
      if (trail.length > 44) trail.shift();
      trySlice(lastX, lastY, x2, y2);
      lastX = x2;
      lastY = y2;
    };

    pointer.onUp = () => {
      slicing = false;
      strokeSlices = 0;
    };

    /* ------------------------------ update ------------------------------ */

    function update(dt: number) {
      clock += dt;
      if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
      if (flash > 0) flash = Math.max(0, flash - dt * 2.2);
      if (phase === 'over') overlayIn = Math.min(1, overlayIn + dt * 3.4);

      if (phase === 'playing') {
        roundTime += dt;
        timeLeft = Math.max(0, ROUND - roundTime);
        api.setProgress(timeLeft / ROUND);
        if (timeLeft <= 0) endRound('time');
      }

      if (phase !== 'over') {
        spawnT -= dt;
        if (spawnT <= 0) {
          spawnWave();
          spawnT = nextGap;
        }
      }

      const g = GRAV * layoutH;
      for (let i = fruits.length - 1; i >= 0; i--) {
        const f = fruits[i];
        f.vy += g * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.rot += f.vr * dt;
        if (f.y - f.r > layoutH + 30 && f.vy > 0) fruits.splice(i, 1);
      }
      for (let i = bombs.length - 1; i >= 0; i--) {
        const b = bombs[i];
        b.vy += g * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.rot += b.vr * dt;
        if (b.y - b.r > layoutH + 40 && b.vy > 0) bombs.splice(i, 1);
      }
      for (let i = halves.length - 1; i >= 0; i--) {
        const hf = halves[i];
        hf.vy += g * 1.15 * dt;
        hf.x += hf.vx * dt;
        hf.y += hf.vy * dt;
        hf.rot += hf.vr * dt;
        hf.life += dt;
        hf.alpha = clamp(1 - (hf.life - 0.75) / 0.5, 0, 1);
        if (hf.alpha <= 0 || hf.y - hf.r > layoutH + 60) halves.splice(i, 1);
      }
      for (let i = texts.length - 1; i >= 0; i--) {
        const ft = texts[i];
        ft.life += dt;
        ft.y -= dt * layoutH * 0.09;
        if (ft.life >= ft.max) texts.splice(i, 1);
      }
      while (trail.length && clock - trail[0].t > TRAIL_LIFE) trail.shift();
      particles.update(dt);
    }

    /* ------------------------------ drawing ----------------------------- */

    function drawBomb(b: Bomb) {
      const r = b.r;
      const cos = Math.cos(b.rot);
      const sin = Math.sin(b.rot);
      // fuse tip in world space (local 0.62r, -1.5r)
      const tipX = b.x + r * 0.62 * cos + r * 1.5 * sin;
      const tipY = b.y + r * 0.62 * sin - r * 1.5 * cos;

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      // fuse
      ctx.strokeStyle = '#8a6a45';
      ctx.lineWidth = Math.max(2, r * 0.11);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.0);
      ctx.quadraticCurveTo(r * 0.08, -r * 1.42, r * 0.62, -r * 1.5);
      ctx.stroke();
      // cap
      ctx.fillStyle = '#4a4a54';
      roundRectPath(ctx, -r * 0.26, -r * 1.16, r * 0.52, r * 0.34, r * 0.08);
      ctx.fill();
      // body
      const bg = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
      bg.addColorStop(0, '#5c5c68');
      bg.addColorStop(0.45, '#2b2b33');
      bg.addColorStop(1, '#0b0b10');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      // warning ring
      ctx.strokeStyle = 'rgba(255,69,58,0.9)';
      ctx.lineWidth = Math.max(1.5, r * 0.12);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.66, 0.42, Math.PI - 0.42);
      ctx.stroke();
      // highlight
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.36, -r * 0.42, r * 0.24, r * 0.13, -0.65, 0, TAU);
      ctx.fill();
      ctx.restore();

      // sparking fuse tip
      const fl = 0.78 + 0.22 * Math.sin(clock * 26 + b.x * 0.05) * Math.sin(clock * 17 + b.y * 0.03);
      const sg = ctx.createRadialGradient(tipX, tipY, 0, tipX, tipY, r * 0.64);
      sg.addColorStop(0, 'rgba(255,255,235,1)');
      sg.addColorStop(0.3, 'rgba(255,214,10,0.95)');
      sg.addColorStop(0.65, 'rgba(255,96,0,0.55)');
      sg.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(tipX, tipY, r * 0.64 * fl, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,240,180,0.9)';
      ctx.lineWidth = Math.max(1, r * 0.07);
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const a = clock * 9 + (i * Math.PI) / 2 + b.rot;
        const len = r * (0.3 + 0.18 * Math.sin(clock * 31 + i * 2.1));
        ctx.beginPath();
        ctx.moveTo(tipX + Math.cos(a) * r * 0.1, tipY + Math.sin(a) * r * 0.1);
        ctx.lineTo(tipX + Math.cos(a) * len, tipY + Math.sin(a) * len);
        ctx.stroke();
      }
    }

    function drawHud(pal: Palette, w: number, h: number) {
      const m = Math.min(w, h);
      const pw = clamp(m * 0.26, 78, 118);
      const ph = clamp(m * 0.066, 26, 34);
      const px = w - pw - 14;
      const py = 14;
      roundRectPath(ctx, px, py, pw, ph, ph / 2);
      ctx.fillStyle = pal.dark ? 'rgba(22,14,20,0.66)' : 'rgba(255,255,255,0.8)';
      ctx.fill();
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.12)' : 'rgba(120,60,50,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      const tsec = phase === 'playing' ? Math.ceil(timeLeft) : ROUND;
      const low = phase === 'playing' && timeLeft <= 10;
      ctx.font = `800 ${Math.round(ph * 0.54)}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = low ? '#ff453a' : pal.text;
      ctx.fillText(`${tsec}s`, px + pw / 2, py + ph / 2 + 1);
      if (phase === 'playing') {
        const hr = clamp(m * 0.012, 3.5, 5);
        for (let i = 0; i < MAX_LIVES; i++) {
          const hx = px - 14 - (MAX_LIVES - 1 - i) * (hr * 3.6);
          const hy = py + ph / 2;
          ctx.beginPath();
          ctx.arc(hx, hy, hr, 0, TAU);
          if (i < lives) {
            ctx.fillStyle = '#ff453a';
            ctx.fill();
          } else {
            ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.3)' : 'rgba(80,40,40,0.32)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }
      }
    }

    function drawOverlay(w: number, h: number) {
      if (phase !== 'over') return;
      const pal = P();
      const k = easeOutCubic(overlayIn);
      ctx.save();
      ctx.fillStyle = pal.dark ? 'rgba(8,4,8,0.55)' : 'rgba(50,20,24,0.34)';
      ctx.fillRect(0, 0, w, h);
      const m = Math.min(w, h);
      const pw = Math.min(w * 0.86, 400);
      const phh = Math.min(h * 0.82, 320);
      const cx = w / 2;
      const cy = h / 2;
      ctx.translate(cx, cy);
      ctx.scale(0.88 + 0.12 * k, 0.88 + 0.12 * k);
      ctx.translate(-cx, -cy);
      ctx.globalAlpha = clamp(k * 1.2, 0, 1);
      const x0 = cx - pw / 2;
      const y0 = cy - phh / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      roundRectPath(ctx, x0 + 4, y0 + 8, pw, phh, 24);
      ctx.fill();
      const pg = ctx.createLinearGradient(0, y0, 0, y0 + phh);
      pg.addColorStop(0, '#2c1722');
      pg.addColorStop(1, '#170c12');
      roundRectPath(ctx, x0, y0, pw, phh, 24);
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      roundRectPath(ctx, cx - 28, y0 + 16, 56, 4, 2);
      ctx.fillStyle = '#ff453a';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${clamp(m * 0.095, 22, 36)}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(overReason === 'bomb' ? 'Boom! Out of lives' : "Time's up!", cx, y0 + phh * 0.24);
      ctx.font = `800 ${clamp(m * 0.16, 40, 66)}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#ffd60a';
      ctx.fillText(String(score), cx, y0 + phh * 0.475);
      ctx.font = `600 ${clamp(m * 0.045, 12, 16)}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = 'rgba(255,255,255,0.74)';
      ctx.fillText(`Final score  |  Best ${best}`, cx, y0 + phh * 0.65);
      if (newBest) {
        ctx.font = `800 ${clamp(m * 0.052, 13, 18)}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.fillStyle = '#ffd60a';
        ctx.fillText('New best!', cx, y0 + phh * 0.75);
      }
      ctx.globalAlpha = clamp(k, 0, 1) * (0.68 + 0.32 * Math.sin(clock * 5));
      ctx.font = `700 ${clamp(m * 0.056, 15, 20)}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Drag to play again', cx, y0 + phh * 0.875);
      ctx.restore();
    }

    function draw() {
      const pal = P();
      const w = layoutW;
      const h = layoutH;
      const m = Math.min(w, h);

      ctx.save();
      // screen shake
      if (shakeT > 0) {
        const k = shakeT / 0.5;
        const mag = api.reducedMotion ? shakeMag * 0.25 : shakeMag;
        ctx.translate(rand(-1, 1) * mag * k, rand(-1, 1) * mag * k);
        ctx.fillStyle = pal.dark ? '#1c0d18' : '#fff4ea';
        ctx.fillRect(-30, -30, w + 60, h + 60);
      }

      // opaque backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      if (pal.dark) {
        bg.addColorStop(0, '#1c0d18');
        bg.addColorStop(0.55, '#2e1220');
        bg.addColorStop(1, '#40161f');
      } else {
        bg.addColorStop(0, '#fff4ea');
        bg.addColorStop(0.55, '#ffe9dc');
        bg.addColorStop(1, '#ffd9c8');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(-30, -30, w + 60, h + 60);

      const glow = ctx.createRadialGradient(w / 2, h * 0.52, 8, w / 2, h * 0.52, Math.max(w, h) * 0.62);
      glow.addColorStop(0, pal.dark ? 'rgba(255,120,90,0.20)' : 'rgba(255,255,255,0.78)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-30, -30, w + 60, h + 60);

      for (const b of bokeh) {
        const bx = b.x * w + Math.sin(clock * b.sp + b.ph) * w * 0.02;
        const by = b.y * h + Math.cos(clock * b.sp * 0.8 + b.ph) * h * 0.02;
        ctx.fillStyle = pal.dark ? `rgba(255,150,120,${0.04 + b.a * 0.07})` : `rgba(255,255,255,${0.22 + b.a * 0.3})`;
        ctx.beginPath();
        ctx.arc(bx, by, b.r * m, 0, TAU);
        ctx.fill();
      }

      // soft floor shade
      const vg = ctx.createLinearGradient(0, h * 0.76, 0, h);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, pal.dark ? 'rgba(0,0,0,0.4)' : 'rgba(160,80,60,0.16)');
      ctx.fillStyle = vg;
      ctx.fillRect(-30, h * 0.76, w + 60, h * 0.24 + 30);

      // fruits
      for (const f of fruits) {
        const spr = sprites[f.kind].whole;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.drawImage(spr, -f.r * K, -f.r * K, f.r * 2 * K, f.r * 2 * K);
        ctx.restore();
      }
      // halves
      for (const hf of halves) {
        const spr = sprites[hf.kind].half;
        ctx.save();
        ctx.globalAlpha = hf.alpha;
        ctx.translate(hf.x, hf.y);
        ctx.rotate(hf.rot);
        ctx.drawImage(spr, -hf.r * K, -hf.r * K, hf.r * 2 * K, hf.r * 2 * K);
        ctx.restore();
      }
      // bombs
      for (const b of bombs) drawBomb(b);

      // juice particles
      ctx.save();
      particles.draw(ctx);
      ctx.restore();

      // blade trail
      if (trail.length > 0) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const passes: [number, string][] = [
          [baseR * 1.05, hexToRgba('#ff453a', 0.24)],
          [baseR * 0.54, 'rgba(255,255,255,0.45)'],
          [baseR * 0.22, 'rgba(255,255,255,0.96)'],
        ];
        for (const [wb, col] of passes) {
          ctx.strokeStyle = col;
          for (let i = 1; i < trail.length; i++) {
            const a = trail[i - 1];
            const b = trail[i];
            const k = clamp(1 - (clock - b.t) / TRAIL_LIFE, 0, 1);
            if (k <= 0) continue;
            ctx.globalAlpha = k;
            ctx.lineWidth = Math.max(0.6, wb * (0.35 + 0.65 * k));
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        ctx.restore();
        if (slicing) {
          const tip = trail[trail.length - 1];
          const tg = ctx.createRadialGradient(tip.x, tip.y, 0, tip.x, tip.y, baseR * 1.15);
          tg.addColorStop(0, 'rgba(255,255,255,0.92)');
          tg.addColorStop(0.35, 'rgba(255,200,180,0.45)');
          tg.addColorStop(1, 'rgba(255,120,100,0)');
          ctx.fillStyle = tg;
          ctx.beginPath();
          ctx.arc(tip.x, tip.y, baseR * 1.15, 0, TAU);
          ctx.fill();
        }
      }

      // floating score texts
      for (const ft of texts) {
        const k = ft.life / ft.max;
        const pop = ft.life < 0.12 ? easeOutBack(ft.life / 0.12) : 1;
        ctx.save();
        ctx.globalAlpha = clamp((1 - k) * 1.7, 0, 1);
        ctx.translate(ft.x, ft.y);
        ctx.scale(pop, pop);
        ctx.font = `800 ${ft.size}px ui-rounded, system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = Math.max(2.5, ft.size * 0.2);
        ctx.strokeStyle = 'rgba(24,10,14,0.78)';
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
      }

      // bomb flash
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,60,50,${flash * 0.42})`;
        ctx.fillRect(-30, -30, w + 60, h + 60);
      }
      ctx.restore();

      drawHud(pal, w, h);
      drawOverlay(w, h);
    }

    api.onFrame((dt) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      update(dt);
      draw();
    });

    updateScore();
    api.setProgress(null);
    api.hint('Drag to slice the fruit — avoid the bombs!');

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

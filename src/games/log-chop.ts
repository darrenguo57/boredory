import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, randInt, TAU, easeOutCubic, hexToRgba, roundRectPath, seeded } from '../lib/math';
import { Particles } from '../lib/particles';

const ACCENT = '#e0a458';
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const COMBO_WINDOW = 1.1; // seconds between chops to keep the combo alive
const SWING_DOWN = 0.105; // time from ready pose to impact
const SWING_HOLD = 0.035;
const SWING_UP = 0.14;
const SWING_SPAN = 1.42; // radians swept on the way down

interface LogFace {
  bumps: number[];
  rings: { r: number; ox: number; oy: number; a: number }[];
  cracks: { a: number; len: number; bend: number }[];
  rot: number;
}

interface Half {
  side: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ang: number;
  va: number;
  life: number;
  alpha: number;
  r: number;
  face: LogFace;
}

interface TreeShape {
  x: number;
  w: number;
  top: number;
  a: number;
}

interface Mote {
  x: number;
  y: number;
  r: number;
  sp: number;
  ph: number;
}

function makeFace(): LogFace {
  const rnd = seeded(randInt(1, 1e9));
  const bumps: number[] = [];
  for (let i = 0; i < 46; i++) bumps.push(0.94 + rnd() * 0.1 + Math.sin(i * 0.92) * 0.022);
  const rings: LogFace['rings'] = [];
  for (let i = 1; i <= 6; i++) {
    rings.push({
      r: 0.1 + i * 0.118 + (rnd() - 0.5) * 0.024,
      ox: (rnd() - 0.5) * 0.055,
      oy: (rnd() - 0.5) * 0.055,
      a: 0.16 + rnd() * 0.15,
    });
  }
  const cracks: LogFace['cracks'] = [];
  const nC = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < nC; i++) {
    cracks.push({ a: rnd() * TAU, len: 0.42 + rnd() * 0.42, bend: (rnd() - 0.5) * 0.6 });
  }
  return { bumps, rings, cracks, rot: rnd() * TAU };
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const particles = new Particles(220);

    let layoutW = 0;
    let layoutH = 0;
    let cx = 0;
    let cy = 0;
    let R = 60;
    let blockY = 0;
    let blockH = 0;
    let blockW = 0;
    let groundY = 0;

    // axe rig (local frame: handle along +X from the pivot, blade extends +Y)
    let pivotX = 0;
    let pivotY = 0;
    let axeL = 0;
    let bladeH = 0;
    let thetaReady = 0;
    const thetaHit = Math.PI / 2;

    let trees: TreeShape[] = [];
    let motes: Mote[] = [];

    let currentLog = makeFace();
    let logState: 'ready' | 'entering' = 'ready';
    let enterT = 0;
    const ENTER_DUR = 0.17;

    const halves: Half[] = [];

    let swingPhase: 'idle' | 'down' | 'hold' | 'up' = 'idle';
    let axeT = 0;
    let axeAngle = 0;
    let impactDone = true;

    let score = 0;
    let combo = 0;
    let lastChopAt = -10;
    let bestScore = storage.get<number>('log-chop:best', 0);
    let bestCombo = storage.get<number>('log-chop:combo', 0);
    let comboPop = 0;
    let shake = 0;
    let slashFlash = 0;
    let time = 0;

    api.setProgress(null);
    api.setScore('Score', 0, bestScore > 0 ? bestScore : undefined);

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      cx = w / 2;
      R = clamp(Math.min(w * 0.4, h * 0.2), 28, 112);
      cy = h * 0.42;
      blockY = cy + R * 0.94;
      blockH = R * 0.6;
      blockW = R * 1.42;
      groundY = blockY + blockH * 0.82;

      // Axe pivot: at impact the handle hangs straight down and the blade edge sits on x = cx.
      axeL = R * 1.62;
      bladeH = R * 0.62;
      pivotX = cx + bladeH;
      pivotY = cy - axeL * 0.93;
      thetaReady = thetaHit - SWING_SPAN;
      if (swingPhase === 'idle') axeAngle = thetaReady;

      const rnd = seeded(4242);
      trees = [];
      const nT = 7;
      for (let i = 0; i < nT; i++) {
        trees.push({
          x: w * (0.02 + (i + rnd() * 0.7) / nT),
          w: w * (0.025 + rnd() * 0.05),
          top: h * (rnd() * 0.1 - 0.05),
          a: 0.1 + rnd() * 0.16,
        });
      }
      motes = [];
      for (let i = 0; i < 16; i++) {
        motes.push({ x: rnd() * w, y: h * (0.08 + rnd() * 0.72), r: 1.1 + rnd() * 2.2, sp: 0.08 + rnd() * 0.22, ph: rnd() * TAU });
      }
    }

    function drawBackdrop(pal: ReturnType<typeof P>, w: number, h: number, t: number) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      if (pal.dark) {
        sky.addColorStop(0, '#241710');
        sky.addColorStop(0.6, '#3a2617');
        sky.addColorStop(1, '#1c110a');
      } else {
        sky.addColorStop(0, '#fbe9c8');
        sky.addColorStop(0.55, '#f6d7a3');
        sky.addColorStop(1, '#e6bb7d');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // sun glow
      const sx = w * 0.2;
      const sy = h * 0.22;
      const gr = Math.max(w, h) * 0.58;
      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, gr);
      glow.addColorStop(0, pal.dark ? 'rgba(255,200,120,0.26)' : 'rgba(255,248,222,0.95)');
      glow.addColorStop(0.4, pal.dark ? 'rgba(255,180,90,0.08)' : 'rgba(255,238,196,0.4)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // distant hills
      ctx.fillStyle = pal.dark ? 'rgba(20,12,7,0.5)' : 'rgba(214,164,104,0.55)';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.62);
      ctx.quadraticCurveTo(w * 0.22, h * 0.47, w * 0.48, h * 0.6);
      ctx.quadraticCurveTo(w * 0.74, h * 0.7, w, h * 0.55);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // soft out-of-focus tree trunks
      for (const tr of trees) {
        const tg = ctx.createLinearGradient(tr.x, 0, tr.x + tr.w, 0);
        const col = pal.dark ? '20,12,7' : '128,86,46';
        tg.addColorStop(0, `rgba(${col},${tr.a * 0.45})`);
        tg.addColorStop(0.5, `rgba(${col},${tr.a})`);
        tg.addColorStop(1, `rgba(${col},${tr.a * 0.55})`);
        ctx.fillStyle = tg;
        roundRectPath(ctx, tr.x, tr.top, tr.w, h * 0.8 - tr.top, tr.w * 0.35);
        ctx.fill();
      }

      // forest floor
      const gg = ctx.createLinearGradient(0, groundY - R * 0.4, 0, h);
      if (pal.dark) {
        gg.addColorStop(0, '#2c1c10');
        gg.addColorStop(1, '#150d07');
      } else {
        gg.addColorStop(0, '#c69458');
        gg.addColorStop(1, '#9c6e3c');
      }
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      ctx.quadraticCurveTo(w * 0.5, groundY - R * 0.25, w, groundY);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // drifting dust motes
      ctx.fillStyle = pal.dark ? 'rgba(255,210,150,0.5)' : 'rgba(255,250,232,0.85)';
      for (const mo of motes) {
        const x = (((mo.x - t * mo.sp * 26) % (w + 30)) + (w + 30)) % (w + 30) - 15;
        const y = mo.y + Math.sin(t * 0.6 + mo.ph) * 9;
        ctx.globalAlpha = 0.4 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.3 + mo.ph));
        ctx.beginPath();
        ctx.arc(x, y, mo.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawBlock() {
      const rx = blockW;
      const ry = blockW * 0.3;
      const topY = blockY;

      // ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath();
      ctx.ellipse(cx, topY + blockH + ry * 0.45, rx * 1.14, ry * 0.75, 0, 0, TAU);
      ctx.fill();

      // bark body
      const bodyG = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
      bodyG.addColorStop(0, '#452a14');
      bodyG.addColorStop(0.3, '#7a4d26');
      bodyG.addColorStop(0.55, '#6a421f');
      bodyG.addColorStop(0.85, '#472a14');
      bodyG.addColorStop(1, '#301d0d');
      ctx.fillStyle = bodyG;
      ctx.beginPath();
      ctx.moveTo(cx - rx, topY);
      ctx.lineTo(cx - rx, topY + blockH);
      ctx.ellipse(cx, topY + blockH, rx, ry, 0, Math.PI, 0, true);
      ctx.lineTo(cx + rx, topY);
      ctx.closePath();
      ctx.fill();

      // bark ridges
      ctx.save();
      ctx.strokeStyle = 'rgba(28,16,6,0.42)';
      ctx.lineCap = 'round';
      for (let i = -5; i <= 5; i++) {
        const fx = i / 5.6;
        const x = cx + fx * rx;
        const yb = topY + blockH + ry * Math.sqrt(Math.max(0, 1 - fx * fx)) - 2;
        ctx.lineWidth = Math.max(1.2, R * 0.03);
        ctx.beginPath();
        ctx.moveTo(x, topY + ry * 0.35);
        ctx.quadraticCurveTo(x + Math.sin(i * 2.1) * R * 0.06, (topY + yb) / 2, x + Math.sin(i * 1.3) * R * 0.03, yb);
        ctx.stroke();
      }
      ctx.restore();

      // top face
      const faceG = ctx.createRadialGradient(cx - rx * 0.25, topY - ry * 0.2, rx * 0.05, cx, topY, rx);
      faceG.addColorStop(0, '#f6dbaa');
      faceG.addColorStop(0.6, '#e2b97c');
      faceG.addColorStop(1, '#c08f55');
      ctx.fillStyle = faceG;
      ctx.beginPath();
      ctx.ellipse(cx, topY, rx, ry, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,100,50,0.4)';
      ctx.lineWidth = Math.max(1.2, R * 0.02);
      for (const f of [0.76, 0.54, 0.32]) {
        ctx.beginPath();
        ctx.ellipse(cx, topY, rx * f, ry * f, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.strokeStyle = '#5a3819';
      ctx.lineWidth = Math.max(2, R * 0.045);
      ctx.beginPath();
      ctx.ellipse(cx, topY, rx, ry, 0, 0, TAU);
      ctx.stroke();
    }

    function drawLogFace(g: CanvasRenderingContext2D, r: number, face: LogFace, cutFlash = 0) {
      // rough bark outline
      g.beginPath();
      for (let i = 0; i < face.bumps.length; i++) {
        const a = face.rot + (i / face.bumps.length) * TAU;
        const rr = r * face.bumps[i];
        const x = Math.cos(a) * rr;
        const y = Math.sin(a) * rr;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      const barkG = g.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.2, 0, 0, r * 1.06);
      barkG.addColorStop(0, '#7f5228');
      barkG.addColorStop(0.7, '#5b381b');
      barkG.addColorStop(1, '#38200f');
      g.fillStyle = barkG;
      g.fill();
      g.strokeStyle = 'rgba(28,16,6,0.85)';
      g.lineWidth = Math.max(1.5, r * 0.035);
      g.stroke();

      // inner wood
      const innerR = r * 0.86;
      const wg = g.createRadialGradient(-innerR * 0.18, -innerR * 0.2, innerR * 0.05, 0, 0, innerR);
      wg.addColorStop(0, '#fbe7c0');
      wg.addColorStop(0.45, '#f0cf99');
      wg.addColorStop(0.82, '#d8a768');
      wg.addColorStop(1, '#b8854a');
      g.fillStyle = wg;
      g.beginPath();
      g.arc(0, 0, innerR, 0, TAU);
      g.fill();

      g.save();
      g.beginPath();
      g.arc(0, 0, innerR, 0, TAU);
      g.clip();
      // growth rings
      for (const ring of face.rings) {
        g.strokeStyle = `rgba(150, 96, 46, ${ring.a})`;
        g.lineWidth = Math.max(1, r * 0.026);
        g.beginPath();
        g.ellipse(ring.ox * r, ring.oy * r, innerR * ring.r, innerR * ring.r * 0.95, face.rot * 0.3, 0, TAU);
        g.stroke();
      }
      // radial cracks
      g.lineCap = 'round';
      for (const c of face.cracks) {
        g.strokeStyle = 'rgba(92,54,22,0.52)';
        g.lineWidth = Math.max(1.2, r * 0.022);
        g.beginPath();
        g.moveTo(Math.cos(c.a) * innerR * 0.12, Math.sin(c.a) * innerR * 0.12);
        g.quadraticCurveTo(
          Math.cos(c.a + c.bend) * innerR * c.len * 0.55,
          Math.sin(c.a + c.bend) * innerR * c.len * 0.55,
          Math.cos(c.a + c.bend * 0.4) * innerR * c.len,
          Math.sin(c.a + c.bend * 0.4) * innerR * c.len,
        );
        g.stroke();
      }
      // heartwood
      const hg = g.createRadialGradient(0, 0, 0, 0, 0, innerR * 0.17);
      hg.addColorStop(0, 'rgba(120,70,30,0.55)');
      hg.addColorStop(1, 'rgba(120,70,30,0)');
      g.fillStyle = hg;
      g.beginPath();
      g.arc(0, 0, innerR * 0.2, 0, TAU);
      g.fill();
      // sheen
      const sheen = g.createRadialGradient(-innerR * 0.34, -innerR * 0.4, 0, -innerR * 0.34, -innerR * 0.4, innerR * 0.95);
      sheen.addColorStop(0, 'rgba(255,255,255,0.34)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sheen;
      g.beginPath();
      g.arc(0, 0, innerR, 0, TAU);
      g.fill();
      g.restore();

      // inner edge ring
      g.strokeStyle = 'rgba(110,66,28,0.5)';
      g.lineWidth = Math.max(1.2, r * 0.025);
      g.beginPath();
      g.arc(0, 0, innerR, 0, TAU);
      g.stroke();

      if (cutFlash > 0) {
        // fresh pale cut along the split line
        g.strokeStyle = `rgba(255,244,218,${0.85 * cutFlash})`;
        g.lineWidth = Math.max(2.5, r * 0.07);
        g.beginPath();
        g.moveTo(0, -innerR);
        g.lineTo(0, innerR);
        g.stroke();
      }
    }

    function drawHalf(hf: Half) {
      ctx.save();
      ctx.translate(hf.x, hf.y);
      ctx.rotate(hf.ang);
      ctx.globalAlpha = hf.alpha;
      ctx.beginPath();
      if (hf.side < 0) ctx.arc(0, 0, hf.r * 1.02, Math.PI / 2, Math.PI * 1.5, false);
      else ctx.arc(0, 0, hf.r * 1.02, -Math.PI / 2, Math.PI / 2, false);
      ctx.closePath();
      ctx.clip();
      drawLogFace(ctx, hf.r, hf.face, 1);
      ctx.restore();
    }

    function drawAxe(angle: number) {
      const L = axeL;
      const r = R;
      const ht = r * 0.09;
      ctx.save();
      ctx.translate(pivotX, pivotY);
      ctx.rotate(angle);

      // ---- beautiful wooden handle with grain texture ----
      const hg = ctx.createLinearGradient(0, -ht * 1.6, 0, ht * 1.6);
      hg.addColorStop(0, '#a8682e');
      hg.addColorStop(0.18, '#d9a464');
      hg.addColorStop(0.4, '#f0c488');
      hg.addColorStop(0.62, '#c98d4a');
      hg.addColorStop(0.82, '#8a5424');
      hg.addColorStop(1, '#6a3e18');
      roundRectPath(ctx, -L * 0.2, -ht * 1.1, L * 1.28, ht * 2.2, ht * 1.1);
      ctx.fillStyle = hg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(46,26,10,0.85)';
      ctx.lineWidth = Math.max(1.4, r * 0.026);
      ctx.stroke();

      // wood grain — flowing wavy lines along the handle
      ctx.save();
      roundRectPath(ctx, -L * 0.2, -ht * 1.1, L * 1.28, ht * 2.2, ht * 1.1);
      ctx.clip();
      ctx.strokeStyle = 'rgba(80,48,18,0.38)';
      ctx.lineWidth = Math.max(1, r * 0.012);
      ctx.lineCap = 'round';
      for (let k = 0; k < 5; k++) {
        const gy = -ht * 0.85 + k * ht * 0.42;
        ctx.beginPath();
        ctx.moveTo(-L * 0.18, gy);
        for (let sx = 0; sx <= 10; sx++) {
          const u = sx / 10;
          const gx = -L * 0.18 + u * L * 1.32;
          const wy = gy + Math.sin(u * 8 + k * 1.3) * ht * 0.16 + Math.sin(u * 22 + k) * ht * 0.05;
          ctx.lineTo(gx, wy);
        }
        ctx.stroke();
      }
      // specular highlight on the handle
      const hspec = ctx.createLinearGradient(0, -ht, 0, ht);
      hspec.addColorStop(0, 'rgba(255,255,255,0.4)');
      hspec.addColorStop(0.4, 'rgba(255,255,255,0.08)');
      hspec.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hspec;
      ctx.fillRect(-L * 0.18, -ht * 1.1, L * 1.3, ht * 1.1);
      ctx.restore();

      // metal pommel cap at the end of the handle
      const pommel = ctx.createLinearGradient(-L * 0.24, -ht, -L * 0.1, ht);
      pommel.addColorStop(0, '#e8edf4');
      pommel.addColorStop(0.5, '#9aa6b8');
      pommel.addColorStop(1, '#5e6a7e');
      roundRectPath(ctx, -L * 0.28, -ht * 1.15, L * 0.12, ht * 2.3, ht * 0.6);
      ctx.fillStyle = pommel;
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,26,36,0.6)';
      ctx.lineWidth = Math.max(1, r * 0.016);
      ctx.stroke();

      // ---- polished steel axe head ----
      // the head shape: thick eye in the middle, flared blade below
      const steel = ctx.createLinearGradient(L * 0.62, -r * 0.24, L * 1.12, bladeH + r * 0.08);
      steel.addColorStop(0, '#f8fbff');
      steel.addColorStop(0.18, '#d8e2ef');
      steel.addColorStop(0.38, '#a8b8cc');
      steel.addColorStop(0.55, '#7c8ca4');
      steel.addColorStop(0.72, '#c2d0e0');
      steel.addColorStop(0.88, '#e8eef6');
      steel.addColorStop(1, '#f8fbff');
      ctx.fillStyle = steel;
      ctx.beginPath();
      // poll (top spike)
      ctx.moveTo(L * 0.72, -r * 0.2);
      ctx.quadraticCurveTo(L * 0.86, -r * 0.3, L * 0.96, -r * 0.18);
      // top edge toward blade
      ctx.quadraticCurveTo(L * 1.06, -r * 0.06, L * 1.1, r * 0.08);
      // blade flare — wide convex edge at bottom
      ctx.quadraticCurveTo(L * 1.16, bladeH * 0.5, L * 1.08, bladeH + r * 0.04);
      ctx.quadraticCurveTo(L * 0.98, bladeH + r * 0.1, L * 0.82, bladeH + r * 0.02);
      // inner blade curve back up
      ctx.quadraticCurveTo(L * 0.72, bladeH * 0.55, L * 0.68, r * 0.16);
      // bottom of eye
      ctx.quadraticCurveTo(L * 0.62, r * 0.06, L * 0.64, -r * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(22,30,44,0.78)';
      ctx.lineWidth = Math.max(1.6, r * 0.028);
      ctx.stroke();

      // blade bevel — lighter inner facet
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(L * 0.96, -r * 0.04);
      ctx.quadraticCurveTo(L * 1.08, bladeH * 0.5, L * 1.02, bladeH + r * 0.04);
      ctx.quadraticCurveTo(L * 0.9, bladeH + r * 0.06, L * 0.78, bladeH * 0.5);
      ctx.quadraticCurveTo(L * 0.74, bladeH * 0.3, L * 0.8, r * 0.08);
      ctx.closePath();
      const bevel = ctx.createLinearGradient(L * 0.78, 0, L * 1.08, 0);
      bevel.addColorStop(0, 'rgba(255,255,255,0.05)');
      bevel.addColorStop(0.5, 'rgba(255,255,255,0.45)');
      bevel.addColorStop(1, 'rgba(255,255,255,0.1)');
      ctx.fillStyle = bevel;
      ctx.fill();
      ctx.restore();

      // honed cutting edge — bright gleaming line
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = Math.max(2.2, r * 0.04);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(L * 1.09, bladeH * 0.42);
      ctx.quadraticCurveTo(L * 1.06, bladeH * 0.78, L * 0.99, bladeH + r * 0.06);
      ctx.quadraticCurveTo(L * 0.9, bladeH + r * 0.08, L * 0.8, bladeH * 0.62);
      ctx.stroke();

      // dark edge shadow below the honed line
      ctx.strokeStyle = 'rgba(30,40,56,0.35)';
      ctx.lineWidth = Math.max(1, r * 0.014);
      ctx.beginPath();
      ctx.moveTo(L * 1.08, bladeH * 0.46);
      ctx.quadraticCurveTo(L * 1.04, bladeH * 0.78, L * 0.97, bladeH + r * 0.05);
      ctx.stroke();

      // specular highlight streak across the steel
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = Math.max(1.4, r * 0.02);
      ctx.beginPath();
      ctx.moveTo(L * 0.82, -r * 0.14);
      ctx.quadraticCurveTo(L * 0.92, r * 0.1, L * 0.96, bladeH * 0.3);
      ctx.stroke();

      // eye of the axe where the handle meets the head (dark band)
      const eyeG = ctx.createLinearGradient(L * 0.66, -ht, L * 0.84, ht);
      eyeG.addColorStop(0, '#3a4456');
      eyeG.addColorStop(0.5, '#1e2634');
      eyeG.addColorStop(1, '#3a4456');
      roundRectPath(ctx, L * 0.66, -ht * 1.2, L * 0.2, ht * 2.4, r * 0.04);
      ctx.fillStyle = eyeG;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // brass rivet on the eye
      ctx.fillStyle = '#d4a83a';
      ctx.beginPath();
      ctx.arc(L * 0.76, 0, r * 0.035, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,230,140,0.8)';
      ctx.beginPath();
      ctx.arc(L * 0.75, -r * 0.01, r * 0.014, 0, TAU);
      ctx.fill();

      ctx.restore();
    }

    function doImpact() {
      impactDone = true;
      if (time - lastChopAt <= COMBO_WINDOW) combo += 1;
      else combo = 1;
      lastChopAt = time;
      score += combo;
      if (score > bestScore) {
        bestScore = score;
        storage.set('log-chop:best', bestScore);
      }
      if (combo > bestCombo) {
        bestCombo = combo;
        storage.set('log-chop:combo', bestCombo);
      }
      api.setScore('Score', score, bestScore > 0 ? bestScore : undefined);
      comboPop = 1;
      slashFlash = 1;
      if (!api.reducedMotion) shake = 1;
      api.feel.hitStop(0.05);
      api.feel.haptic(14);

      // crunch + thud; pitch climbs a little with the combo
      const p = 1 + Math.min(combo, 8) * 0.045;
      audio.play('crack', { pitch: p + rand(-0.04, 0.04), gain: 0.3 });
      audio.play('thud', { pitch: 0.86 + Math.min(combo, 6) * 0.03, gain: 0.24 });

      // two halves fly apart
      const face = currentLog;
      halves.push({
        side: -1,
        x: cx - R * 0.03,
        y: cy,
        vx: -R * rand(1.3, 1.8),
        vy: -R * rand(1.5, 2.1),
        ang: 0,
        va: -rand(1.6, 2.6),
        life: 0,
        alpha: 1,
        r: R,
        face,
      });
      halves.push({
        side: 1,
        x: cx + R * 0.03,
        y: cy,
        vx: R * rand(1.3, 1.8),
        vy: -R * rand(1.5, 2.1),
        ang: 0,
        va: rand(1.6, 2.6),
        life: 0,
        alpha: 1,
        r: R,
        face,
      });

      // wood chips + splinters
      const n = api.reducedMotion ? 6 : 20;
      const chipCols = ['#f7e2b8', '#e8c286', '#d2a15f', '#8a5a2a', '#fff6e2'];
      particles.burst(cx, cy - R * 0.42, {
        count: Math.round(n * 0.5),
        colors: chipCols,
        speed: R * 4.8,
        spread: Math.PI * 1.1,
        angle: -Math.PI / 2,
        life: 0.85,
        size: clamp(R * 0.1, 3, 8),
        gravity: R * 11,
        drag: 0.985,
        shape: 'square',
      });
      particles.burst(cx, cy + R * 0.1, {
        count: Math.round(n * 0.5),
        colors: chipCols,
        speed: R * 4.2,
        spread: Math.PI * 1.3,
        angle: Math.PI / 2,
        life: 0.7,
        size: clamp(R * 0.085, 2, 6.5),
        gravity: R * 10,
        drag: 0.985,
        shape: 'spark',
      });

      // queue the next log
      currentLog = makeFace();
      logState = 'entering';
      enterT = 0;
    }

    function handleChop() {
      if (swingPhase === 'down' || swingPhase === 'hold') return; // mid-swing, ignore extra taps
      swingPhase = 'down';
      axeT = 0;
      impactDone = false;
      audio.play('whoosh', { pitch: 0.85 + rand(-0.05, 0.05), gain: 0.07 });
    }

    pointer.onDown = () => {
      handleChop();
    };

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();

      // ---------- keyboard ----------
      if (api.keys.consume('Space', 'Enter')) handleChop();

      // ---------- combo decay ----------
      if (combo > 0 && time - lastChopAt > COMBO_WINDOW + 0.25) combo = 0;

      // ---------- axe swing ----------
      if (swingPhase === 'down') {
        axeT += dt;
        const k = clamp(axeT / SWING_DOWN, 0, 1);
        axeAngle = lerp(thetaReady, thetaHit, Math.pow(k, 1.7));
        if (k >= 1) {
          axeAngle = thetaHit;
          swingPhase = 'hold';
          axeT = 0;
          if (!impactDone) doImpact();
        }
      } else if (swingPhase === 'hold') {
        axeT += dt;
        if (axeT >= SWING_HOLD) {
          swingPhase = 'up';
          axeT = 0;
        }
      } else if (swingPhase === 'up') {
        axeT += dt;
        const k = clamp(axeT / SWING_UP, 0, 1);
        // bobbing ready pose once idle
        axeAngle = lerp(thetaHit, thetaReady + Math.sin(t * 2.4) * 0.022, easeOutCubic(k));
        if (k >= 1) {
          swingPhase = 'idle';
          axeT = 0;
        }
      } else {
        axeAngle = thetaReady + Math.sin(t * 2.4) * 0.022;
      }

      // ---------- log entry / halves / juice ----------
      if (logState === 'entering') {
        enterT += dt;
        if (enterT >= ENTER_DUR) {
          enterT = ENTER_DUR;
          logState = 'ready';
        }
      }
      comboPop = Math.max(0, comboPop - dt * 2.4);
      shake = Math.max(0, shake - dt * 6);
      slashFlash = Math.max(0, slashFlash - dt * 7.5);

      for (let i = halves.length - 1; i >= 0; i--) {
        const hf = halves[i];
        hf.life += dt;
        hf.vy += R * 11 * dt;
        hf.x += hf.vx * dt;
        hf.y += hf.vy * dt;
        hf.ang += hf.va * dt;
        hf.alpha = clamp(1 - (hf.life - 0.8) / 0.32, 0, 1);
        if (hf.life > 1.16 || hf.y > h + R * 1.6) halves.splice(i, 1);
      }
      particles.update(dt);

      // ---------- draw ----------
      drawBackdrop(pal, w, h, t);

      const shx = shake > 0 ? Math.sin(t * 88) * R * 0.035 * shake : 0;
      const shy = shake > 0 ? Math.cos(t * 71) * R * 0.045 * shake : 0;
      ctx.save();
      ctx.translate(shx, shy);

      drawBlock();

      // log shadow on the block
      ctx.fillStyle = 'rgba(40,22,8,0.3)';
      ctx.beginPath();
      ctx.ellipse(cx + R * 0.08, cy + R * 0.84, R * 0.86, R * 0.24, 0, 0, TAU);
      ctx.fill();

      // current log (drops in from above)
      const enterK = logState === 'entering' ? easeOutCubic(clamp(enterT / ENTER_DUR, 0, 1)) : 1;
      const dropY = (1 - enterK) * -R * 2.7;
      ctx.save();
      ctx.translate(cx, cy + dropY);
      drawLogFace(ctx, R, currentLog, 0);
      ctx.restore();

      // sprites of split halves
      for (const hf of halves) drawHalf(hf);

      // slash flash through the split line
      if (slashFlash > 0) {
        ctx.save();
        ctx.globalAlpha = slashFlash * 0.9;
        ctx.strokeStyle = '#fffdf2';
        ctx.lineWidth = Math.max(2, R * 0.12 * slashFlash);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, cy - R * 1.32);
        ctx.lineTo(cx, cy + R * 1.32);
        ctx.stroke();
        ctx.restore();
      }

      drawAxe(axeAngle);
      ctx.restore();

      // wood chips / splinters
      particles.draw(ctx);
      ctx.globalAlpha = 1;

      // ---------- attract ring before the first chop ----------
      if (score === 0) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 4);
        ctx.save();
        ctx.strokeStyle = hexToRgba('#ffffff', 0.35 + 0.35 * pulse);
        ctx.lineWidth = Math.max(2, R * 0.035);
        ctx.setLineDash([R * 0.18, R * 0.14]);
        ctx.lineDashOffset = -t * R * 1.1;
        ctx.beginPath();
        ctx.arc(cx, cy, R * (1.14 + 0.05 * pulse), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      // ---------- combo pop text ----------
      const comboLive = combo >= 2 && time - lastChopAt <= COMBO_WINDOW;
      if (comboLive) {
        const s = 1 + 0.28 * comboPop;
        const fs = Math.round(R * 0.46 * s);
        ctx.save();
        ctx.translate(cx - R * 0.15, cy - R * 1.42);
        ctx.font = `800 ${fs}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const txt = combo >= 6 ? `Combo ×${combo}  ON FIRE!` : `Combo ×${combo}`;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = pal.dark ? 'rgba(18,10,4,0.85)' : 'rgba(255,250,240,0.9)';
        ctx.lineWidth = Math.max(3, fs * 0.2);
        ctx.strokeText(txt, 0, 0);
        ctx.fillStyle = combo >= 4 ? '#ff8a3d' : ACCENT;
        ctx.fillText(txt, 0, 0);
        ctx.restore();
      }

      // ---------- combo chip (top-right) ----------
      const u = Math.min(w, h);
      const cpad = clamp(u * 0.045, 8, 18);
      const fs1 = Math.round(clamp(u * 0.042, 12, 18));
      const fs2 = Math.round(clamp(u * 0.032, 10, 13));
      const line1 = `Combo ×${Math.max(1, combo)}`;
      const line2 = bestCombo > 0 ? `Best ×${bestCombo}` : 'Best —';
      ctx.font = `800 ${fs1}px ${FONT}`;
      const w1 = ctx.measureText(line1).width;
      ctx.font = `600 ${fs2}px ${FONT}`;
      const w2 = ctx.measureText(line2).width;
      const chipW = Math.max(w1, w2) + fs1 * 1.6;
      const chipH = fs1 + fs2 + fs2 * 1.9;
      const chipX = w - cpad - chipW;
      const chipY = cpad;
      ctx.fillStyle = pal.dark ? 'rgba(24,15,9,0.68)' : 'rgba(255,250,240,0.82)';
      roundRectPath(ctx, chipX, chipY, chipW, chipH, chipH * 0.26);
      ctx.fill();
      ctx.strokeStyle = comboLive ? hexToRgba(ACCENT, 0.75) : pal.dark ? 'rgba(255,255,255,0.12)' : 'rgba(90,60,30,0.16)';
      ctx.lineWidth = comboLive ? 2 : 1.2;
      roundRectPath(ctx, chipX, chipY, chipW, chipH, chipH * 0.26);
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${fs1}px ${FONT}`;
      ctx.fillStyle = comboLive ? '#ff9a3d' : pal.text;
      ctx.fillText(line1, chipX + fs1 * 0.8, chipY + fs1 * 0.72);
      ctx.font = `600 ${fs2}px ${FONT}`;
      ctx.fillStyle = pal.muted;
      ctx.fillText(line2, chipX + fs1 * 0.8, chipY + chipH - fs2 * 1.05);
      // combo window bar
      const barW = chipW - fs1 * 1.6;
      const barX = chipX + fs1 * 0.8;
      const barY = chipY + chipH - 4;
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.1)' : 'rgba(60,40,20,0.1)';
      roundRectPath(ctx, barX, barY, barW, 3, 1.5);
      ctx.fill();
      if (comboLive) {
        const left = clamp(1 - (time - lastChopAt) / COMBO_WINDOW, 0, 1);
        ctx.fillStyle = ACCENT;
        roundRectPath(ctx, barX, barY, Math.max(3, barW * left), 3, 1.5);
        ctx.fill();
      }
    });

    api.hint('Tap anywhere to swing the axe — keep a rhythm for combo points');
    return { destroy() {} };
  },
};

export default game;

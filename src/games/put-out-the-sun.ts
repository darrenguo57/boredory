import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, pick, easeOutCubic, easeOutBack, roundRectPath, TAU, hexToRgba } from '../lib/math';
import { Particles } from '../lib/particles';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function lerpCol(a: number[], b: number[], t: number, alpha = 1): string {
  const r = Math.round(lerp(a[0], b[0], t));
  const g = Math.round(lerp(a[1], b[1], t));
  const bl = Math.round(lerp(a[2], b[2], t));
  return alpha >= 1 ? `rgb(${r},${g},${bl})` : `rgba(${r},${g},${bl},${alpha})`;
}
function fmtNum(n: number): string {
  const v = Math.floor(n);
  if (v < 1000) return `${v}`;
  if (v < 1e6) return `${(v / 1000).toFixed(v < 1e4 ? 1 : 0)}K`;
  if (v < 1e9) return `${(v / 1e6).toFixed(1)}M`;
  return `${(v / 1e9).toFixed(1)}B`;
}

type UpgId = 'auto' | 'drill' | 'conv' | 'turret';
interface UpgDef { name: string; base: number; color: string }
const UPGRADES: { id: UpgId; def: UpgDef }[] = [
  { id: 'auto', def: { name: 'Auto Sprayer', base: 10, color: '#a78bfa' } },
  { id: 'drill', def: { name: 'Ice Drill', base: 6, color: '#22d3ee' } },
  { id: 'conv', def: { name: 'Conveyor', base: 12, color: '#34d399' } },
  { id: 'turret', def: { name: 'Turret', base: 30, color: '#fb7185' } },
];

type BlessId = 'eclipse' | 'twin' | 'fleet' | 'reserve';
interface BlessDef { name: string; desc: string; color: string }
const BLESSINGS: Record<BlessId, BlessDef> = {
  eclipse: { name: 'Eclipse Surge', desc: 'Eclipse multiplier +1', color: '#a78bfa' },
  twin: { name: 'Twin Suns', desc: 'Click power ×2 forever', color: '#22d3ee' },
  fleet: { name: 'Dark Fleet', desc: 'Passive DPS ×2 forever', color: '#fb7185' },
  reserve: { name: 'Reserve Tanks', desc: '+60 Coolant, Conveyor ×2', color: '#34d399' },
};
const BLESS_IDS: BlessId[] = ['eclipse', 'twin', 'fleet', 'reserve'];

/* ------------------------------ glyph helpers ------------------------------ */
function gSprayer(c: CanvasRenderingContext2D, s: number) {
  c.fillStyle = '#ffffff';
  roundRectPath(c, -s * 0.6, -s * 0.1, s * 0.78, s * 1.0, s * 0.2);
  c.fill();
  roundRectPath(c, -s * 0.42, -s * 0.45, s * 0.48, s * 0.42, s * 0.1);
  c.fill();
  c.beginPath();
  c.moveTo(s * 0.06, -s * 0.36);
  c.lineTo(s * 0.95, -s * 0.62);
  c.lineTo(s * 0.95, -s * 0.2);
  c.lineTo(s * 0.06, -s * 0.04);
  c.closePath();
  c.fill();
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.arc(s * (0.42 + i * 0.22), s * (-0.04 + i * 0.22), s * 0.09, 0, TAU);
    c.fill();
  }
}
function gDrill(c: CanvasRenderingContext2D, s: number) {
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(0, -s);
  c.lineTo(s * 0.56, -s * 0.1);
  c.lineTo(s * 0.3, -s * 0.1);
  c.lineTo(s * 0.3, s * 0.26);
  c.lineTo(-s * 0.3, s * 0.26);
  c.lineTo(-s * 0.3, -s * 0.1);
  c.lineTo(-s * 0.56, -s * 0.1);
  c.closePath();
  c.fill();
  roundRectPath(c, -s * 0.4, s * 0.26, s * 0.8, s * 0.74, s * 0.14);
  c.fill();
  c.fillStyle = 'rgba(0,0,0,0.34)';
  c.fillRect(-s * 0.1, s * 0.22, s * 0.2, s * 0.82);
  c.fillRect(-s * 0.1, -s * 0.84, s * 0.2, s * 0.74);
}
function gConveyor(c: CanvasRenderingContext2D, s: number) {
  c.fillStyle = '#ffffff';
  roundRectPath(c, -s, -s * 0.2, s * 2, s * 0.76, s * 0.38);
  c.fill();
  c.fillStyle = 'rgba(0,0,0,0.36)';
  for (let i = -1; i <= 1; i++) {
    c.beginPath();
    c.arc(i * s * 0.56, s * 0.18, s * 0.18, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(-s * 0.72, -s * 0.56);
  c.lineTo(s * 0.28, -s * 0.56);
  c.lineTo(s * 0.28, -s * 0.82);
  c.lineTo(s * 0.76, -s * 0.42);
  c.lineTo(s * 0.28, -s * 0.02);
  c.lineTo(s * 0.28, -s * 0.28);
  c.lineTo(-s * 0.72, -s * 0.28);
  c.closePath();
  c.fill();
}
function gTurret(c: CanvasRenderingContext2D, s: number) {
  c.fillStyle = '#ffffff';
  c.save();
  c.rotate(-0.5);
  roundRectPath(c, -s * 0.16, -s * 1.05, s * 0.32, s * 0.95, s * 0.08);
  c.fill();
  c.restore();
  c.beginPath();
  c.arc(0, s * 0.12, s * 0.5, Math.PI, 0);
  c.closePath();
  c.fill();
  roundRectPath(c, -s * 0.72, s * 0.12, s * 1.44, s * 0.38, s * 0.12);
  c.fill();
  c.fillStyle = 'rgba(0,0,0,0.34)';
  c.beginPath();
  c.arc(0, -s * 0.02, s * 0.14, 0, TAU);
  c.fill();
}
function gDrop(c: CanvasRenderingContext2D, s: number) {
  c.beginPath();
  c.moveTo(0, -s * 0.92);
  c.bezierCurveTo(s * 0.26, -s * 0.36, s * 0.68, -s * 0.02, s * 0.68, s * 0.3);
  c.arc(0, s * 0.3, s * 0.68, 0, Math.PI);
  c.bezierCurveTo(-s * 0.68, -s * 0.02, -s * 0.26, -s * 0.36, 0, -s * 0.92);
  c.closePath();
  c.fill();
}
function gEclipse(c: CanvasRenderingContext2D, s: number) {
  c.beginPath();
  c.arc(0, 0, s, 0.35 * Math.PI, 1.65 * Math.PI, false);
  c.arc(s * 0.42, 0, s * 0.86, 1.55 * Math.PI, 0.45 * Math.PI, true);
  c.closePath();
  c.fill();
}
function gSun(c: CanvasRenderingContext2D, s: number) {
  c.beginPath();
  c.arc(0, 0, s * 0.5, 0, TAU);
  c.fill();
  c.strokeStyle = c.fillStyle as string;
  c.lineWidth = s * 0.16;
  c.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    c.beginPath();
    c.moveTo(Math.cos(a) * s * 0.68, Math.sin(a) * s * 0.68);
    c.lineTo(Math.cos(a) * s * 0.95, Math.sin(a) * s * 0.95);
    c.stroke();
  }
}

interface Blotch { dx: number; dy: number; r: number; rot: number; pts: number[]; born: number; drip: number }
interface FloatText { x: number; y: number; text: string; color: string; t: number; life: number; size: number }

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const particles = new Particles(360);

    let W = 0;
    let H = 0;
    let time = 0;
    let state: 'play' | 'bless' = 'play';
    let stateT = 0;
    let sunPct = 100;
    let coolant = 0;
    let stage = 1;
    let eclipseBonus = 0; // from blessings
    let twinMult = 1;
    let fleetMult = 1;
    let convMult = 1;
    let levels: Record<UpgId, number> = { auto: 0, drill: 0, conv: 0, turret: 0 };
    let blotches: Blotch[] = [];
    let texts: FloatText[] = [];
    let blessChoices: BlessId[] = [];
    let lastSfx = -1;
    let lastSfx2 = -1;
    let sprayPulse = 0;
    let pressedCard = -1;
    const bestStage = storage.get<number>('put-out-the-sun:best', 1);

    // stars: precomputed relative coordinates
    const stars: { x: number; y: number; r: number; p: number }[] = [];
    for (let i = 0; i < 70; i++) stars.push({ x: Math.random(), y: Math.random(), r: rand(0.6, 1.9), p: rand(0, TAU) });

    const eclipse = () => 1 + 0.5 * (stage - 1) + eclipseBonus;
    const clickDmg = () => (1.5 + levels.drill * 1.05) * eclipse() * twinMult;
    const clickGain = () => (1.5 + levels.drill * 0.75) * eclipse() * twinMult;
    const dps = () => (levels.auto * 0.28 + levels.turret * 1.25) * eclipse() * fleetMult;
    const cps = () => levels.conv * 0.55 * eclipse() * fleetMult * convMult;
    const costOf = (id: UpgId) => {
      const def = UPGRADES.find((u) => u.id === id)!.def;
      return Math.round(def.base * Math.pow(1.55, levels[id]));
    };

    /* --------------------------------- layout -------------------------------- */
    interface Rect { x: number; y: number; w: number; h: number }
    function sunPos() {
      const r = clamp(Math.min(W, H) * 0.16, 30, 120);
      return { x: W * 0.5, y: H * 0.34, r };
    }
    function barTop() {
      return H - clamp(H * 0.26, 88, 190);
    }
    function cardRects(): Rect[] {
      const n = UPGRADES.length;
      const top = barTop();
      const pad = clamp(W * 0.02, 8, 18);
      const gap = clamp(W * 0.012, 6, 12);
      const cw = (W - pad * 2 - gap * (n - 1)) / n;
      const ch = H - top - pad;
      const out: Rect[] = [];
      for (let i = 0; i < n; i++) out.push({ x: pad + i * (cw + gap), y: top + pad * 0.4, w: cw, h: ch - pad * 0.4 });
      return out;
    }

    function setScore() {
      api.setScore('Sun', `${Math.max(0, Math.ceil(sunPct))}%`, `Stage ${bestStage}`);
    }

    /* --------------------------------- spray -------------------------------- */
    function addText(x: number, y: number, text: string, color: string, size = 15) {
      texts.push({ x, y, text, color, t: 0, life: 0.9, size });
      if (texts.length > 24) texts.shift();
    }

    function spray(x: number, y: number) {
      if (state !== 'play') return;
      const s = sunPos();
      const dmg = clickDmg();
      const gain = clickGain();
      sunPct = Math.max(0, sunPct - dmg);
      coolant += gain;
      sprayPulse = 1;
      // dark blotch on the sun
      const a = rand(0, TAU);
      const d = rand(0, s.r * 0.66);
      const pts: number[] = [];
      for (let i = 0; i < 10; i++) pts.push(rand(0.78, 1.18));
      blotches.push({
        dx: Math.cos(a) * d,
        dy: Math.sin(a) * d,
        r: rand(s.r * 0.16, s.r * 0.34),
        rot: rand(0, TAU),
        pts,
        born: time,
        drip: rand(0, TAU),
      });
      if (blotches.length > 60) blotches.shift();
      // particles fly from click point up toward the sun
      const ang = Math.atan2(s.y - y, s.x - x);
      particles.burst(x, y, {
        count: 14,
        colors: ['#3b2a6b', '#1e1b4b', '#6d28d9', '#0f0f1a', '#a78bfa'],
        speed: 320,
        spread: 0.8,
        angle: ang,
        life: 0.5,
        size: 4,
        gravity: -40,
        shape: 'circle',
      });
      particles.burst(s.x, s.y, {
        count: 6,
        colors: ['#1e1b4b', '#312e81', '#0b0b14'],
        speed: 140,
        life: 0.4,
        size: 5,
        gravity: 120,
        shape: 'circle',
      });
      if (time - lastSfx > 0.07) {
        lastSfx = time;
        audio.play('whoosh', { pitch: rand(0.85, 1.15), gain: 0.16 });
        audio.play('splash', { pitch: rand(0.9, 1.2), gain: 0.12 });
      }
      addText(x, y - 12, `+${fmtNum(gain)}`, '#c4b5fd', 14);
      setScore();
      if (sunPct <= 0) extinguish();
    }

    function buy(id: UpgId) {
      if (state !== 'play') return;
      const cost = costOf(id);
      if (coolant < cost) {
        audio.play('error', { gain: 0.12 });
        return;
      }
      coolant -= cost;
      levels[id]++;
      audio.play('click');
      audio.play('chime', { pitch: 1 + levels[id] * 0.04, gain: 0.16 });
      const s = sunPos();
      addText(s.x + rand(-20, 20), s.y + s.r + 26, `+1 ${UPGRADES.find((u) => u.id === id)!.def.name}`, UPGRADES.find((u) => u.id === id)!.def.color, 14);
      particles.burst(s.x, s.y + s.r * 0.6, { count: 10, colors: ['#ffffff', '#a78bfa', '#22d3ee'], speed: 180, life: 0.5, size: 3 });
    }

    function extinguish() {
      if (state !== 'play') return;
      state = 'bless';
      stateT = 0;
      sprayPulse = 0;
      audio.play('success');
      audio.play('bell', { gain: 0.18 });
      const s = sunPos();
      particles.burst(s.x, s.y, {
        count: 46,
        colors: ['#a78bfa', '#22d3ee', '#fb7185', '#facc15', '#ffffff'],
        speed: 380,
        life: 1.1,
        size: 4,
        gravity: 160,
        shape: 'square',
      });
      // pick 3 distinct blessings
      const pool = BLESS_IDS.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      blessChoices = pool.slice(0, 3);
      if (stage > bestStage) storage.set('put-out-the-sun:best', stage);
      storage.best('put-out-the-sun:best', stage);
      setScore();
    }

    function blessRects(): Rect[] {
      const n = 3;
      const cw = Math.min(W * 0.26, 220);
      const ch = Math.min(H * 0.36, 230);
      const gap = Math.min(W * 0.035, 28);
      const total = n * cw + (n - 1) * gap;
      const x0 = (W - total) / 2;
      const y0 = H * 0.46 - ch / 2;
      const out: Rect[] = [];
      for (let i = 0; i < n; i++) out.push({ x: x0 + i * (cw + gap), y: y0, w: cw, h: ch });
      return out;
    }

    function pickBless(id: BlessId) {
      if (id === 'eclipse') eclipseBonus += 1;
      else if (id === 'twin') twinMult *= 2;
      else if (id === 'fleet') fleetMult *= 2;
      else if (id === 'reserve') {
        coolant += 60;
        convMult *= 2;
      }
      audio.play('chime', { pitch: 1.2 });
      audio.play('success');
      stage++;
      sunPct = 100;
      levels = { auto: 0, drill: 0, conv: 0, turret: 0 };
      blotches = [];
      state = 'play';
      stateT = 0;
      const s = sunPos();
      addText(s.x, s.y, `Stage ${stage}`, '#fde68a', 24);
      setScore();
    }

    /* -------------------------------- pointer ------------------------------- */
    pointer.onDown = (p) => {
      const x = p.x;
      const y = p.y;
      if (state === 'bless') {
        if (stateT < 0.35) return;
        const rects = blessRects();
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i];
          if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
            pickBless(blessChoices[i]);
            return;
          }
        }
        return;
      }
      const cards = cardRects();
      for (let i = 0; i < cards.length; i++) {
        const r = cards[i];
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          pressedCard = i;
          buy(UPGRADES[i].id);
          return;
        }
      }
      spray(x, y);
    };
    pointer.onUp = () => {
      pressedCard = -1;
    };

    /* --------------------------------- frame -------------------------------- */
    api.onFrame((dt, t) => {
      time = t;
      if (W !== api.stage.width || H !== api.stage.height) {
        W = api.stage.width;
        H = api.stage.height;
        setScore();
      }
      stateT += dt;
      sprayPulse = Math.max(0, sprayPulse - dt * 4);

      if (state === 'play') {
        if (dps() > 0) {
          sunPct = Math.max(0, sunPct - dps() * dt);
          if (sunPct <= 0) extinguish();
        }
        if (cps() > 0) coolant += cps() * dt;
        // drip particles from blotches to hint at melt
        if (blotches.length && Math.random() < dt * 3) {
          const s = sunPos();
          const b = pick(blotches);
          particles.spawn({
            x: s.x + b.dx + rand(-b.r, b.r) * 0.4,
            y: s.y + b.dy + b.r * 0.5,
            vx: rand(-10, 10),
            vy: rand(30, 80),
            max: 0.7,
            size: rand(2, 4),
            color: '#1e1b4b',
            gravity: 60,
          });
        }
      }

      for (let i = texts.length - 1; i >= 0; i--) {
        const tx = texts[i];
        tx.t += dt;
        tx.y -= dt * 34;
        if (tx.t > tx.life) texts.splice(i, 1);
      }
      particles.update(dt);

      draw();
      if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) setScore();
    });

    function draw() {
      const w = W;
      const h = H;
      const s = sunPos();
      const b = clamp(sunPct / 100, 0, 1);

      // sky: darkens as the sun dims
      const topCol = lerpCol([10, 14, 40], [38, 22, 62], b);
      const botCol = lerpCol([16, 12, 30], [120, 60, 40], b);
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, topCol);
      sky.addColorStop(1, botCol);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // stars appear as the sky darkens
      const starA = 0.25 + (1 - b) * 0.65;
      for (const st of stars) {
        const tw = 0.6 + 0.4 * Math.sin(time * 2 + st.p);
        ctx.globalAlpha = starA * tw;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * h * 0.72, st.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // horizon glow
      const hz = ctx.createLinearGradient(0, h * 0.62, 0, h);
      hz.addColorStop(0, `rgba(255,140,60,0)`);
      hz.addColorStop(1, `rgba(255,120,50,${0.10 + b * 0.22})`);
      ctx.fillStyle = hz;
      ctx.fillRect(0, h * 0.62, w, h * 0.4);

      // sun corona
      const pulse = 1 + Math.sin(time * 3) * 0.03 + sprayPulse * 0.05;
      const glowR = s.r * (2.1 + b * 1.2) * pulse;
      const glow = ctx.createRadialGradient(s.x, s.y, s.r * 0.5, s.x, s.y, glowR);
      glow.addColorStop(0, `rgba(255,${Math.round(120 + 90 * b)},${Math.round(30 + 40 * b)},${0.34 + b * 0.36})`);
      glow.addColorStop(0.45, `rgba(255,${Math.round(90 + 60 * b)},40,${0.10 + b * 0.14})`);
      glow.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(s.x, s.y, glowR, 0, TAU);
      ctx.fill();

      // rotating rays
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(time * 0.12);
      const rayN = 14;
      for (let i = 0; i < rayN; i++) {
        const a = (i / rayN) * TAU;
        const len = s.r * (1.28 + 0.22 * Math.sin(time * 2 + i * 1.7)) * (0.55 + b * 0.65);
        ctx.strokeStyle = `rgba(255,210,80,${0.10 + b * 0.26})`;
        ctx.lineWidth = Math.max(2, s.r * 0.06);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * s.r * 1.04, Math.sin(a) * s.r * 1.04);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.restore();

      // sun disc
      const core = ctx.createRadialGradient(s.x - s.r * 0.28, s.y - s.r * 0.3, s.r * 0.1, s.x, s.y, s.r);
      core.addColorStop(0, lerpCol([70, 56, 78], [255, 248, 200], b));
      core.addColorStop(0.5, lerpCol([44, 36, 60], [255, 190, 60], b));
      core.addColorStop(1, lerpCol([28, 24, 44], [240, 110, 30], b));
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, TAU);
      ctx.fill();

      // blotches clipped to sun
      ctx.save();
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 0.98, 0, TAU);
      ctx.clip();
      for (const bl of blotches) {
        const age = clamp((time - bl.born) / 0.25, 0, 1);
        const grow = easeOutCubic(age);
        ctx.save();
        ctx.translate(s.x + bl.dx, s.y + bl.dy);
        ctx.rotate(bl.rot);
        ctx.beginPath();
        const n = bl.pts.length;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU;
          const rr = bl.r * grow * bl.pts[i % n];
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(22, 18, 46, 0.82)';
        ctx.fill();
        ctx.fillStyle = 'rgba(120, 90, 200, 0.35)';
        ctx.beginPath();
        ctx.arc(-bl.r * 0.25, -bl.r * 0.25, bl.r * 0.28, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // sun rim highlight
      ctx.strokeStyle = `rgba(255,255,255,${0.12 + b * 0.22})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r - 1, 0, TAU);
      ctx.stroke();

      // particles
      particles.draw(ctx);

      // floating texts
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const tx of texts) {
        const k = clamp(tx.t / tx.life, 0, 1);
        ctx.globalAlpha = 1 - k * k;
        ctx.fillStyle = tx.color;
        ctx.font = `700 ${tx.size}px ${FONT}`;
        ctx.fillText(tx.text, tx.x, tx.y);
      }
      ctx.globalAlpha = 1;

      // HUD text (top-left)
      drawHud();

      // upgrade bar
      drawBar();

      // extinguish overlay
      if (state === 'bless') drawBless();
    }

    function drawHud() {
      const w = W;
      const h = H;
      const pad = clamp(w * 0.02, 10, 20);
      const fs = clamp(w * 0.019, 12, 17);
      const top = pad + clamp(h * 0.085, 34, 46);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `600 ${fs}px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(`Sun ${Math.max(0, Math.ceil(sunPct))}%   ·   Coolant ${fmtNum(coolant)}   ·   Eclipse ×${eclipse().toFixed(1)}   ·   Stage ${stage}`, pad, top);
      ctx.font = `500 ${fs * 0.82}px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText(`Click ${fmtNum(clickDmg())}%   ·   ${dps().toFixed(1)}%/s   ·   ${cps().toFixed(1)} coolant/s`, pad, top + fs * 1.45);
    }

    function drawBar() {
      const w = W;
      const h = H;
      const top = barTop();
      // backdrop
      const g = ctx.createLinearGradient(0, top, 0, h);
      g.addColorStop(0, 'rgba(10, 8, 22, 0)');
      g.addColorStop(0.25, 'rgba(10, 8, 22, 0.55)');
      g.addColorStop(1, 'rgba(10, 8, 22, 0.86)');
      ctx.fillStyle = g;
      ctx.fillRect(0, top, w, h - top);

      const rects = cardRects();
      const icons: Record<UpgId, (c: CanvasRenderingContext2D, s: number) => void> = {
        auto: gSprayer,
        drill: gDrill,
        conv: gConveyor,
        turret: gTurret,
      };
      for (let i = 0; i < UPGRADES.length; i++) {
        const r = rects[i];
        const u = UPGRADES[i];
        const cost = costOf(u.id);
        const can = coolant >= cost;
        const press = pressedCard === i ? 0.96 : 1;
        ctx.save();
        ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
        ctx.scale(press, press);
        ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
        // card
        roundRectPath(ctx, r.x, r.y, r.w, r.h, clamp(r.w * 0.14, 10, 18));
        ctx.fillStyle = can ? hexToRgba(u.def.color, 0.2) : 'rgba(255,255,255,0.06)';
        ctx.fill();
        ctx.strokeStyle = can ? hexToRgba(u.def.color, 0.85) : 'rgba(255,255,255,0.14)';
        ctx.lineWidth = can ? 2 : 1.2;
        ctx.stroke();
        // icon bubble
        const bs = clamp(r.h * 0.36, 20, 42);
        const ix = r.x + r.w / 2;
        const iy = r.y + r.h * 0.34;
        ctx.fillStyle = can ? u.def.color : 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(ix, iy, bs * 0.66, 0, TAU);
        ctx.fill();
        ctx.save();
        ctx.translate(ix, iy);
        ctx.globalAlpha = can ? 1 : 0.55;
        icons[u.id](ctx, bs * 0.34);
        ctx.restore();
        // name
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = can ? '#ffffff' : 'rgba(255,255,255,0.6)';
        ctx.font = `600 ${clamp(r.w * 0.105, 10, 15)}px ${FONT}`;
        ctx.fillText(u.def.name, ix, r.y + r.h * 0.64);
        // level + cost
        ctx.font = `500 ${clamp(r.w * 0.09, 9, 13)}px ${FONT}`;
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillText(`Lv ${levels[u.id]}`, ix, r.y + r.h * 0.79);
        ctx.fillStyle = can ? u.def.color : 'rgba(255,255,255,0.4)';
        ctx.font = `700 ${clamp(r.w * 0.1, 10, 14)}px ${FONT}`;
        ctx.fillText(`${fmtNum(cost)} cool`, ix, r.y + r.h * 0.9);
        ctx.restore();
      }
    }

    function drawBless() {
      const w = W;
      const h = H;
      const k = easeOutCubic(clamp(stateT / 0.4, 0, 1));
      ctx.fillStyle = `rgba(6, 5, 16, ${0.62 * k})`;
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = k;
      ctx.fillStyle = '#fde68a';
      ctx.font = `700 ${clamp(w * 0.036, 18, 32)}px ${FONT}`;
      ctx.fillText('Sun extinguished! Pick a dark blessing:', w / 2, h * 0.2);
      ctx.globalAlpha = 1;
      const rects = blessRects();
      const icons: Record<BlessId, (c: CanvasRenderingContext2D, s: number) => void> = {
        eclipse: gEclipse,
        twin: gSun,
        fleet: gTurret,
        reserve: gDrop,
      };
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        const id = blessChoices[i];
        const def = BLESSINGS[id];
        const pop = easeOutBack(clamp((stateT - 0.1 - i * 0.08) / 0.35, 0, 1));
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        ctx.save();
        ctx.globalAlpha = clamp(pop, 0, 1);
        ctx.translate(cx, cy);
        ctx.scale(0.7 + pop * 0.3, 0.7 + pop * 0.3);
        ctx.translate(-cx, -cy);
        roundRectPath(ctx, r.x, r.y, r.w, r.h, 20);
        ctx.fillStyle = 'rgba(22, 18, 42, 0.96)';
        ctx.fill();
        ctx.strokeStyle = hexToRgba(def.color, 0.9);
        ctx.lineWidth = 2.5;
        ctx.stroke();
        // icon
        ctx.fillStyle = hexToRgba(def.color, 0.22);
        ctx.beginPath();
        ctx.arc(cx, r.y + r.h * 0.3, Math.min(r.w, r.h) * 0.17, 0, TAU);
        ctx.fill();
        ctx.save();
        ctx.translate(cx, r.y + r.h * 0.3);
        ctx.fillStyle = def.color;
        icons[id](ctx, Math.min(r.w, r.h) * 0.11);
        ctx.restore();
        // name
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = `700 ${clamp(r.w * 0.115, 12, 19)}px ${FONT}`;
        ctx.fillText(def.name, cx, r.y + r.h * 0.56);
        // desc (wrapped roughly)
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.font = `500 ${clamp(r.w * 0.09, 10, 14)}px ${FONT}`;
        const words = def.desc.split(' ');
        let line = '';
        let ly = r.y + r.h * 0.72;
        for (const wd of words) {
          const test = line ? line + ' ' + wd : wd;
          if (ctx.measureText(test).width > r.w * 0.82 && line) {
            ctx.fillText(line, cx, ly);
            ly += clamp(r.w * 0.11, 13, 18);
            line = wd;
          } else line = test;
        }
        if (line) ctx.fillText(line, cx, ly);
        ctx.restore();
      }
    }

    setScore();
    api.hint('Tap anywhere to spray the sun — buy upgrades below with Coolant');

    return {
      destroy() {
        pointer.onDown = undefined;
        pointer.onUp = undefined;
        particles.clear();
      },
    };
  },
};

export default game;

import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, easeOutCubic, easeOutBack, roundRectPath, TAU, hexToRgba } from '../lib/math';
import { Particles } from '../lib/particles';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

type CardId = 'strike' | 'guard' | 'charge' | 'combo' | 'heavy';
interface CardDef { name: string; cost: number; c1: string; c2: string }
const CARDS: Record<CardId, CardDef> = {
  strike: { name: 'Strike', cost: 1, c1: '#ff7a59', c2: '#a81f3a' },
  guard: { name: 'Guard', cost: 1, c1: '#4aa8ff', c2: '#1b4fb8' },
  charge: { name: 'Charge', cost: 0, c1: '#ffd23f', c2: '#b8730a' },
  combo: { name: 'Combo', cost: 1, c1: '#c77dff', c2: '#5c22b0' },
  heavy: { name: 'Heavy', cost: 2, c1: '#ff9f0a', c2: '#8f3600' },
};

type RelicId = 'heart' | 'whetstone' | 'core' | 'sigil' | 'bulwark';
interface RelicDef { name: string; desc: string; color: string }
const RELICS: Record<RelicId, RelicDef> = {
  heart: { name: 'Iron Heart', desc: '+6 Max HP, heal 6', color: '#ff5d73' },
  whetstone: { name: 'Whetstone', desc: '+1 damage per hit', color: '#ff9f0a' },
  core: { name: 'Energy Core', desc: '+1 Energy each turn', color: '#ffd23f' },
  sigil: { name: 'Vampiric Sigil', desc: 'Heal 4 HP after battle', color: '#ff5d9e' },
  bulwark: { name: 'Bulwark', desc: '+3 Block each turn', color: '#4aa8ff' },
};
const RELIC_IDS: RelicId[] = ['heart', 'whetstone', 'core', 'sigil', 'bulwark'];

type EnemyKind = 'slime' | 'bat' | 'golem';
type Step = 'A' | 'D' | 'C';
interface EnemySpec { kind: EnemyKind; name: string; hp: number; atk: number; def: number; cycle: Step[] }
const FLOORS: EnemySpec[][] = [
  [
    { kind: 'slime', name: 'Gloop', hp: 14, atk: 5, def: 4, cycle: ['A', 'D', 'A'] },
    { kind: 'bat', name: 'Dusk Bat', hp: 10, atk: 3, def: 0, cycle: ['A', 'C', 'A'] },
  ],
  [
    { kind: 'slime', name: 'Gloop', hp: 17, atk: 6, def: 5, cycle: ['A', 'D', 'A'] },
    { kind: 'bat', name: 'Dusk Bat', hp: 12, atk: 4, def: 0, cycle: ['A', 'C', 'A'] },
    { kind: 'slime', name: 'Gloopling', hp: 12, atk: 5, def: 4, cycle: ['A', 'A', 'D'] },
  ],
  [
    { kind: 'golem', name: 'Rubble Golem', hp: 24, atk: 8, def: 6, cycle: ['D', 'A', 'C', 'A'] },
    { kind: 'bat', name: 'Dusk Bat', hp: 13, atk: 4, def: 0, cycle: ['A', 'C', 'A'] },
    { kind: 'slime', name: 'Gloop', hp: 18, atk: 6, def: 5, cycle: ['A', 'D', 'A'] },
  ],
  [
    { kind: 'golem', name: 'Rubble Golem', hp: 28, atk: 9, def: 7, cycle: ['D', 'A', 'C', 'A'] },
    { kind: 'slime', name: 'Toxic Gloop', hp: 22, atk: 7, def: 6, cycle: ['A', 'D', 'A'] },
    { kind: 'bat', name: 'Void Bat', hp: 16, atk: 5, def: 0, cycle: ['A', 'C', 'A'] },
  ],
  [
    { kind: 'golem', name: 'Colossus', hp: 42, atk: 10, def: 8, cycle: ['D', 'A', 'C', 'A'] },
    { kind: 'slime', name: 'Gloop King', hp: 20, atk: 7, def: 6, cycle: ['A', 'D', 'A'] },
    { kind: 'bat', name: 'Void Bat', hp: 14, atk: 5, def: 0, cycle: ['A', 'C', 'A'] },
  ],
];
const MAX_FLOOR = 5;
const START_DECK: CardId[] = ['strike', 'guard', 'charge', 'combo', 'strike', 'strike', 'guard', 'heavy', 'strike', 'guard'];

/* ------------------------------ icon helpers ------------------------------ */
function pathSword(ctx: CanvasRenderingContext2D, s: number) {
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.17, -s * 0.72);
  ctx.lineTo(s * 0.17, s * 0.12);
  ctx.lineTo(-s * 0.17, s * 0.12);
  ctx.lineTo(-s * 0.17, -s * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-s * 0.4, s * 0.1, s * 0.8, s * 0.15);
  ctx.fillRect(-s * 0.085, s * 0.1, s * 0.17, s * 0.52);
  ctx.beginPath();
  ctx.arc(0, s * 0.68, s * 0.13, 0, TAU);
  ctx.fill();
  ctx.restore();
}
function pathShield(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.88);
  ctx.lineTo(s * 0.7, -s * 0.58);
  ctx.lineTo(s * 0.7, s * 0.02);
  ctx.quadraticCurveTo(s * 0.64, s * 0.62, 0, s * 0.92);
  ctx.quadraticCurveTo(-s * 0.64, s * 0.62, -s * 0.7, s * 0.02);
  ctx.lineTo(-s * 0.7, -s * 0.58);
  ctx.closePath();
  ctx.fill();
}
function pathBolt(ctx: CanvasRenderingContext2D, s: number) {
  const p: [number, number][] = [[0.12, -1], [-0.58, 0.12], [-0.06, 0.12], [-0.18, 1], [0.58, -0.16], [0.06, -0.16]];
  ctx.beginPath();
  p.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)));
  ctx.closePath();
  ctx.fill();
}
function pathHeart(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.84);
  ctx.bezierCurveTo(-s * 1.18, s * 0.06, -s * 0.76, -s * 0.98, 0, -s * 0.32);
  ctx.bezierCurveTo(s * 0.76, -s * 0.98, s * 1.18, s * 0.06, 0, s * 0.84);
  ctx.closePath();
  ctx.fill();
}
function pathDrop(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.92);
  ctx.bezierCurveTo(s * 0.26, -s * 0.36, s * 0.68, -s * 0.02, s * 0.68, s * 0.3);
  ctx.arc(0, s * 0.3, s * 0.68, 0, Math.PI);
  ctx.bezierCurveTo(-s * 0.68, -s * 0.02, -s * 0.26, -s * 0.36, 0, -s * 0.92);
  ctx.closePath();
  ctx.fill();
}
function pathHammer(ctx: CanvasRenderingContext2D, s: number) {
  ctx.save();
  ctx.rotate(-0.5);
  roundRectPath(ctx, -s * 0.64, -s * 0.86, s * 1.28, s * 0.62, s * 0.14);
  ctx.fill();
  ctx.fillRect(-s * 0.11, -s * 0.26, s * 0.22, s * 1.08);
  ctx.restore();
}

interface Enemy {
  kind: EnemyKind;
  name: string;
  hp: number;
  maxHp: number;
  block: number;
  atk: number;
  def: number;
  cycle: Step[];
  step: number;
  charged: boolean;
  slot: number;
  x: number;
  y: number;
  r: number;
  bob: number;
  flash: number;
  shake: number;
  dying: boolean;
  dieT: number;
  spawnT: number;
}

interface HandCard {
  uid: number;
  id: CardId;
  x: number;
  y: number;
  anim: number;
}

interface FloatText { x: number; y: number; text: string; color: string; t: number; life: number; size: number }
interface SlashFx { x: number; y: number; r: number; t: number; color: string; flip: number }
interface GhostCard { id: CardId; x0: number; y0: number; x1: number; y1: number; t: number; w: number; h: number }
interface Ring { x: number; y: number; r: number; t: number; color: string; max: number }

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;
    const parts = new Particles(420);

    let w = 0;
    let h = 0;
    let topBarH = 34;
    let pad = 12;
    let enemyY = 110;
    let er = 40;
    let playTop = 200;
    let heroW = 140;
    let btn = { x: 0, y: 0, w: 0, h: 0 };

    let floor = 1;
    let cleared = 0;
    let best = storage.get<number>('card-rogue:best', 0);
    let maxHp = 40;
    let hp = 40;
    let block = 0;
    let energy = 3;
    let energyPerTurn = 3;
    let pendingEnergy = 0;
    let whet = 0;
    let bulwark = 0;
    let relicCounts: Partial<Record<RelicId, number>> = {};
    let strikePlayed = false;

    let state: 'player' | 'winning' | 'enemy' | 'reward' | 'victory' | 'defeat' = 'player';
    let stateT = 0;
    let time = 0;
    let shake = 0;
    let heroFlash = 0;
    let heroShake = 0;
    let energyFlash = 0;

    let enemies: Enemy[] = [];
    let hand: HandCard[] = [];
    let drawPile: CardId[] = [];
    let discardPile: CardId[] = [];
    let selected: number | null = null;
    let hoverUid = -1;
    let uidSeq = 1;
    let rewardCards: RelicId[] = [];

    const floats: FloatText[] = [];
    const slashes: SlashFx[] = [];
    const ghosts: GhostCard[] = [];
    const rings: Ring[] = [];
    let timers: { t: number; fn: () => void }[] = [];

    /* ------------------------------- helpers ------------------------------- */
    function after(delay: number, fn: () => void) {
      timers.push({ t: delay, fn });
    }
    function addFloat(x: number, y: number, text: string, color: string, size: number, life = 0.9) {
      floats.push({ x, y, text, color, t: 0, life, size });
      if (floats.length > 32) floats.shift();
    }
    function addSlash(x: number, y: number, r: number, color: string) {
      slashes.push({ x, y, r, t: 0, color, flip: rand(-0.6, 0.6) });
    }
    function addRing(x: number, y: number, r: number, color: string, max = 0.45) {
      rings.push({ x, y, r, t: 0, color, max });
    }
    function heroPos() {
      return { x: pad + heroW / 2, y: h - pad - clamp(h * 0.12, 44, 78) };
    }

    /* -------------------------------- layout ------------------------------- */
    function enemyPos(slot: number) {
      const n = enemies.length;
      let off = 0;
      if (n === 2) off = slot === 0 ? 0 : 0.27;
      else if (n >= 3) off = slot === 0 ? 0 : slot === 1 ? -0.27 : 0.27;
      return { x: w * (0.5 + off), y: enemyY + Math.sin(slot * 1.7 + 0.4) * er * 0.05 };
    }
    function placeEnemies() {
      for (const e of enemies) {
        const p = enemyPos(e.slot);
        e.x = p.x;
        e.y = p.y;
        e.r = er;
      }
    }
    function applyLayout(nw: number, nh: number) {
      w = nw;
      h = nh;
      const m = Math.min(w, h);
      topBarH = clamp(h * 0.07, 22, 44);
      pad = clamp(m * 0.03, 6, 18);
      enemyY = topBarH + clamp(h * 0.17, 48, 150);
      er = clamp(m * 0.085, 22, 50);
      heroW = clamp(w * 0.19, 62, 150);
      const nameF = clamp(er * 0.42, 9, 15);
      const barH = clamp(er * 0.24, 6, 11);
      const enemyBottom = enemyY + er + nameF * 1.15 + barH + 6;
      playTop = enemyBottom + clamp(h * 0.02, 6, 14);
      const bw = clamp(w * 0.17, 58, 138);
      const bh = clamp(h * 0.1, 34, 56);
      btn = { x: w - pad - bw, y: h - pad - bh, w: bw, h: bh };
      placeEnemies();
      motes = [];
      for (let i = 0; i < 26; i++) motes.push({ x: rand(0, 1), y: rand(0, 1), r: rand(0.6, 2), ph: rand(0, TAU), sp: rand(0.5, 1.6) });
    }
    function handLayout() {
      const n = Math.max(1, hand.length);
      const handL = pad + heroW + clamp(w * 0.015, 4, 14);
      const handR = btn.x - clamp(w * 0.015, 4, 14);
      const avail = Math.max(60, handR - handL);
      const cardH0 = clamp(h * 0.24, 74, 180);
      const cardW0 = cardH0 * 0.7;
      const gap = clamp(w * 0.01, 4, 10);
      const maxW = (avail - gap * (n - 1)) / n;
      const sc = Math.min(1, maxW / cardW0);
      const cw = cardW0 * sc;
      const ch = cardH0 * sc;
      const total = cw * n + gap * (n - 1);
      const x0 = handL + (avail - total) / 2 + cw / 2;
      const baseY = h - ch / 2 - clamp(h * 0.02, 5, 12);
      return { cw, ch, x0, step: cw + gap, baseY, handL, handR };
    }
    function cardTarget(i: number, L: ReturnType<typeof handLayout>) {
      const c = hand[i];
      const raise = selected === c.uid ? L.ch * 0.2 : hoverUid === c.uid && state === 'player' ? L.ch * 0.09 : 0;
      return { x: L.x0 + i * L.step, y: L.baseY - raise };
    }

    /* ----------------------------- run / floors ---------------------------- */
    function updateScore() {
      api.setScore('Floor cleared', `${cleared} / ${MAX_FLOOR}`, best > 0 ? `Best ${best}` : undefined);
    }
    function startRun() {
      timers = [];
      floats.length = 0;
      slashes.length = 0;
      ghosts.length = 0;
      rings.length = 0;
      parts.clear();
      cleared = 0;
      maxHp = 40;
      hp = 40;
      block = 0;
      whet = 0;
      bulwark = 0;
      energyPerTurn = 3;
      pendingEnergy = 0;
      relicCounts = {};
      selected = null;
      hoverUid = -1;
      shake = 0;
      updateScore();
      api.setProgress(0);
      startFloor(1, true);
      audio.play('click', { pitch: 1.1 });
    }
    function startFloor(f: number, ordered: boolean) {
      floor = f;
      enemies = FLOORS[f - 1].map((s, i) => ({
        kind: s.kind, name: s.name, hp: s.hp, maxHp: s.hp, block: 0, atk: s.atk, def: s.def,
        cycle: s.cycle.slice(), step: 0, charged: false, slot: i, x: w * 0.5, y: enemyY, r: er,
        bob: rand(0, TAU), flash: 0, shake: 0, dying: false, dieT: 0, spawnT: 0,
      }));
      hand = [];
      discardPile = [];
      drawPile = START_DECK.slice();
      if (!ordered) {
        for (let i = drawPile.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = drawPile[i];
          drawPile[i] = drawPile[j];
          drawPile[j] = tmp;
        }
      }
      if (w > 0) placeEnemies();
      startPlayerTurn();
    }
    function drawOne(): HandCard | null {
      if (!drawPile.length) {
        if (!discardPile.length) return null;
        for (let i = discardPile.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = discardPile[i];
          discardPile[i] = discardPile[j];
          discardPile[j] = tmp;
        }
        drawPile = discardPile;
        discardPile = [];
      }
      const id = drawPile.shift() as CardId;
      const c: HandCard = { uid: uidSeq++, id, x: pad + 14, y: topBarH + 16, anim: 0 };
      hand.push(c);
      return c;
    }
    function startPlayerTurn() {
      state = 'player';
      stateT = 0;
      selected = null;
      strikePlayed = false;
      block = bulwark * 3;
      energy = energyPerTurn + pendingEnergy;
      pendingEnergy = 0;
      energyFlash = 1;
      for (let i = 0; i < 4; i++) drawOne();
      audio.play('tick', { pitch: 1.15, gain: 0.08 });
    }

    /* ------------------------------ card play ------------------------------ */
    function firstAlive(): Enemy | null {
      for (const e of enemies) if (e.hp > 0 && !e.dying) return e;
      return null;
    }
    function handIdx(uid: number) {
      return hand.findIndex((c) => c.uid === uid);
    }
    function tryPlayAt(px: number, py: number) {
      if (state !== 'player') return;
      const target = firstAlive();
      if (!target) return;
      let idx = -1;
      if (selected !== null) {
        const i = handIdx(selected);
        if (i >= 0 && CARDS[hand[i].id].cost <= energy) idx = i;
      }
      if (idx < 0) idx = hand.findIndex((c) => CARDS[c.id].cost <= energy);
      if (idx < 0) {
        selected = null;
        audio.play('error', { pitch: 0.9, gain: 0.14 });
        const fx = clamp(px, 60, w - 60);
        const fy = clamp(py, playTop + 20, h - 80);
        addFloat(fx, fy, energy <= 0 ? 'Out of energy!' : 'Too expensive', '#ffb3c0', clamp(er * 0.44, 12, 18), 0.8);
        return;
      }
      playCard(idx, target);
    }
    function hitEnemy(e: Enemy, dmg: number, hitIndex: number) {
      if (e.hp <= 0) return;
      const blocked = Math.min(e.block, dmg);
      e.block -= blocked;
      const loss = dmg - blocked;
      e.hp = Math.max(0, e.hp - loss);
      e.flash = 1;
      e.shake = 1;
      shake = Math.min(1, shake + 0.35);
      const fs = clamp(e.r * 0.74, 18, 34);
      if (loss > 0) {
        addFloat(e.x + rand(-e.r * 0.25, e.r * 0.25), e.y - e.r * (0.3 + hitIndex * 0.35), `-${loss}`, hitIndex === 1 ? '#e0c3ff' : '#fff1c9', fs, 0.85);
      }
      if (blocked > 0) {
        addFloat(e.x + e.r * 0.55, e.y - e.r * 0.5, `Blocked ${blocked}`, '#6fc3ff', clamp(e.r * 0.4, 12, 18), 0.75);
      }
      parts.burst(e.x, e.y, {
        count: loss > 0 ? 14 : 8,
        colors: loss > 0 ? ['#ffd23f', '#ff9f0a', '#ffffff', '#ff7a59'] : ['#6fc3ff', '#b8e2ff'],
        speed: 250, gravity: 260, life: 0.55, size: 4, shape: 'spark',
      });
      parts.burst(e.x, e.y, { count: 6, colors: ['#ffffff', '#ffe6a8'], speed: 150, gravity: 360, life: 0.6, size: 3 });
      audio.play('pop', { pitch: clamp(1.25 - e.r * 0.006, 0.7, 1.2) * (hitIndex === 1 ? 1.15 : 1), gain: 0.2 });
      if (e.hp <= 0 && !e.dying) killEnemy(e);
    }
    function killEnemy(e: Enemy) {
      e.dying = true;
      e.dieT = 0;
      e.block = 0;
      const cols = e.kind === 'slime' ? ['#5ee08a', '#a8ffbf', '#1f8a4c'] : e.kind === 'bat' ? ['#a170ff', '#d8c2ff', '#4a2b9e'] : ['#9aa7bd', '#d7deea', '#5c6b85'];
      parts.burst(e.x, e.y, { count: 26, colors: cols, speed: 260, gravity: 300, life: 0.8, size: 5 });
      parts.burst(e.x, e.y, { count: 14, colors: ['#ffd23f', '#ffffff'], speed: 190, gravity: 120, life: 0.7, size: 4, shape: 'spark' });
      audio.play('shatter', { pitch: e.kind === 'golem' ? 0.7 : 1.05, gain: 0.22 });
      addRing(e.x, e.y, e.r, '#ffd23f', 0.5);
      if (enemies.every((en) => en.hp <= 0)) {
        state = 'winning';
        stateT = 0;
        selected = null;
        after(0.65, () => {
          if (state === 'winning') winBattle();
        });
      }
    }
    function playCard(idx: number, target: Enemy) {
      const c = hand[idx];
      if (!c) return;
      const def = CARDS[c.id];
      if (def.cost > energy) return;
      hand.splice(idx, 1);
      discardPile.push(c.id);
      energy -= def.cost;
      selected = null;
      energyFlash = 1;
      const L = handLayout();
      ghosts.push({ id: c.id, x0: c.x, y0: c.y, x1: target.x, y1: target.y, t: 0, w: L.cw, h: L.ch });
      const hpx = heroPos();
      if (c.id === 'strike' || c.id === 'heavy') {
        const dmg = (c.id === 'strike' ? 6 : 12) + whet;
        addSlash(target.x, target.y, target.r * 1.25, c.id === 'heavy' ? '#ffb340' : '#ffd6c9');
        audio.play('slice', { pitch: c.id === 'heavy' ? 0.75 : 1.05 });
        hitEnemy(target, dmg, 0);
        if (c.id === 'strike') strikePlayed = true;
        if (c.id === 'heavy') {
          shake = Math.min(1, shake + 0.5);
          audio.play('thud', { pitch: 1.15, gain: 0.25 });
        }
      } else if (c.id === 'combo') {
        const dmg = 4 + whet;
        const hits = strikePlayed ? 2 : 1;
        addSlash(target.x, target.y, target.r * 1.25, '#e0c3ff');
        audio.play('slice', { pitch: 1.3 });
        hitEnemy(target, dmg, 0);
        if (hits === 2) {
          addFloat(target.x, target.y - target.r * 1.65, 'COMBO ×2', '#c77dff', clamp(er * 0.5, 14, 22), 0.9);
          after(0.15, () => {
            if (target.hp > 0 && !target.dying) {
              addSlash(target.x, target.y, target.r * 1.4, '#c77dff');
              audio.play('slice', { pitch: 1.55 });
              hitEnemy(target, dmg, 1);
            }
          });
        }
      } else if (c.id === 'guard') {
        block += 5;
        addRing(hpx.x, hpx.y, er * 0.95, '#6fc3ff', 0.45);
        addFloat(hpx.x, hpx.y - er * 0.95, '+5 Block', '#6fc3ff', clamp(er * 0.46, 13, 20), 0.9);
        parts.burst(hpx.x, hpx.y, { count: 12, colors: ['#6fc3ff', '#b8e2ff', '#ffffff'], speed: 150, life: 0.55, size: 3 });
        audio.play('chime', { pitch: 0.9 });
      } else {
        pendingEnergy += 2;
        addRing(hpx.x, hpx.y, er * 0.85, '#ffd23f', 0.45);
        addFloat(hpx.x, hpx.y - er * 0.95, '+2 Energy next', '#ffd23f', clamp(er * 0.42, 12, 19), 0.95);
        parts.burst(hpx.x, hpx.y, { count: 12, colors: ['#ffd23f', '#fff3b0', '#ffffff'], speed: 150, life: 0.55, size: 3 });
        audio.tone(520, 0.16, { type: 'triangle', gain: 0.16, slideTo: 980 });
      }
    }

    /* ------------------------------ enemy turn ----------------------------- */
    function endTurn() {
      if (state !== 'player') return;
      selected = null;
      for (const c of hand) discardPile.push(c.id);
      hand = [];
      state = 'enemy';
      stateT = 0;
      audio.play('click', { pitch: 0.8 });
      const alive = enemies.filter((e) => e.hp > 0);
      let delay = 0.35;
      for (const e of alive) {
        after(delay, () => enemyAct(e));
        delay += 0.62;
      }
      after(delay + 0.15, () => {
        if (state === 'enemy') startPlayerTurn();
      });
    }
    function enemyAct(e: Enemy) {
      if (state !== 'enemy' || e.hp <= 0) return;
      e.block = 0;
      const step = e.cycle[e.step % e.cycle.length];
      e.bob += 0.5;
      if (step === 'A') {
        const dmg = Math.round(e.atk * (e.charged ? 1.6 : 1));
        e.charged = false;
        const absorbed = Math.min(block, dmg);
        block -= absorbed;
        const left = dmg - absorbed;
        const hp2 = heroPos();
        heroShake = 1;
        heroFlash = 1;
        shake = Math.min(1, shake + 0.7);
        if (left > 0) {
          hp = Math.max(0, hp - left);
          addFloat(hp2.x, hp2.y - er * 0.9, `-${left}`, '#ff5d73', clamp(er * 0.62, 16, 28), 0.95);
          audio.play('thud', { pitch: 0.9 });
          parts.burst(hp2.x, hp2.y, { count: 10, colors: ['#ff5d73', '#ffb3c0', '#ffffff'], speed: 170, gravity: 220, life: 0.5, size: 3 });
        }
        if (absorbed > 0) {
          addFloat(hp2.x + 30, hp2.y - er * 0.55, `Blocked ${absorbed}`, '#6fc3ff', clamp(er * 0.38, 11, 17), 0.8);
          audio.play('tick', { pitch: 1.2 });
          parts.burst(hp2.x, hp2.y, { count: 6, colors: ['#6fc3ff', '#ffffff'], speed: 120, life: 0.4, size: 3 });
        }
        if (hp <= 0) {
          defeat();
          return;
        }
      } else if (step === 'D') {
        e.block += e.def;
        addFloat(e.x, e.y - e.r * 1.15, `+${e.def} Block`, '#6fc3ff', clamp(er * 0.44, 13, 20), 0.85);
        addRing(e.x, e.y, e.r * 0.95, '#6fc3ff', 0.4);
        parts.burst(e.x, e.y, { count: 8, colors: ['#6fc3ff', '#b8e2ff'], speed: 110, life: 0.45, size: 3 });
        audio.play('tick', { pitch: 0.8 });
      } else {
        e.charged = true;
        addFloat(e.x, e.y - e.r * 1.15, 'Charging!', '#ffd23f', clamp(er * 0.44, 13, 20), 0.9);
        addRing(e.x, e.y, e.r * 1.15, '#ffd23f', 0.45);
        audio.tone(330, 0.2, { type: 'sawtooth', gain: 0.1, slideTo: 780 });
      }
      e.step = (e.step + 1) % e.cycle.length;
    }
    function defeat() {
      state = 'defeat';
      stateT = 0;
      selected = null;
      hand = [];
      if (cleared > best) {
        best = cleared;
        storage.set('card-rogue:best', best);
      }
      updateScore();
      audio.play('error');
      audio.play('thud', { pitch: 0.7 });
    }
    function pickRewards(): RelicId[] {
      const pool = RELIC_IDS.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      return pool.slice(0, 3);
    }
    function winBattle() {
      cleared = floor;
      if (cleared > best) {
        best = cleared;
        storage.set('card-rogue:best', best);
      }
      updateScore();
      api.setProgress(cleared / MAX_FLOOR);
      const sg = relicCounts.sigil ?? 0;
      if (sg > 0 && hp > 0) {
        const heal = Math.min(maxHp - hp, 4 * sg);
        if (heal > 0) {
          hp += heal;
          const hp2 = heroPos();
          addFloat(hp2.x, hp2.y - er * 0.8, `+${heal} HP`, '#7dffa8', clamp(er * 0.44, 13, 20), 0.95);
        }
      }
      if (floor >= MAX_FLOOR) {
        state = 'victory';
        stateT = 0;
        audio.play('success');
        audio.tone(1046, 0.6, { type: 'triangle', gain: 0.16, delay: 0.22 });
        audio.play('bell', { pitch: 1.1 });
      } else {
        state = 'reward';
        stateT = 0;
        rewardCards = pickRewards();
        audio.play('success');
      }
    }
    function applyRelic(id: RelicId) {
      relicCounts[id] = (relicCounts[id] ?? 0) + 1;
      if (id === 'heart') {
        maxHp += 6;
        hp = Math.min(maxHp, hp + 6);
      } else if (id === 'whetstone') whet += 1;
      else if (id === 'core') energyPerTurn += 1;
      else if (id === 'bulwark') bulwark += 1;
      const def = RELICS[id];
      addFloat(w / 2, h * 0.3, `${def.name}!`, def.color, clamp(Math.min(w, h) * 0.055, 16, 30), 1.25);
      audio.play('bell', { pitch: 1.15 });
      parts.burst(w / 2, h * 0.46, { count: 26, colors: [def.color, '#ffffff', '#ffd23f'], speed: 240, life: 0.8, size: 4, gravity: 120 });
      startFloor(floor + 1, false);
    }

    /* -------------------------------- input -------------------------------- */
    let hoverBtn = false;
    function rewardLayout() {
      const rw = clamp(Math.min(w * 0.26, h * 0.3), 64, 150);
      const rh = rw * 1.42;
      const gap = rw * 0.1;
      const total = rw * 3 + gap * 2;
      const x0 = w / 2 - total / 2 + rw / 2;
      const cy = h * 0.56;
      return { rw, rh, x0, step: rw + gap, cy };
    }
    pointer.onDown = (p) => {
      if (state === 'reward') {
        if (stateT < 0.2) return;
        const R = rewardLayout();
        for (let i = 0; i < rewardCards.length; i++) {
          const cx = R.x0 + i * R.step;
          if (Math.abs(p.x - cx) <= R.rw / 2 && Math.abs(p.y - R.cy) <= R.rh / 2) {
            applyRelic(rewardCards[i]);
            return;
          }
        }
        return;
      }
      if (state === 'victory' || state === 'defeat') {
        if (stateT > 0.45) startRun();
        return;
      }
      if (state !== 'player') return;
      if (p.x >= btn.x && p.x <= btn.x + btn.w && p.y >= btn.y && p.y <= btn.y + btn.h) {
        endTurn();
        return;
      }
      const L = handLayout();
      for (let i = hand.length - 1; i >= 0; i--) {
        const c = hand[i];
        if (Math.abs(p.x - c.x) <= L.cw * 0.52 && Math.abs(p.y - c.y) <= L.ch * 0.52) {
          if (selected === c.uid) {
            selected = null;
            audio.play('tick', { pitch: 0.9 });
          } else if (CARDS[c.id].cost <= energy) {
            selected = c.uid;
            audio.play('click', { pitch: 1.25 });
          } else {
            selected = null;
            audio.play('error', { pitch: 0.85, gain: 0.14 });
            addFloat(c.x, c.y - L.ch * 0.55, 'Not enough energy', '#ffb3c0', clamp(L.cw * 0.16, 10, 15), 0.75);
          }
          return;
        }
      }
      if (p.y >= topBarH * 0.9) tryPlayAt(p.x, p.y);
    };

    /* --------------------------------- draw -------------------------------- */
    let motes: { x: number; y: number; r: number; ph: number; sp: number }[] = [];
    function drawBackground() {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1a1230');
      g.addColorStop(0.45, '#2a1638');
      g.addColorStop(0.8, '#1a1026');
      g.addColorStop(1, '#110a19');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const rg = ctx.createRadialGradient(w * 0.5, enemyY, er * 0.4, w * 0.5, enemyY, Math.max(w, h) * 0.62);
      rg.addColorStop(0, 'rgba(255,159,10,0.22)');
      rg.addColorStop(0.5, 'rgba(255,110,40,0.07)');
      rg.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.78);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.44)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);
    }
    function drawMotes(t: number) {
      ctx.save();
      ctx.fillStyle = '#ffcf7a';
      for (const m of motes) {
        const yy = (((m.y - t * m.sp * 0.045) % 1) + 1) % 1;
        ctx.globalAlpha = Math.max(0, 0.16 + 0.14 * Math.sin(t * m.sp * 3 + m.ph));
        ctx.beginPath();
        ctx.arc(m.x * w, yy * h, m.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    function drawEyes(rr: number, ey: number, look: number, hurt: boolean, col: string) {
      const ex = rr * 0.3;
      const ew = rr * 0.19;
      const eh = rr * 0.23;
      for (const s of [-1, 1]) {
        const cx = s * ex;
        if (hurt) {
          ctx.strokeStyle = col;
          ctx.lineWidth = Math.max(1.6, rr * 0.075);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx + s * ew * 0.8, ey - eh * 0.85);
          ctx.lineTo(cx - s * ew * 0.8, ey);
          ctx.lineTo(cx + s * ew * 0.8, ey + eh * 0.85);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(cx, ey, ew, eh, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(cx + look * rr * 0.05, ey + rr * 0.02, ew * 0.52, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.beginPath();
          ctx.arc(cx - ew * 0.15 + look * rr * 0.05, ey - eh * 0.28, ew * 0.17, 0, TAU);
          ctx.fill();
        }
      }
    }
    function drawSlime(r: number, e: Enemy) {
      const sq = 1 + Math.sin(time * 3 + e.bob) * 0.04;
      const grd = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
      grd.addColorStop(0, '#b6ffcf');
      grd.addColorStop(0.4, '#4fe08a');
      grd.addColorStop(1, '#1f8f52');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(-r * 0.95, r * 0.55);
      ctx.bezierCurveTo(-r * 1.05, -r * 0.1, -r * 0.7, -r * 0.95 * sq, 0, -r * 0.92 * sq);
      ctx.bezierCurveTo(r * 0.7, -r * 0.95 * sq, r * 1.05, -r * 0.1, r * 0.95, r * 0.55);
      ctx.quadraticCurveTo(r * 0.9, r * 0.9, r * 0.4, r * 0.82);
      ctx.quadraticCurveTo(0, r * 0.7, -r * 0.4, r * 0.82);
      ctx.quadraticCurveTo(-r * 0.9, r * 0.9, -r * 0.95, r * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = Math.max(1.5, r * 0.04);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.36, -r * 0.48, r * 0.24, r * 0.14, -0.5, 0, TAU);
      ctx.fill();
      drawEyes(r, -r * 0.04, 0.6, e.flash > 0.3, '#14351f');
    }
    function drawBat(r: number, e: Enemy) {
      const flap = Math.sin(time * 9 + e.bob);
      const wg = ctx.createLinearGradient(0, -r, 0, r * 0.6);
      wg.addColorStop(0, '#7a4cff');
      wg.addColorStop(1, '#3a1f80');
      ctx.fillStyle = wg;
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.scale(s, 1);
        ctx.beginPath();
        ctx.moveTo(r * 0.25, -r * 0.12);
        ctx.quadraticCurveTo(r * 0.85, -r * (0.8 + flap * 0.4), r * 1.58, -r * (0.32 + flap * 0.55));
        ctx.quadraticCurveTo(r * 1.22, -r * (0.02 + flap * 0.2), r * 1.4, r * (0.46 - flap * 0.2));
        ctx.quadraticCurveTo(r * 0.95, r * 0.18, r * 0.78, r * 0.52);
        ctx.quadraticCurveTo(r * 0.55, r * 0.22, r * 0.25, r * 0.34);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // ears
      ctx.fillStyle = '#6b3fe0';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * r * 0.2, -r * 0.62);
        ctx.lineTo(s * r * 0.5, -r * 1.08);
        ctx.lineTo(s * r * 0.56, -r * 0.5);
        ctx.closePath();
        ctx.fill();
      }
      // body
      const bg = ctx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.08, 0, 0, r * 0.9);
      bg.addColorStop(0, '#c9adff');
      bg.addColorStop(0.45, '#7a48e8');
      bg.addColorStop(1, '#3d1f8a');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.66, r * 0.72 + flap * r * 0.03, 0, 0, TAU);
      ctx.fill();
      // eyes glow
      const hurt = e.flash > 0.3;
      for (const s of [-1, 1]) {
        ctx.fillStyle = hurt ? '#ffffff' : '#ffe066';
        if (hurt) {
          ctx.strokeStyle = '#ffe066';
          ctx.lineWidth = Math.max(1.6, r * 0.07);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(s * r * 0.4, -r * 0.3);
          ctx.lineTo(s * r * 0.16, -r * 0.12);
          ctx.lineTo(s * r * 0.4, r * 0.04);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.ellipse(s * r * 0.26, -r * 0.12, r * 0.15, r * 0.19, s * 0.3, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#3d1f8a';
          ctx.beginPath();
          ctx.arc(s * r * 0.26, -r * 0.1, r * 0.06, 0, TAU);
          ctx.fill();
        }
      }
      // fangs
      ctx.fillStyle = '#ffffff';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * r * 0.12, r * 0.2);
        ctx.lineTo(s * r * 0.26, r * 0.2);
        ctx.lineTo(s * r * 0.19, r * 0.4);
        ctx.closePath();
        ctx.fill();
      }
    }
    function drawGolem(r: number, e: Enemy) {
      // legs
      ctx.fillStyle = '#4d5870';
      roundRectPath(ctx, -r * 0.78, r * 0.42, r * 0.62, r * 0.46, r * 0.12);
      ctx.fill();
      roundRectPath(ctx, r * 0.16, r * 0.42, r * 0.62, r * 0.46, r * 0.12);
      ctx.fill();
      // arms
      ctx.fillStyle = '#7b889f';
      roundRectPath(ctx, -r * 1.22, -r * 0.42, r * 0.46, r * 0.9, r * 0.18);
      ctx.fill();
      roundRectPath(ctx, r * 0.76, -r * 0.42, r * 0.46, r * 0.9, r * 0.18);
      ctx.fill();
      // torso
      const grd = ctx.createLinearGradient(0, -r, 0, r * 0.7);
      grd.addColorStop(0, '#9aa7bd');
      grd.addColorStop(0.5, '#6b7891');
      grd.addColorStop(1, '#3e475c');
      ctx.fillStyle = grd;
      roundRectPath(ctx, -r * 0.92, -r * 0.55, r * 1.84, r * 1.15, r * 0.3);
      ctx.fill();
      // core glow
      const pulse = 0.75 + 0.25 * Math.sin(time * 4 + e.bob + (e.charged ? 6 : 0));
      const cg = ctx.createRadialGradient(0, r * 0.12, r * 0.02, 0, r * 0.12, r * 0.44);
      cg.addColorStop(0, e.charged ? `rgba(255,230,120,${pulse})` : `rgba(255,170,60,${0.85 * pulse})`);
      cg.addColorStop(1, 'rgba(255,140,20,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, r * 0.12, r * 0.44, 0, TAU);
      ctx.fill();
      ctx.fillStyle = e.charged ? '#ffe680' : '#ffb340';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.1);
      ctx.lineTo(r * 0.15, r * 0.12);
      ctx.lineTo(0, r * 0.36);
      ctx.lineTo(-r * 0.15, r * 0.12);
      ctx.closePath();
      ctx.fill();
      // head
      const hg = ctx.createLinearGradient(0, -r * 1.15, 0, -r * 0.35);
      hg.addColorStop(0, '#b9c4d6');
      hg.addColorStop(1, '#6b7891');
      ctx.fillStyle = hg;
      roundRectPath(ctx, -r * 0.52, -r * 1.12, r * 1.04, r * 0.72, r * 0.2);
      ctx.fill();
      // brow
      ctx.fillStyle = '#4a556b';
      roundRectPath(ctx, -r * 0.56, -r * 1.18, r * 1.12, r * 0.17, r * 0.08);
      ctx.fill();
      // eyes
      const hurt = e.flash > 0.3;
      ctx.fillStyle = hurt ? '#ffffff' : e.charged ? '#ffe680' : '#ffb340';
      for (const s of [-1, 1]) {
        roundRectPath(ctx, s * r * 0.3 - r * 0.18, -r * 0.84, r * 0.36, r * 0.14, r * 0.07);
        ctx.fill();
      }
      // crack highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = Math.max(1.2, r * 0.04);
      ctx.beginPath();
      ctx.moveTo(-r * 0.62, -r * 0.35);
      ctx.lineTo(-r * 0.22, -r * 0.15);
      ctx.lineTo(-r * 0.34, r * 0.12);
      ctx.stroke();
    }
    function drawEnemy(e: Enemy) {
      if (e.dying && e.dieT > 0.55) return;
      const r = e.r;
      const alpha = e.dying ? 1 - clamp(e.dieT / 0.55, 0, 1) : easeOutBack(clamp(e.spawnT, 0, 1));
      const sx = e.dying ? 0 : Math.sin(time * 34 + e.slot) * e.shake * r * 0.16;
      const sy = e.dying ? 0 : Math.cos(time * 29 + e.slot) * e.shake * r * 0.1;
      const bobY = Math.sin(time * 2.2 + e.bob) * r * 0.06;
      const scale = e.dying ? 0.9 + e.dieT * 0.35 : 0.7 + 0.3 * clamp(alpha, 0, 1.1);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(e.x + sx, e.y + bobY + sy);
      ctx.scale(scale, scale);
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1) * 0.35;
      ctx.fillStyle = '#05030a';
      ctx.beginPath();
      ctx.ellipse(0, r * 1.0 - bobY * 0.5, r * 0.85, r * 0.2, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      if (e.kind === 'slime') drawSlime(r, e);
      else if (e.kind === 'bat') drawBat(r, e);
      else drawGolem(r, e);
      if (e.flash > 0) {
        ctx.globalAlpha = clamp(alpha, 0, 1) * e.flash * 0.4;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.98, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
    function drawEnemyHud(e: Enemy) {
      if (e.dying && e.dieT > 0.25) return;
      const r = e.r;
      const nameF = clamp(r * 0.42, 9, 15);
      const barW = r * 2.5;
      const barH = clamp(r * 0.24, 6, 11);
      const alpha = e.dying ? 1 - clamp(e.dieT / 0.25, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      // name
      ctx.font = `700 ${nameF}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(e.name, e.x, e.y + r + nameF * 1.05, w * 0.28);
      // hp bar
      const bx = e.x - barW / 2;
      const by = e.y + r + nameF * 1.15 + 2;
      ctx.fillStyle = 'rgba(8,5,14,0.75)';
      roundRectPath(ctx, bx - 2, by - 2, barW + 4, barH + 4, barH / 2 + 1);
      ctx.fill();
      const ratio = clamp(e.hp / e.maxHp, 0, 1);
      if (ratio > 0) {
        const g = ctx.createLinearGradient(bx, 0, bx + barW, 0);
        g.addColorStop(0, e.flash > 0.2 ? '#ffffff' : '#ff5d73');
        g.addColorStop(1, e.flash > 0.2 ? '#ffe0e5' : '#ff9f0a');
        ctx.fillStyle = g;
        roundRectPath(ctx, bx, by, Math.max(barH, barW * ratio), barH, barH / 2);
        ctx.fill();
      }
      ctx.font = `800 ${Math.max(9, barH)}px ${FONT}`;
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(8,5,14,0.9)';
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      const hpTxt = `${e.hp}/${e.maxHp}`;
      ctx.strokeText(hpTxt, e.x, by + barH / 2 + 0.5, barW);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(hpTxt, e.x, by + barH / 2 + 0.5, barW);
      // intent pill
      const step = e.cycle[e.step % e.cycle.length];
      const ph = clamp(r * 0.52, 16, 26);
      const pillY = e.y - r - ph * 0.75 - 2;
      let ic = '#ff6b5e';
      let label = '';
      if (step === 'A') {
        ic = e.charged ? '#ffd23f' : '#ff6b5e';
        label = `${Math.round(e.atk * (e.charged ? 1.6 : 1))}`;
      } else if (step === 'D') {
        ic = '#6fc3ff';
        label = `${e.def}`;
      } else {
        ic = '#ffd23f';
        label = 'Charge';
      }
      const fPill = clamp(r * 0.38, 10, 14);
      ctx.font = `800 ${fPill}px ${FONT}`;
      const textW = ctx.measureText(label).width;
      const pillW = Math.max(ph * 1.5, ph * 0.86 + textW + ph * 0.5);
      ctx.save();
      ctx.translate(e.x, pillY);
      const pulse = 1 + 0.05 * Math.sin(time * 4 + e.slot);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(10,7,18,0.84)';
      roundRectPath(ctx, -pillW / 2, -ph / 2, pillW, ph, ph / 2);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(ic, 0.9);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = ic;
      ctx.save();
      ctx.translate(-pillW / 2 + ph * 0.5, 0);
      const isz = ph * 0.3;
      if (step === 'A') pathSword(ctx, isz);
      else if (step === 'D') pathShield(ctx, isz);
      else pathBolt(ctx, isz);
      ctx.restore();
      ctx.fillStyle = ic;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${fPill}px ${FONT}`;
      ctx.fillText(label, -pillW / 2 + ph * 0.86, 0.5);
      ctx.restore();
      // block badge
      if (e.block > 0) {
        const bxs = e.x + barW / 2 + barH * 1.35;
        const bys = by + barH / 2;
        ctx.fillStyle = '#0d1b33';
        ctx.beginPath();
        ctx.arc(bxs, bys, barH * 1.08, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#6fc3ff';
        ctx.save();
        ctx.translate(bxs, bys);
        pathShield(ctx, barH * 0.64);
        ctx.restore();
        const bf = Math.max(9, barH * 0.95);
        ctx.font = `800 ${bf}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeStyle = 'rgba(8,5,14,0.9)';
        ctx.lineWidth = 2.5;
        ctx.strokeText(`${e.block}`, bxs, bys + 0.5);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`${e.block}`, bxs, bys + 0.5);
      }
      ctx.restore();
    }

    function cardLines(id: CardId): string[] {
      switch (id) {
        case 'strike':
          return [`${6 + whet} damage`];
        case 'heavy':
          return [`${12 + whet} damage`];
        case 'guard':
          return ['Gain 5 Block'];
        case 'charge':
          return ['+2 Energy', 'next turn'];
        default:
          return [`${4 + whet} dmg ×2`, 'if Strike played'];
      }
    }
    function drawCardFace(id: CardId, cw: number, ch: number, opts: { glow?: number; dim?: boolean; alpha?: number } = {}) {
      const def = CARDS[id];
      const rad = Math.min(cw, ch) * 0.12;
      const x = -cw / 2;
      const y = -ch / 2;
      ctx.save();
      if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
      if (opts.dim) ctx.globalAlpha *= 0.58;
      if (opts.glow && opts.glow > 0) {
        ctx.save();
        ctx.shadowColor = hexToRgba(def.c1, 0.9 * clamp(opts.glow, 0, 1));
        ctx.shadowBlur = cw * 0.38 * opts.glow;
        ctx.fillStyle = def.c2;
        roundRectPath(ctx, x, y, cw, ch, rad);
        ctx.fill();
        ctx.restore();
      }
      const g = ctx.createLinearGradient(0, y, 0, y + ch);
      g.addColorStop(0, def.c1);
      g.addColorStop(1, def.c2);
      ctx.fillStyle = g;
      roundRectPath(ctx, x, y, cw, ch, rad);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = Math.max(1.4, cw * 0.025);
      roundRectPath(ctx, x + cw * 0.045, y + cw * 0.045, cw - cw * 0.09, ch - cw * 0.09, rad * 0.8);
      ctx.stroke();
      const gg = ctx.createLinearGradient(0, y, 0, y + ch * 0.45);
      gg.addColorStop(0, 'rgba(255,255,255,0.26)');
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gg;
      roundRectPath(ctx, x + cw * 0.07, y + cw * 0.07, cw - cw * 0.14, ch * 0.4, rad * 0.8);
      ctx.fill();
      // art disc
      const artY = -ch * 0.08;
      const ar = cw * 0.3;
      const ag = ctx.createRadialGradient(0, artY, ar * 0.1, 0, artY, ar);
      ag.addColorStop(0, 'rgba(0,0,0,0.34)');
      ag.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, artY, ar, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.38)';
      ctx.lineWidth = Math.max(1, cw * 0.022);
      ctx.stroke();
      // icon
      ctx.fillStyle = '#ffffff';
      ctx.save();
      ctx.translate(0, artY);
      const isz = ar * 0.62;
      if (id === 'strike') pathSword(ctx, isz);
      else if (id === 'guard') pathShield(ctx, isz);
      else if (id === 'charge') pathBolt(ctx, isz);
      else if (id === 'combo') {
        ctx.save();
        ctx.rotate(-0.5);
        pathSword(ctx, isz * 0.82);
        ctx.restore();
        ctx.save();
        ctx.rotate(0.5);
        ctx.scale(-1, 1);
        pathSword(ctx, isz * 0.82);
        ctx.restore();
      } else pathHammer(ctx, isz);
      ctx.restore();
      // cost gem
      const cr = cw * 0.17;
      const gx = x + cr * 1.0;
      const gy = y + cr * 1.0;
      const cg = ctx.createRadialGradient(gx - cr * 0.3, gy - cr * 0.35, cr * 0.1, gx, gy, cr);
      cg.addColorStop(0, '#fff6c9');
      cg.addColorStop(0.55, '#ffd23f');
      cg.addColorStop(1, '#d98a00');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(gx, gy, cr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,30,0,0.55)';
      ctx.lineWidth = Math.max(1, cw * 0.02);
      ctx.stroke();
      ctx.fillStyle = '#3a2000';
      ctx.font = `800 ${Math.max(9, cr * 1.15)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${def.cost}`, gx, gy + cr * 0.06);
      // name
      const nameF = Math.max(8, cw * 0.19);
      ctx.font = `800 ${nameF}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(0,0,0,0.42)';
      ctx.lineWidth = Math.max(1.5, nameF * 0.2);
      ctx.strokeText(def.name, 0, ch * 0.21, cw * 0.9);
      ctx.fillText(def.name, 0, ch * 0.21, cw * 0.9);
      // effect lines
      const lines = cardLines(id);
      const lf = Math.max(7, cw * 0.135);
      ctx.font = `600 ${lf}px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.strokeStyle = 'rgba(0,0,0,0.32)';
      ctx.lineWidth = Math.max(1.5, lf * 0.2);
      const ly0 = ch * (lines.length > 1 ? 0.33 : 0.345);
      lines.forEach((ln, i) => {
        const yy = ly0 + i * lf * 1.18;
        ctx.strokeText(ln, 0, yy, cw * 0.88);
        ctx.fillText(ln, 0, yy, cw * 0.88);
      });
      ctx.restore();
    }
    function drawHand(dt: number) {
      const L = handLayout();
      for (let i = 0; i < hand.length; i++) {
        const c = hand[i];
        const t = cardTarget(i, L);
        const k = 1 - Math.exp(-dt * 16);
        c.x += (t.x - c.x) * k;
        c.y += (t.y - c.y) * k;
        c.anim += dt;
      }
      hoverUid = -1;
      if (state === 'player') {
        const hx = pointer.hoverX;
        const hy = pointer.hoverY;
        for (let i = hand.length - 1; i >= 0; i--) {
          const c = hand[i];
          if (Math.abs(hx - c.x) <= L.cw * 0.5 && Math.abs(hy - c.y) <= L.ch * 0.5) {
            hoverUid = c.uid;
            break;
          }
        }
      }
      const order: number[] = [];
      for (let i = 0; i < hand.length; i++) if (hand[i].uid !== selected) order.push(i);
      for (let i = 0; i < hand.length; i++) if (hand[i].uid === selected) order.push(i);
      for (const i of order) {
        const c = hand[i];
        const affordable = CARDS[c.id].cost <= energy;
        const isSel = selected === c.uid;
        const isHover = hoverUid === c.uid;
        const sc = isSel ? 1.08 : isHover ? 1.04 : 1;
        const pop = 0.82 + 0.18 * easeOutBack(clamp(c.anim / 0.22, 0, 1));
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(sc * pop, sc * pop);
        ctx.save();
        ctx.shadowColor = isSel ? 'rgba(255,210,63,0.65)' : 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = L.cw * (isSel ? 0.42 : 0.2);
        ctx.shadowOffsetY = L.cw * 0.06;
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        roundRectPath(ctx, -L.cw / 2, -L.ch / 2, L.cw, L.ch, Math.min(L.cw, L.ch) * 0.12);
        ctx.fill();
        ctx.restore();
        drawCardFace(c.id, L.cw, L.ch, { glow: isSel ? 1 : isHover ? 0.5 : 0, dim: !affordable });
        if (isSel) {
          ctx.fillStyle = '#ffd23f';
          ctx.beginPath();
          const ay = -L.ch / 2 - L.ch * 0.06;
          ctx.moveTo(0, ay + L.ch * 0.1);
          ctx.lineTo(-L.cw * 0.15, ay);
          ctx.lineTo(L.cw * 0.15, ay);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      return L;
    }
    function drawEnergy(L: ReturnType<typeof handLayout>) {
      const cx = (L.handL + L.handR) / 2;
      const cy = L.baseY - L.ch / 2 - clamp(h * 0.032, 11, 19);
      const fs = clamp(Math.min(w, h) * 0.036, 11, 17);
      const bw = fs * 6.4;
      const bh = fs * 1.75;
      const pop = 1 + energyFlash * 0.1;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pop, pop);
      ctx.fillStyle = 'rgba(10,7,18,0.84)';
      roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, bh / 2);
      ctx.fill();
      ctx.strokeStyle = energy > 0 ? 'rgba(255,210,63,0.85)' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = energy > 0 ? '#ffd23f' : 'rgba(255,255,255,0.3)';
      ctx.save();
      ctx.translate(-bw / 2 + bh * 0.62, 0);
      pathBolt(ctx, bh * 0.3);
      ctx.restore();
      ctx.font = `800 ${fs * 0.9}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pendingEnergy > 0 ? '#ffe9a8' : energy > 0 ? '#ffffff' : 'rgba(255,255,255,0.45)';
      const txt = pendingEnergy > 0 ? `${energy}/${energyPerTurn}  +${pendingEnergy} next` : `${energy}/${energyPerTurn} energy`;
      ctx.fillText(txt, bh * 0.32, 0.5, bw - bh * 1.15);
      ctx.restore();
    }
    function drawHero() {
      const hp2 = heroPos();
      const r = clamp(er * 0.62, 16, 32);
      const sh = heroShake > 0 ? Math.sin(time * 46) * heroShake * r * 0.16 : 0;
      ctx.save();
      ctx.translate(hp2.x + sh, hp2.y);
      ctx.fillStyle = 'rgba(8,5,14,0.4)';
      ctx.beginPath();
      ctx.ellipse(0, r * 1.02, r * 1.05, r * 0.28, 0, 0, TAU);
      ctx.fill();
      // body
      const bg = ctx.createLinearGradient(0, -r, 0, r);
      bg.addColorStop(0, '#5a8bff');
      bg.addColorStop(1, '#2438a8');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(-r * 0.78, r * 0.86);
      ctx.quadraticCurveTo(-r * 0.92, -r * 0.1, -r * 0.5, -r * 0.28);
      ctx.lineTo(r * 0.5, -r * 0.28);
      ctx.quadraticCurveTo(r * 0.92, -r * 0.1, r * 0.78, r * 0.86);
      ctx.quadraticCurveTo(0, r * 1.05, -r * 0.78, r * 0.86);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd23f';
      roundRectPath(ctx, -r * 0.55, r * 0.28, r * 1.1, r * 0.16, r * 0.06);
      ctx.fill();
      // sword raised
      ctx.save();
      ctx.translate(r * 0.88, r * 0.08);
      ctx.rotate(0.35);
      ctx.fillStyle = '#cfd8ee';
      roundRectPath(ctx, -r * 0.09, -r * 1.15, r * 0.18, r * 1.15, r * 0.06);
      ctx.fill();
      ctx.fillStyle = '#ffd23f';
      roundRectPath(ctx, -r * 0.24, -r * 0.06, r * 0.48, r * 0.12, r * 0.05);
      ctx.fill();
      ctx.fillStyle = '#7a4a1f';
      roundRectPath(ctx, -r * 0.07, r * 0.04, r * 0.14, r * 0.4, r * 0.05);
      ctx.fill();
      ctx.restore();
      // plume
      ctx.fillStyle = '#ff5d73';
      ctx.beginPath();
      ctx.moveTo(-r * 0.08, -r * 1.16);
      ctx.quadraticCurveTo(r * 0.15, -r * 1.62, r * 0.52, -r * 1.38);
      ctx.quadraticCurveTo(r * 0.2, -r * 1.28, r * 0.12, -r * 1.08);
      ctx.closePath();
      ctx.fill();
      // head
      const hg = ctx.createLinearGradient(0, -r * 1.25, 0, -r * 0.2);
      hg.addColorStop(0, '#e8eefc');
      hg.addColorStop(1, '#8f9fc4');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, -r * 0.62, r * 0.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#1b2340';
      roundRectPath(ctx, -r * 0.44, -r * 0.74, r * 0.88, r * 0.3, r * 0.12);
      ctx.fill();
      ctx.fillStyle = heroFlash > 0.4 ? '#ff7a8a' : '#8fd3ff';
      ctx.beginPath();
      ctx.arc(-r * 0.17, -r * 0.59, r * 0.075, 0, TAU);
      ctx.arc(r * 0.17, -r * 0.59, r * 0.075, 0, TAU);
      ctx.fill();
      // block shield badge
      if (block > 0) {
        ctx.save();
        ctx.translate(-r * 1.02, r * 0.26);
        ctx.fillStyle = 'rgba(10,25,50,0.92)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.55, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#6fc3ff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#6fc3ff';
        pathShield(ctx, r * 0.36);
        ctx.restore();
        const bf = Math.max(10, r * 0.52);
        ctx.font = `800 ${bf}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(0,0,0,0.8)';
        ctx.lineWidth = 3;
        ctx.strokeText(`${block}`, -r * 1.02, r * 0.28);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`${block}`, -r * 1.02, r * 0.28);
      }
      ctx.restore();
      // hp bar
      const bw = heroW - 6;
      const bh = clamp(h * 0.028, 10, 16);
      const bx = pad + 3;
      const by = h - pad - bh;
      ctx.fillStyle = 'rgba(8,5,14,0.8)';
      roundRectPath(ctx, bx - 2, by - 2, bw + 4, bh + 4, bh / 2 + 1.5);
      ctx.fill();
      const ratio = clamp(hp / maxHp, 0, 1);
      if (ratio > 0) {
        const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        g.addColorStop(0, heroFlash > 0.3 ? '#ffffff' : '#ff3b5c');
        g.addColorStop(1, heroFlash > 0.3 ? '#ffd0d6' : '#ff8a5c');
        ctx.fillStyle = g;
        roundRectPath(ctx, bx, by, Math.max(bh, bw * ratio), bh, bh / 2);
        ctx.fill();
      }
      ctx.font = `800 ${Math.max(9, bh * 0.8)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(8,5,14,0.92)';
      ctx.lineWidth = 2.5;
      const t = `HP ${hp}/${maxHp}`;
      ctx.strokeText(t, bx + bw / 2, by + bh / 2 + 0.5, bw);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(t, bx + bw / 2, by + bh / 2 + 0.5, bw);
    }
    function drawRelics() {
      const ids = RELIC_IDS.filter((r) => (relicCounts[r] ?? 0) > 0);
      if (!ids.length) return;
      const hp2 = heroPos();
      const r = clamp(Math.min(w, h) * 0.027, 8, 13);
      const y = hp2.y - er * 1.3 - r;
      let x = pad + r + 2;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      for (const id of ids.slice(0, 5)) {
        const def = RELICS[id];
        const cnt = relicCounts[id] ?? 0;
        ctx.fillStyle = 'rgba(10,7,18,0.82)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = def.color;
        ctx.save();
        ctx.translate(x, y);
        const s = r * 0.56;
        if (id === 'heart') pathHeart(ctx, s);
        else if (id === 'whetstone') pathSword(ctx, s);
        else if (id === 'core') pathBolt(ctx, s);
        else if (id === 'sigil') pathDrop(ctx, s);
        else pathShield(ctx, s);
        ctx.restore();
        if (cnt > 1) {
          const cf = Math.max(8, r * 0.85);
          ctx.font = `800 ${cf}px ${FONT}`;
          ctx.strokeStyle = 'rgba(0,0,0,0.85)';
          ctx.lineWidth = 2.5;
          ctx.strokeText(`${cnt}`, x + r * 0.78, y - r * 0.72);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(`${cnt}`, x + r * 0.78, y - r * 0.72);
        }
        x += r * 2.25;
      }
      ctx.restore();
    }
    function drawPlayRegion() {
      const L = handLayout();
      const pTop = playTop;
      const pBot = L.baseY - L.ch / 2 - 6;
      const cy = (pTop + pBot) / 2;
      const cx = w / 2;
      const active = state === 'player';
      const selIdx = selected !== null ? handIdx(selected) : -1;
      const hovering = active && pointer.hoverY >= pTop && pointer.hoverY <= pBot && pointer.hoverX > pad + heroW * 0.5 && pointer.hoverX < btn.x;
      const playable = hand.some((c) => CARDS[c.id].cost <= energy);
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
      const rmax = Math.min(w * 0.18, (pBot - pTop) * 0.42);
      ctx.save();
      const ga = active ? 0.1 + (selIdx >= 0 ? 0.1 : 0) + (hovering && selIdx >= 0 ? 0.12 : 0) + pulse * 0.03 : 0.04;
      const g = ctx.createRadialGradient(cx, cy, rmax * 0.1, cx, cy, rmax * 1.6);
      g.addColorStop(0, `rgba(255,180,70,${ga + 0.06})`);
      g.addColorStop(1, 'rgba(255,160,40,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, pTop - 4, w, pBot - pTop + 8);
      ctx.strokeStyle = `rgba(255,200,120,${active ? 0.16 + 0.08 * pulse : 0.06})`;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rmax * (0.85 + i * 0.3) + pulse * 2, rmax * (0.34 + i * 0.12) + pulse, 0, 0, TAU);
        ctx.stroke();
      }
      if (active && selIdx >= 0) {
        ctx.save();
        ctx.strokeStyle = `rgba(255,210,63,${0.55 + 0.35 * pulse})`;
        ctx.lineWidth = Math.max(2, rmax * 0.05);
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = -time * 30;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rmax * 0.95, rmax * 0.38, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
        // upward arrow hint
        ctx.fillStyle = `rgba(255,214,90,${0.55 + 0.35 * pulse})`;
        const ay = cy - rmax * 0.38 - 8 - pulse * 3;
        ctx.beginPath();
        ctx.moveTo(cx, ay - 9);
        ctx.lineTo(cx - 9, ay + 4);
        ctx.lineTo(cx + 9, ay + 4);
        ctx.closePath();
        ctx.fill();
      }
      let txt = '';
      let col = 'rgba(255,236,200,0.55)';
      if (active) {
        if (selIdx >= 0) {
          txt = `Tap here to play ${CARDS[hand[selIdx].id].name}`;
          col = `rgba(255,214,90,${0.75 + 0.25 * pulse})`;
        } else if (energy > 0 && playable) {
          txt = 'Tap a card — or tap here to auto-play';
          col = 'rgba(255,236,200,0.52)';
        } else {
          txt = 'No energy — End Turn';
          col = 'rgba(255,170,180,0.72)';
        }
      } else if (state === 'winning') {
        txt = 'Foes defeated!';
        col = 'rgba(255,230,150,0.85)';
      }
      if (txt) {
        const f = clamp(Math.min(w, h) * 0.038, 11, 18);
        ctx.font = `700 ${f}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = col;
        ctx.fillText(txt, cx, cy + rmax * 0.58, w * 0.8);
      }
      ctx.restore();
    }
    function drawFloats() {
      for (const f of floats) {
        const k = clamp(f.t / f.life, 0, 1);
        const pop = easeOutBack(clamp(f.t / 0.18, 0, 1));
        const rise = easeOutCubic(k) * f.size * 1.6;
        ctx.save();
        ctx.globalAlpha = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1;
        ctx.translate(f.x, f.y - rise);
        ctx.scale(pop, pop);
        ctx.font = `900 ${f.size}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(3, f.size * 0.24);
        ctx.strokeStyle = 'rgba(12,8,20,0.88)';
        ctx.strokeText(f.text, 0, 0);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, 0, 0);
        ctx.restore();
      }
    }
    function drawSlashes() {
      for (const s of slashes) {
        const k = clamp(s.t / 0.26, 0, 1);
        const e = easeOutCubic(k);
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(-0.6 + s.flip);
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = Math.max(2, s.r * 0.16 * (1 - k * 0.6));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, s.r * (0.75 + e * 0.35), -1.15 + e * 0.7, 1.15);
        ctx.stroke();
        ctx.globalAlpha = (1 - k) * 0.6;
        ctx.lineWidth = Math.max(1, s.r * 0.06);
        ctx.beginPath();
        ctx.arc(0, 0, s.r * (0.45 + e * 0.4), -0.9 + e * 0.6, 0.9);
        ctx.stroke();
        ctx.restore();
      }
    }
    function drawRings() {
      for (const r of rings) {
        const k = clamp(r.t / r.max, 0, 1);
        ctx.save();
        ctx.globalAlpha = (1 - k) * 0.8;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(1.5, r.r * 0.09 * (1 - k * 0.5));
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r * (0.6 + easeOutCubic(k) * 0.9), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }
    function drawGhosts() {
      for (const g of ghosts) {
        const k = clamp(g.t / 0.24, 0, 1);
        const e = easeOutCubic(k);
        const x = lerp(g.x0, g.x1, e);
        const y = lerp(g.y0, g.y1, e) - Math.sin(k * Math.PI) * g.h * 0.25;
        const sc = lerp(1, 0.55, e);
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(sc, sc);
        ctx.rotate(lerp(0, 0.35, e) * (g.x1 > g.x0 ? 1 : -1));
        ctx.globalAlpha = 1 - e * e;
        drawCardFace(g.id, g.w, g.h, { glow: 0.8 });
        ctx.restore();
      }
    }
    function drawTopBar() {
      const cy = topBarH * 0.5;
      const pr = clamp(Math.min(w, h) * 0.026, 8, 14);
      const g = ctx.createLinearGradient(0, 0, 0, topBarH);
      g.addColorStop(0, 'rgba(8,5,16,0.75)');
      g.addColorStop(1, 'rgba(8,5,16,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, topBarH);
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const pileIcon = (ix: number, iy: number, col: string, tilted: boolean) => {
        ctx.save();
        ctx.translate(ix, iy);
        if (tilted) ctx.rotate(-0.12);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        roundRectPath(ctx, -pr * 0.6 + 2.5, -pr * 0.8 - 2.5, pr * 1.2, pr * 1.6, pr * 0.25);
        ctx.fill();
        ctx.fillStyle = col;
        roundRectPath(ctx, -pr * 0.6, -pr * 0.8, pr * 1.2, pr * 1.6, pr * 0.25);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      };
      const f = clamp(pr * 1.12, 10, 15);
      pileIcon(pad + pr * 0.9, cy, '#7f6cf0', false);
      ctx.font = `800 ${f}px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(`${drawPile.length}`, pad + pr * 2.1, cy + 0.5);
      const drx = w - pad - pr * 0.9;
      pileIcon(drx, cy, '#6f6889', true);
      ctx.textAlign = 'right';
      ctx.fillText(`${discardPile.length}`, drx - pr * 1.3, cy + 0.5);
      const ff = clamp(Math.min(w, h) * 0.042, 12, 20);
      ctx.font = `800 ${ff}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(8,5,16,0.85)';
      ctx.lineWidth = Math.max(2.5, ff * 0.22);
      const label = `Floor ${Math.min(floor, MAX_FLOOR)} / ${MAX_FLOOR}`;
      ctx.strokeText(label, w / 2, cy + 0.5);
      ctx.fillStyle = '#ffe2a8';
      ctx.fillText(label, w / 2, cy + 0.5);
      ctx.restore();
    }
    function drawEndTurn() {
      const active = state === 'player';
      const noPlays = active && !hand.some((c) => CARDS[c.id].cost <= energy);
      const pulse = 0.5 + 0.5 * Math.sin(time * 5);
      const bw = btn.w;
      const bh = btn.h;
      ctx.save();
      ctx.translate(btn.x + bw / 2, btn.y + bh / 2);
      const sc = 1 + (active && (noPlays || hoverBtn) ? 0.04 * pulse : 0);
      ctx.scale(sc, sc);
      if (active) {
        ctx.save();
        ctx.shadowColor = hexToRgba('#ff9f0a', 0.45 + 0.35 * pulse * (noPlays ? 1 : 0.35));
        ctx.shadowBlur = bw * 0.3;
        ctx.fillStyle = '#ff9f0a';
        roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, bh * 0.32);
        ctx.fill();
        ctx.restore();
      }
      const g = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
      if (active) {
        g.addColorStop(0, '#ffc24d');
        g.addColorStop(1, '#ff8a00');
      } else {
        g.addColorStop(0, '#4a4358');
        g.addColorStop(1, '#2e2938');
      }
      ctx.fillStyle = g;
      roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, bh * 0.32);
      ctx.fill();
      ctx.strokeStyle = active ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.15)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      roundRectPath(ctx, -bw / 2 + bw * 0.07, -bh / 2 + bh * 0.1, bw * 0.86, bh * 0.32, bh * 0.18);
      ctx.fill();
      const f = clamp(bw * 0.155, 9, 17);
      ctx.font = `800 ${f}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = active ? '#3a1d00' : 'rgba(255,255,255,0.5)';
      if (bw < 96) {
        ctx.fillText('END', 0, -f * 0.58);
        ctx.fillText('TURN', 0, f * 0.62);
      } else {
        ctx.fillText('END TURN', 0, 1, bw * 0.86);
      }
      ctx.restore();
    }
    function wrapLines(text: string, maxW: number, maxLines: number): string[] {
      const words = text.split(' ');
      const out: string[] = [];
      let cur = '';
      for (const wd of words) {
        const tc = cur ? cur + ' ' + wd : wd;
        if (ctx.measureText(tc).width > maxW && cur) {
          out.push(cur);
          cur = wd;
          if (out.length === maxLines) return out;
        } else cur = tc;
      }
      if (out.length < maxLines && cur) out.push(cur);
      return out;
    }
    function drawRelicCard(id: RelicId, cx: number, cy: number, rw: number, rh: number, hovered: boolean, alpha: number) {
      const def = RELICS[id];
      const rad = rw * 0.12;
      ctx.save();
      ctx.globalAlpha *= clamp(alpha, 0, 1);
      ctx.translate(cx, cy);
      const sc = hovered ? 1.06 : 1;
      ctx.scale(sc, sc);
      ctx.save();
      ctx.shadowColor = hovered ? hexToRgba(def.color, 0.85) : 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = rw * (hovered ? 0.42 : 0.22);
      ctx.shadowOffsetY = rw * 0.06;
      ctx.fillStyle = def.color;
      roundRectPath(ctx, -rw / 2, -rh / 2, rw, rh, rad);
      ctx.fill();
      ctx.restore();
      const g = ctx.createLinearGradient(0, -rh / 2, 0, rh / 2);
      g.addColorStop(0, '#2a2140');
      g.addColorStop(0.45, '#1c1630');
      g.addColorStop(1, '#120d20');
      ctx.fillStyle = g;
      roundRectPath(ctx, -rw / 2, -rh / 2, rw, rh, rad);
      ctx.fill();
      ctx.strokeStyle = def.color;
      ctx.lineWidth = Math.max(2, rw * 0.03);
      roundRectPath(ctx, -rw / 2 + 1, -rh / 2 + 1, rw - 2, rh - 2, rad);
      ctx.stroke();
      const bg = ctx.createLinearGradient(0, -rh / 2, 0, -rh / 2 + rh * 0.36);
      bg.addColorStop(0, hexToRgba(def.color, 0.85));
      bg.addColorStop(1, hexToRgba(def.color, 0.12));
      ctx.fillStyle = bg;
      roundRectPath(ctx, -rw / 2 + 2, -rh / 2 + 2, rw - 4, rh * 0.4, rad);
      ctx.fill();
      const ar = rw * 0.24;
      const ay = -rh * 0.16;
      ctx.fillStyle = 'rgba(10,7,18,0.8)';
      ctx.beginPath();
      ctx.arc(0, ay, ar, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = def.color;
      ctx.lineWidth = Math.max(1.5, rw * 0.022);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.save();
      ctx.translate(0, ay);
      const isz = ar * 0.62;
      if (id === 'heart') pathHeart(ctx, isz);
      else if (id === 'whetstone') pathSword(ctx, isz);
      else if (id === 'core') pathBolt(ctx, isz);
      else if (id === 'sigil') pathDrop(ctx, isz);
      else pathShield(ctx, isz);
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const nf = Math.max(9, rw * 0.15);
      ctx.font = `800 ${nf}px ${FONT}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(def.name, 0, rh * 0.1, rw * 0.9);
      const df = Math.max(8, rw * 0.115);
      ctx.font = `600 ${df}px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.84)';
      const lines = wrapLines(def.desc, rw * 0.86, 2);
      lines.forEach((ln, i) => ctx.fillText(ln, 0, rh * 0.25 + i * df * 1.28, rw * 0.9));
      ctx.restore();
    }
    function drawRewardOverlay() {
      ctx.save();
      ctx.fillStyle = 'rgba(8,5,16,0.74)';
      ctx.fillRect(0, 0, w, h);
      const m = Math.min(w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const tf = clamp(m * 0.07, 20, 38);
      ctx.font = `900 ${tf}px ${FONT}`;
      const ty = h * 0.14;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = tf * 0.14;
      ctx.strokeText('Floor cleared!', w / 2, ty);
      ctx.fillStyle = '#ffd23f';
      ctx.fillText('Floor cleared!', w / 2, ty);
      ctx.font = `700 ${clamp(m * 0.04, 12, 20)}px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText('Choose a relic', w / 2, ty + tf * 0.95);
      const R = rewardLayout();
      for (let i = 0; i < rewardCards.length; i++) {
        const id = rewardCards[i];
        const cx = R.x0 + i * R.step;
        const hovered = pointer.hoverX >= cx - R.rw / 2 && pointer.hoverX <= cx + R.rw / 2 && pointer.hoverY >= R.cy - R.rh / 2 && pointer.hoverY <= R.cy + R.rh / 2;
        const t = clamp((stateT - i * 0.07) / 0.26, 0, 1);
        if (t <= 0) continue;
        const enter = easeOutBack(t);
        const cy = R.cy + (hovered ? -R.rh * 0.05 : 0) + (1 - enter) * R.rh * 0.3;
        drawRelicCard(id, cx, cy, R.rw, R.rh, hovered, t);
      }
      ctx.restore();
    }
    function drawEndOverlay() {
      const win = state === 'victory';
      const m = Math.min(w, h);
      ctx.save();
      ctx.fillStyle = win ? 'rgba(20,12,40,0.8)' : 'rgba(12,4,10,0.84)';
      ctx.fillRect(0, 0, w, h);
      const pw = Math.min(w * 0.84, 540);
      const ph = Math.min(h * 0.74, 380);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2;
      const appear = clamp(stateT / 0.35, 0, 1);
      const sc = 0.8 + 0.2 * easeOutBack(appear);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(sc, sc);
      ctx.translate(-w / 2, -h / 2);
      ctx.globalAlpha = appear;
      const rad = Math.min(pw, ph) * 0.09;
      ctx.save();
      ctx.shadowColor = win ? 'rgba(255,210,63,0.5)' : 'rgba(255,80,80,0.35)';
      ctx.shadowBlur = 34;
      const grd = ctx.createLinearGradient(0, py, 0, py + ph);
      grd.addColorStop(0, win ? '#3a2466' : '#33202a');
      grd.addColorStop(1, win ? '#1b1132' : '#170f16');
      ctx.fillStyle = grd;
      roundRectPath(ctx, px, py, pw, ph, rad);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = win ? 'rgba(255,210,63,0.78)' : 'rgba(255,110,110,0.58)';
      ctx.lineWidth = 2;
      roundRectPath(ctx, px, py, pw, ph, rad);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const tf = clamp(m * 0.095, 24, 52);
      ctx.font = `900 ${tf}px ${FONT}`;
      const tg = ctx.createLinearGradient(0, py + ph * 0.18 - tf / 2, 0, py + ph * 0.18 + tf / 2);
      if (win) {
        tg.addColorStop(0, '#fff3b0');
        tg.addColorStop(1, '#ff9f0a');
      } else {
        tg.addColorStop(0, '#ffb3bd');
        tg.addColorStop(1, '#ff3b5c');
      }
      ctx.fillStyle = tg;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = tf * 0.12;
      const title = win ? 'VICTORY!' : 'DEFEATED';
      ctx.strokeText(title, w / 2, py + ph * 0.2);
      ctx.fillText(title, w / 2, py + ph * 0.2);
      const bf = clamp(m * 0.045, 13, 22);
      ctx.font = `800 ${bf}px ${FONT}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(win ? 'All 5 floors cleared!' : `Floors cleared: ${cleared} / ${MAX_FLOOR}`, w / 2, py + ph * 0.42, pw * 0.86);
      ctx.font = `600 ${bf * 0.86}px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillText(best > 0 ? `Best run: ${best} / ${MAX_FLOOR} floors` : 'No floors cleared yet', w / 2, py + ph * 0.54, pw * 0.86);
      const rc = RELIC_IDS.reduce((s, r) => s + (relicCounts[r] ?? 0), 0);
      ctx.fillText(`${rc} relic${rc === 1 ? '' : 's'} collected`, w / 2, py + ph * 0.63, pw * 0.86);
      const pulse = 0.6 + 0.4 * Math.sin(time * 5);
      ctx.font = `800 ${clamp(m * 0.046, 13, 22)}px ${FONT}`;
      ctx.fillStyle = `rgba(255,236,160,${pulse})`;
      ctx.fillText('Tap to restart', w / 2, py + ph * 0.82, pw * 0.86);
      ctx.restore();
      ctx.restore();
    }

    /* -------------------------------- frame -------------------------------- */
    let lastConfetti = -1;
    api.onFrame((dt, t) => {
      time = t;
      const nw = api.stage.width;
      const nh = api.stage.height;
      if (nw !== w || nh !== h) applyLayout(nw, nh);
      for (let i = timers.length - 1; i >= 0; i--) {
        const tm = timers[i];
        tm.t -= dt;
        if (tm.t <= 0) {
          timers.splice(i, 1);
          tm.fn();
        }
      }
      stateT += dt;
      shake = Math.max(0, shake - dt * 2.6);
      heroFlash = Math.max(0, heroFlash - dt * 3.2);
      heroShake = Math.max(0, heroShake - dt * 4);
      energyFlash = Math.max(0, energyFlash - dt * 3);
      for (const e of enemies) {
        e.flash = Math.max(0, e.flash - dt * 4.5);
        e.shake = Math.max(0, e.shake - dt * 5);
        e.spawnT = Math.min(1, e.spawnT + dt * 4);
        if (e.dying) e.dieT += dt;
      }
      enemies = enemies.filter((e) => !(e.dying && e.dieT > 0.56));
      for (let i = floats.length - 1; i >= 0; i--) {
        floats[i].t += dt;
        if (floats[i].t >= floats[i].life) floats.splice(i, 1);
      }
      for (let i = slashes.length - 1; i >= 0; i--) {
        slashes[i].t += dt;
        if (slashes[i].t >= 0.28) slashes.splice(i, 1);
      }
      for (let i = ghosts.length - 1; i >= 0; i--) {
        ghosts[i].t += dt;
        if (ghosts[i].t >= 0.26) ghosts.splice(i, 1);
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        rings[i].t += dt;
        if (rings[i].t >= rings[i].max) rings.splice(i, 1);
      }
      parts.update(dt);
      if (state === 'victory' && t - lastConfetti > 0.08) {
        lastConfetti = t;
        parts.burst(rand(0, w), rand(-12, h * 0.25), {
          count: 7, colors: ['#ffd23f', '#ff5d73', '#4aa8ff', '#c77dff', '#5ee08a', '#ffffff'],
          speed: 170, angle: Math.PI / 2, spread: 1.2, gravity: 150, life: 1.8, size: 4.5, shape: 'square',
        });
      }
      // keyboard shortcuts
      if (keys.consume('Space', 'Enter')) {
        if (state === 'player') endTurn();
        else if ((state === 'victory' || state === 'defeat') && stateT > 0.45) startRun();
        else if (state === 'reward' && stateT > 0.25 && rewardCards.length) applyRelic(rewardCards[0]);
      }
      if (state === 'player') {
        const digits = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];
        for (let k = 0; k < digits.length && k < hand.length; k++) {
          if (keys.consume(digits[k])) {
            const tg = firstAlive();
            if (tg && CARDS[hand[k].id].cost <= energy) playCard(k, tg);
            else audio.play('error', { pitch: 0.9, gain: 0.12 });
            break;
          }
        }
      }
      hoverBtn = pointer.hoverX >= btn.x && pointer.hoverX <= btn.x + btn.w && pointer.hoverY >= btn.y && pointer.hoverY <= btn.y + btn.h;

      // ------- draw -------
      drawBackground();
      ctx.save();
      if (shake > 0.01) ctx.translate(Math.sin(t * 73) * shake * 7, Math.cos(t * 61) * shake * 5);
      drawMotes(t);
      for (const e of enemies) drawEnemy(e);
      for (const e of enemies) drawEnemyHud(e);
      drawPlayRegion();
      drawSlashes();
      drawRings();
      drawRelics();
      drawHero();
      const L = drawHand(dt);
      drawEnergy(L);
      drawGhosts();
      parts.draw(ctx);
      drawFloats();
      ctx.restore();
      drawTopBar();
      drawEndTurn();
      if (state === 'reward') drawRewardOverlay();
      if (state === 'victory' || state === 'defeat') drawEndOverlay();
    });

    startRun();
    api.hint('Tap a card then tap the arena — or just tap the arena to auto-play');
    return {
      destroy() {
        timers = [];
        parts.clear();
      },
    };
  },
};

export default game;

import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, randInt, TAU, easeOutCubic, easeOutBack, roundRectPath, hexToRgba, seeded } from '../lib/math';
import { Particles } from '../lib/particles';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const RW = 1000;
const ROOMS = 15;
const DOOR_HALF = 74;
const TRANS_DUR = 0.34;
/** every boss floor: a big Arena King guards the way down */
const BOSS_ROOMS = [5, 10, 15];

type EnemyKind = 'skeleton' | 'slime' | 'bat' | 'boss';
type RelicId = 'blade' | 'fury' | 'vigor' | 'leech' | 'reach';
type RunState = 'playing' | 'relic' | 'shop' | 'over';
type Side = 'left' | 'right' | 'top' | 'bottom';

interface RoomEnemy {
  kind: EnemyKind;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  hitT: number;
  kx: number;
  ky: number;
  wob: number;
  phase: number;
  spawnT: number;
  dead: boolean;
}

interface RoomData {
  index: number;
  enemies: RoomEnemy[];
  cleared: boolean;
}

interface Chest {
  x: number;
  y: number;
  opened: boolean;
  t: number;
  kind: 'gold' | 'heart';
}

interface FloatText {
  x: number;
  y: number;
  vy: number;
  life: number;
  max: number;
  text: string;
  color: string;
  size: number;
}

interface Slash {
  angle: number;
  t: number;
  reach: number;
  arc: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  row: boolean;
}

interface RelicDef {
  id: RelicId;
  name: string;
  desc: string;
  color: string;
  max: number;
}

const RELICS: RelicDef[] = [
  { id: 'blade', name: 'Heavy Blade', desc: '+1 damage on every slash', color: '#f87171', max: 4 },
  { id: 'fury', name: 'Battle Fury', desc: 'Slash 22% faster', color: '#fbbf24', max: 3 },
  { id: 'vigor', name: 'Iron Heart', desc: '+1 max heart and heal 2', color: '#fb7185', max: 3 },
  { id: 'leech', name: 'Vampiric Edge', desc: '30% chance to heal 1 HP on hit', color: '#34d399', max: 2 },
  { id: 'reach', name: 'Long Reach', desc: 'Longer, wider slash arc', color: '#60a5fa', max: 3 },
];

interface ShopEntry {
  key: string;
  /** relic to grant; null = a one-off heal */
  relic: RelicId | null;
  name: string;
  desc: string;
  base: number;
  color: string;
}

/** What the merchant between rooms sells. Prices creep up with each purchase. */
const SHOP_STOCK: ShopEntry[] = [
  { key: 'heal', relic: null, name: 'Healing Apple', desc: 'Restore 1 heart right now', base: 6, color: '#fb7185' },
  { key: 'blade', relic: 'blade', name: 'Heavy Blade', desc: '+1 damage on every slash', base: 12, color: '#f87171' },
  { key: 'fury', relic: 'fury', name: 'Battle Fury', desc: 'Slash 22% faster', base: 10, color: '#fbbf24' },
  { key: 'reach', relic: 'reach', name: 'Long Reach', desc: 'Longer, wider slash arc', base: 9, color: '#60a5fa' },
  { key: 'leech', relic: 'leech', name: 'Vampiric Edge', desc: '30% chance to heal 1 HP on hit', base: 14, color: '#34d399' },
];

function hash2(i: number, j: number) {
  let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function heartPath(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
  c.beginPath();
  c.moveTo(x, y + s * 0.92);
  c.bezierCurveTo(x - s * 1.32, y + s * 0.12, x - s * 0.86, y - s * 0.98, x, y - s * 0.34);
  c.bezierCurveTo(x + s * 0.86, y - s * 0.98, x + s * 1.32, y + s * 0.12, x, y + s * 0.92);
  c.closePath();
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, keys, audio, storage } = api;

    // ---------- screen layout (CSS px) ----------
    let lw = 0;
    let lh = 0;
    let S = 1;
    let hudH = 50;
    let wx0 = 0;
    let wy0 = 0;
    let ww = 0;
    let wh = 0;
    let wt = 16;
    let fx0 = 0;
    let fy0 = 0;
    let fw = 0;
    let fh = 0;
    let sc = 1;
    // ---------- logical room size (x: 0..RW, y: 0..RH) ----------
    let RH = 500;

    // ---------- run state ----------
    let state: RunState = 'playing';
    let time = 0;
    let runSeed = 1;
    let runGold = 0;
    let metaGold = 0;
    let legacy = 0;
    let kills = 0;
    let depth = 0;
    let bestDepth = storage.get<number>('dungeon-run:best', 0);
    let hp = 3;
    let maxHp = 3;
    let bladeLv = 0;
    let furyLv = 0;
    let leechLv = 0;
    let reachLv = 0;
    let attackCdBase = 0.5;
    let attackCd = 0.1;
    let invuln = 0;
    let hurtFlash = 0;
    let shake = 0;
    let transT = 0;
    let roomT = 0;
    let winDelay = 0;
    let pendingRelic = false;
    let relicDelay = 0;
    let win = false;
    let overT = 0;
    let slash: Slash | null = null;
    let chest: Chest | null = null;
    let room: RoomData = { index: 1, enemies: [], cleared: false };
    let texts: FloatText[] = [];
    let choices: RelicDef[] = [];
    let cardAnim = 0;
    let cardRects: Rect[] = [];
    // merchant / shop between rooms
    let merchant: { x: number; y: number } | null = null;
    let merchantCd = 0;
    let shopBuys: Record<string, number> = {};
    let shopRects: Rect[] = [];
    let shopRows: ShopEntry[] = [];
    let shopClose: Rect | null = null;
    let shopT = 0;
    let shopMsg = '';
    let shopMsgT = 0;
    let relics: Record<RelicId, number> = { blade: 0, fury: 0, vigor: 0, leech: 0, reach: 0 };
    let joy: { id: number; sx: number; sy: number; x: number; y: number; moved: boolean } | null = null;
    const player = { x: 240, y: 250, vx: 0, vy: 0, r: 38, faceX: 1, faceY: 0 };
    const fx = new Particles(320);

    // ---------- helpers ----------
    function burst(x: number, y: number, n: number, colors: string[], speed = 260, size = 5) {
      fx.burst(x, y, {
        count: api.reducedMotion ? Math.ceil(n * 0.5) : n,
        colors,
        speed,
        life: 0.42,
        size,
        drag: 0.9,
      });
    }

    function addText(x: number, y: number, text: string, color: string, size = 20) {
      if (texts.length > 24) texts.shift();
      texts.push({ x, y, vy: -78, life: 0, max: 0.7, text, color, size });
    }

    function layout(w: number, h: number) {
      lw = w;
      lh = h;
      S = clamp(Math.min(w, h) / 480, 0.72, 1.15);
      const m = clamp(Math.min(w, h) * 0.045, 8, 22);
      hudH = 50 * S;
      wt = clamp(Math.min(w, h) * 0.052, 11, 20);
      wx0 = m;
      wy0 = hudH;
      ww = Math.max(40, w - m * 2);
      wh = Math.max(40, h - hudH - m);
      fx0 = wx0 + wt;
      fy0 = wy0 + wt;
      fw = Math.max(20, ww - wt * 2);
      fh = Math.max(20, wh - wt * 2);
      sc = fw / RW;
      const nextRH = Math.max(300, fh / sc);
      if (Math.abs(nextRH - RH) > 1.5) {
        const ratio = nextRH / RH;
        player.y *= ratio;
        for (const e of room.enemies) e.y *= ratio;
        if (chest) chest.y *= ratio;
        for (const ft of texts) ft.y *= ratio;
        RH = nextRH;
        clampAll();
      }
    }

    function clampAll() {
      player.x = clamp(player.x, player.r + 2, RW - player.r - 2);
      player.y = clamp(player.y, player.r + 2, RH - player.r - 2);
      for (const e of room.enemies) {
        e.x = clamp(e.x, e.r + 4, RW - e.r - 4);
        e.y = clamp(e.y, e.r + 4, RH - e.r - 4);
      }
    }

    function slashReach() {
      return 132 + reachLv * 38;
    }
    function slashArc() {
      return 1.12 + reachLv * 0.16;
    }
    function slashDamage() {
      return 1 + bladeLv;
    }

    function mkEnemy(kind: EnemyKind, x: number, y: number): RoomEnemy {
      let r = 34;
      let speed = 140;
      let ehp = 2;
      if (kind === 'slime') {
        r = 35;
        speed = 104;
        ehp = 2;
      } else if (kind === 'bat') {
        r = 27;
        speed = 184;
        ehp = 2;
      } else if (kind === 'boss') {
        r = 78;
        speed = 66;
        ehp = 16;
      }
      return {
        kind,
        x: clamp(x, r + 4, RW - r - 4),
        y: clamp(y, r + 4, RH - r - 4),
        r,
        hp: ehp,
        maxHp: ehp,
        speed,
        hitT: 0,
        kx: 0,
        ky: 0,
        wob: rand(0, TAU),
        phase: rand(0, TAU),
        spawnT: 0,
        dead: false,
      };
    }

    function buildEnemies(index: number) {
      if (BOSS_ROOMS.includes(index)) {
        const tier = BOSS_ROOMS.indexOf(index); // 0, 1, 2
        const rng = seeded((runSeed + index * 7919) >>> 0);
        const ex = player.x;
        const ey = player.y;
        let bx = RW * 0.5;
        let by = RH * 0.5;
        for (let tries = 0; tries < 30; tries++) {
          bx = 200 + rng() * (RW - 400);
          by = 160 + rng() * (RH - 320);
          if (Math.hypot(bx - ex, by - ey) > 380) break;
        }
        const b = mkEnemy('boss', bx, by);
        b.hp = b.maxHp = 12 + tier * 8; // 12 / 20 / 28
        b.phase = 2.8; // summon timer
        room.enemies.push(b);
        for (let i = 0; i < tier + 1; i++) {
          const a = (i / (tier + 1)) * TAU;
          const m = mkEnemy(i % 2 === 0 ? 'slime' : 'bat', bx + Math.cos(a) * 150, by + Math.sin(a) * 150);
          m.hp += tier;
          m.maxHp = m.hp;
          room.enemies.push(m);
        }
        return;
      }
      if (index === 1) {
        // deterministic opening room: knight left-center, two monsters to the right
        room.enemies.push(mkEnemy('skeleton', 430, RH * 0.5 - 8));
        room.enemies.push(mkEnemy('slime', 615, RH * 0.5 + 62));
        return;
      }
      const rng = seeded((runSeed + index * 7919) >>> 0);
      const bonus = Math.floor((index - 1) / 3);
      const count = index <= 3 ? 2 : index <= 6 ? (rng() < 0.5 ? 2 : 3) : 3;
      const ex = player.x;
      const ey = player.y;
      for (let i = 0; i < count; i++) {
        let kind: EnemyKind = 'skeleton';
        const roll = rng();
        if (index >= 2 && roll < 0.36) kind = 'bat';
        else if (roll < 0.68) kind = 'skeleton';
        else kind = 'slime';
        let x = RW * 0.5;
        let y = RH * 0.5;
        for (let tries = 0; tries < 40; tries++) {
          x = 120 + rng() * (RW - 240);
          y = 110 + rng() * (RH - 220);
          const d = Math.hypot(x - ex, y - ey);
          if (d > 310 && d < 760) break;
        }
        const e = mkEnemy(kind, x, y);
        e.hp += bonus;
        e.maxHp += bonus;
        room.enemies.push(e);
      }
    }

    function loadRoom(index: number, exitSide: Side | null) {
      room = { index, enemies: [], cleared: false };
      chest = null;
      merchant = null;
      merchantCd = 0.9;
      slash = null;
      attackCd = 0.12;
      roomT = 0;
      if (!exitSide) {
        player.x = 240;
        player.y = RH * 0.5;
      } else if (exitSide === 'right') {
        player.x = 96;
        player.y = RH * 0.5;
      } else if (exitSide === 'left') {
        player.x = RW - 96;
        player.y = RH * 0.5;
      } else if (exitSide === 'bottom') {
        player.x = RW * 0.5;
        player.y = 96;
      } else {
        player.x = RW * 0.5;
        player.y = RH - 96;
      }
      player.vx = 0;
      player.vy = 0;
      player.x = clamp(player.x, player.r + 2, RW - player.r - 2);
      player.y = clamp(player.y, player.r + 2, RH - player.r - 2);
      buildEnemies(index);
    }

    function nextRoom(exit: Side) {
      if (state !== 'playing' || transT > 0.05) return;
      audio.play('whoosh', { pitch: 0.9, gain: 0.2 });
      transT = TRANS_DUR;
      joy = null;
      loadRoom(room.index + 1, exit);
    }

    function healOne() {
      if (hp < maxHp) {
        hp++;
        addText(player.x, player.y - player.r - 16, '+1', '#6ee7b7', 19);
      }
    }

    function onRoomCleared() {
      room.cleared = true;
      room.enemies = [];
      depth = room.index;
      if (depth > bestDepth) {
        bestDepth = depth;
        storage.set('dungeon-run:best', bestDepth);
      }
      api.setScore('Depth', `${depth}/${ROOMS}`, bestDepth ? `${bestDepth}/${ROOMS}` : undefined);
      audio.play('chime', { gain: 0.16 });
      audio.play('drop', { pitch: 0.9, gain: 0.14 });
      if (room.index >= ROOMS) {
        winDelay = 1.0;
      } else {
        const isBoss = BOSS_ROOMS.includes(room.index);
        chest = { x: RW * 0.5, y: RH * 0.5, opened: false, t: 0, kind: isBoss || Math.random() < 0.32 ? 'heart' : 'gold' };
        // the merchant sets up shop beside the chest after every cleared room
        merchant = { x: RW * 0.5 + 190, y: RH * 0.5 };
        if (isBoss) {
          const bonus = 12 + BOSS_ROOMS.indexOf(room.index) * 10;
          runGold += bonus;
          addText(player.x, player.y - player.r - 30, `BOSS BONUS +${bonus} gold`, '#fde68a', 22);
          audio.play('success', { gain: 0.16 });
        }
        if (room.index % 3 === 0) {
          pendingRelic = true;
          relicDelay = 0.62;
        }
      }
    }

    function killEnemy(e: RoomEnemy) {
      if (e.dead) return;
      e.dead = true;
      kills++;
      const cols =
        e.kind === 'slime'
          ? ['#4ade80', '#bbf7d0']
          : e.kind === 'bat'
            ? ['#a78bfa', '#e9d5ff']
            : e.kind === 'boss'
              ? ['#c084fc', '#fde047', '#ffffff', '#f472b6']
              : ['#f1f5f9', '#cbd5e1'];
      burst(e.x, e.y, e.kind === 'boss' ? 46 : 18, cols, e.kind === 'boss' ? 380 : 270, e.kind === 'boss' ? 7 : 5.5);
      audio.play('pop', { pitch: 0.72 + Math.random() * 0.5, gain: 0.16 });
      shake = Math.max(shake, e.kind === 'boss' ? 9 : 3.5);
      if (e.kind === 'boss') {
        audio.play('shatter', { pitch: 0.9, gain: 0.2 });
        api.feel.hitStop(0.1);
        api.feel.haptic(24);
      }
      if (room.enemies.every((en) => en.dead)) onRoomCleared();
    }

    function collectChest() {
      if (!chest || chest.opened) return;
      chest.opened = true;
      audio.play('bell', { pitch: 1.0, gain: 0.14 });
      burst(chest.x, chest.y, 18, ['#fbbf24', '#fde68a', '#ffffff'], 260, 5.5);
      if (chest.kind === 'heart' && hp < maxHp) {
        hp++;
        addText(chest.x, chest.y - 40, '+1 HEART', '#ff8fa3', 21);
      } else {
        const g = randInt(9, 15) + room.index;
        runGold += g;
        addText(chest.x, chest.y - 40, `+${g} gold`, '#fde68a', 21);
      }
    }

    function applyRelic(id: RelicId) {
      relics[id]++;
      if (id === 'blade') bladeLv++;
      else if (id === 'fury') {
        furyLv++;
        attackCdBase = 0.5 * Math.pow(0.78, furyLv);
      } else if (id === 'vigor') {
        maxHp++;
        hp = Math.min(maxHp, hp + 2);
      } else if (id === 'leech') leechLv++;
      else if (id === 'reach') reachLv++;
    }

    function pickChoices() {
      const pool = RELICS.filter((d) => relics[d.id] < d.max);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = randInt(0, i);
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      choices = pool.slice(0, 3);
    }

    function openRelic() {
      if (state !== 'playing') return;
      pickChoices();
      if (!choices.length) return;
      state = 'relic';
      cardAnim = 0;
      cardRects = [];
      joy = null;
      keys.clearPressed();
      audio.play('chime', { gain: 0.15 });
    }

    function chooseRelic(i: number) {
      if (state !== 'relic') return;
      const c = choices[i];
      if (!c) return;
      applyRelic(c.id);
      audio.play('success', { gain: 0.13 });
      burst(player.x, player.y, 16, [c.color, '#ffffff'], 200, 5);
      state = 'playing';
      attackCd = Math.min(attackCd, 0.06);
    }

    /* ------------------------------ merchant shop ------------------------------ */
    function shopCost(e: ShopEntry) {
      return e.base + (shopBuys[e.key] || 0) * Math.ceil(e.base * 0.4);
    }

    function openShop() {
      if (state !== 'playing' || !merchant) return;
      state = 'shop';
      shopT = 0;
      shopMsg = '';
      shopMsgT = 0;
      joy = null;
      keys.clearPressed();
      shopRows = SHOP_STOCK.filter((e) => {
        if (e.relic === null) return hp < maxHp;
        const def = RELICS.find((r) => r.id === e.relic);
        return !def || relics[e.relic] < def.max;
      });
      audio.play('chime', { gain: 0.14 });
    }

    function closeShop() {
      if (state !== 'shop') return;
      state = 'playing';
      merchantCd = 0.8;
      audio.play('drop', { pitch: 1.1, gain: 0.1 });
    }

    function buyShop(i: number) {
      if (state !== 'shop') return;
      const e = shopRows[i];
      if (!e) return;
      const cost = shopCost(e);
      if (runGold < cost) {
        shopMsg = 'Not enough gold';
        shopMsgT = 1.2;
        audio.play('error', { pitch: 0.8, gain: 0.12 });
        return;
      }
      if (e.relic === null) {
        hp = Math.min(maxHp, hp + 1);
      } else {
        applyRelic(e.relic);
      }
      runGold -= cost;
      shopBuys[e.key] = (shopBuys[e.key] || 0) + 1;
      shopMsg = `${e.name} — bought`;
      shopMsgT = 1.2;
      audio.play('success', { gain: 0.14 });
      burst(player.x, player.y, 12, [e.color, '#ffffff'], 190, 5);
      // sold-out rows disappear (heal when full, relic at max level)
      shopRows = shopRows.filter((row) => {
        if (row.relic === null) return hp < maxHp;
        const def = RELICS.find((r) => r.id === row.relic);
        return !def || relics[row.relic] < def.max;
      });
    }

    /** boss periodically calls a couple of minions while it lives */
    function bossSummon(b: RoomEnemy) {
      let alive = 0;
      for (const e of room.enemies) if (!e.dead && e.kind !== 'boss') alive++;
      if (alive >= 4) return;
      for (let i = 0; i < 2; i++) {
        const a = rand(0, TAU);
        const m = mkEnemy(i === 0 ? 'slime' : 'bat', b.x + Math.cos(a) * (b.r + 54), b.y + Math.sin(a) * (b.r + 54));
        m.hp += Math.floor(room.index / 4);
        m.maxHp = m.hp;
        room.enemies.push(m);
      }
      burst(b.x, b.y, 14, ['#c084fc', '#f0abfc', '#ffffff'], 240, 5.5);
      audio.play('whoosh', { pitch: 0.7, gain: 0.16 });
    }

    function endRun(won: boolean) {
      if (state === 'over') return;
      win = won;
      state = 'over';
      overT = 0;
      joy = null;
      metaGold += runGold;
      storage.set('dungeon-run:gold', metaGold);
      legacy = Math.min(5, Math.floor(metaGold / 100));
      if (won) {
        audio.play('success');
        audio.play('bell', { pitch: 1.1, gain: 0.14 });
        burst(player.x, player.y, 44, ['#fbbf24', '#a5b4fc', '#ffffff'], 320, 6);
      } else {
        audio.play('error');
        burst(player.x, player.y, 24, ['#f87171', '#a5b4fc'], 250, 5);
      }
      api.hint(
        won
          ? `Dungeon cleared! ${runGold} gold banked — tap to restart`
          : `Fell in room ${room.index} with ${runGold} gold — tap to restart`,
      );
    }

    function startRun() {
      runSeed = randInt(1, 1000000000);
      metaGold = storage.get<number>('dungeon-run:gold', 0);
      legacy = Math.min(5, Math.floor(metaGold / 100));
      runGold = 0;
      kills = 0;
      depth = 0;
      maxHp = 3 + legacy;
      hp = maxHp;
      bladeLv = 0;
      furyLv = 0;
      leechLv = 0;
      reachLv = 0;
      attackCdBase = 0.5;
      attackCd = 0.12;
      invuln = 0;
      hurtFlash = 0;
      shake = 0;
      transT = 0.3;
      winDelay = 0;
      pendingRelic = false;
      relicDelay = 0;
      win = false;
      overT = 0;
      slash = null;
      chest = null;
      merchant = null;
      merchantCd = 0;
      shopBuys = {};
      shopRows = [];
      shopT = 0;
      shopMsg = '';
      shopMsgT = 0;
      texts = [];
      choices = [];
      cardAnim = 0;
      cardRects = [];
      relics = { blade: 0, fury: 0, vigor: 0, leech: 0, reach: 0 };
      joy = null;
      fx.clear();
      state = 'playing';
      player.faceX = 1;
      player.faceY = 0;
      loadRoom(1, null);
      api.setScore('Depth', `0/${ROOMS}`, bestDepth ? `${bestDepth}/${ROOMS}` : undefined);
      api.setProgress(null);
    }

    function nearestEnemy(x: number, y: number, range: number): RoomEnemy | null {
      let best: RoomEnemy | null = null;
      let bd = range * range;
      for (const e of room.enemies) {
        if (e.dead) continue;
        const dx = e.x - x;
        const dy = e.y - y;
        const d = dx * dx + dy * dy;
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
      return best;
    }

    function doSlash(target: RoomEnemy) {
      const reach = slashReach();
      const arc = slashArc();
      const dmg = slashDamage();
      const ang = Math.atan2(target.y - player.y, target.x - player.x);
      player.faceX = Math.cos(ang);
      player.faceY = Math.sin(ang);
      slash = { angle: ang, t: 0, reach, arc };
      attackCd = attackCdBase;
      shake = Math.max(shake, 2.5);
      audio.play('slice', { pitch: 0.9 + Math.random() * 0.3, gain: 0.17 });
      let any = false;
      for (const e of room.enemies) {
        if (e.dead) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > reach + e.r) continue;
        let diff = Math.atan2(dy, dx) - ang;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        if (Math.abs(diff) > arc + 0.25) continue;
        any = true;
        e.hp -= dmg;
        e.hitT = 0.13;
        const kb = e.kind === 'boss' ? 90 : 300;
        e.kx += (dx / d) * kb;
        e.ky += (dy / d) * kb;
        addText(e.x + rand(-10, 10), e.y - e.r - 10, `-${dmg}`, '#fff3b0', 21);
        burst(e.x - (dx / d) * e.r * 0.4, e.y - (dy / d) * e.r * 0.4, 6, ['#fff3b0', '#ffffff', '#a5b4fc'], 240, 4.5);
        if (e.hp <= 0) killEnemy(e);
        else if (leechLv > 0 && Math.random() < 0.3 * leechLv) healOne();
      }
      if (!any) attackCd = 0.08;
    }

    function update(dt: number) {
      transT = Math.max(0, transT - dt);
      invuln = Math.max(0, invuln - dt);
      hurtFlash = Math.max(0, hurtFlash - dt * 3);
      shake *= Math.pow(0.0009, dt);
      if (slash) {
        slash.t += dt;
        if (slash.t > 0.26) slash = null;
      }
      if (winDelay > 0) {
        winDelay -= dt;
        if (winDelay <= 0) {
          endRun(true);
          return;
        }
      }
      if (pendingRelic) {
        relicDelay -= dt;
        if (relicDelay <= 0) {
          pendingRelic = false;
          openRelic();
          return;
        }
      }

      // --- player movement ---
      let dx = 0;
      let dy = 0;
      const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      const ky = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      if (kx !== 0 || ky !== 0) {
        const l = Math.hypot(kx, ky);
        dx = kx / l;
        dy = ky / l;
      } else if (joy) {
        const jx = joy.x - joy.sx;
        const jy = joy.y - joy.sy;
        const jl = Math.hypot(jx, jy);
        if (joy.moved && jl > 8) {
          const s = clamp(jl / 52, 0.25, 1);
          dx = (jx / jl) * s;
          dy = (jy / jl) * s;
        } else {
          const lx = (joy.x - fx0) / sc;
          const ly = (joy.y - fy0) / sc;
          const tx = lx - player.x;
          const ty = ly - player.y;
          const tl = Math.hypot(tx, ty);
          if (tl > 8) {
            const s = clamp(tl / 40, 0, 1);
            dx = (tx / tl) * s;
            dy = (ty / tl) * s;
          }
        }
      }
      const SPEED = 340;
      const mk = Math.min(1, dt * 14);
      player.vx += (dx * SPEED - player.vx) * mk;
      player.vy += (dy * SPEED - player.vy) * mk;
      player.x = clamp(player.x + player.vx * dt, player.r + 2, RW - player.r - 2);
      player.y = clamp(player.y + player.vy * dt, player.r + 2, RH - player.r - 2);
      if (dx !== 0 || dy !== 0) {
        const dl = Math.hypot(dx, dy) || 1;
        player.faceX = dx / dl;
        player.faceY = dy / dl;
      }

      // --- auto attack ---
      attackCd -= dt;
      if (attackCd <= 0 && !room.cleared) {
        const target = nearestEnemy(player.x, player.y, slashReach() + 14);
        if (target) doSlash(target);
        else attackCd = 0.04;
      }

      // --- enemies ---
      for (const e of room.enemies) {
        if (e.dead) continue;
        e.spawnT += dt;
        e.hitT = Math.max(0, e.hitT - dt);
        if (e.kind === 'boss') {
          e.phase -= dt;
          if (e.phase <= 0) {
            e.phase = 4.6;
            bossSummon(e);
          }
        }
        const edx = player.x - e.x;
        const edy = player.y - e.y;
        const d = Math.hypot(edx, edy) || 1;
        const sp = e.speed * clamp(e.spawnT / 0.3, 0.25, 1);
        let vx = (edx / d) * sp;
        let vy = (edy / d) * sp;
        if (e.kind === 'bat') {
          const sw = Math.sin(time * 6 + e.phase) * 130;
          vx += (-edy / d) * sw;
          vy += (edx / d) * sw;
        }
        e.x = clamp(e.x + vx * dt + e.kx * dt, e.r + 4, RW - e.r - 4);
        e.y = clamp(e.y + vy * dt + e.ky * dt, e.r + 4, RH - e.r - 4);
        const kd = Math.pow(0.0005, dt);
        e.kx *= kd;
        e.ky *= kd;
      }
      // separation
      const list = room.enemies;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (a.dead) continue;
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j];
          if (b.dead) continue;
          const ddx = b.x - a.x;
          const ddy = b.y - a.y;
          const min = (a.r + b.r) * 0.95;
          const d2 = ddx * ddx + ddy * ddy;
          if (d2 > 0.0001 && d2 < min * min) {
            const d = Math.sqrt(d2);
            const push = ((min - d) / d) * 0.5;
            a.x -= ddx * push;
            a.y -= ddy * push;
            b.x += ddx * push;
            b.y += ddy * push;
          }
        }
      }
      // contact damage
      for (const e of list) {
        if (e.dead) continue;
        const rr = e.r + player.r * 0.8;
        const cdx = e.x - player.x;
        const cdy = e.y - player.y;
        if (invuln <= 0 && cdx * cdx + cdy * cdy < rr * rr) {
          const hitDmg = e.kind === 'boss' ? 2 : 1;
          hp -= hitDmg;
          invuln = 0.95;
          hurtFlash = 1;
          shake = Math.max(shake, 8);
          audio.play('thud', { pitch: 1.3, gain: 0.3 });
          burst(player.x, player.y, 14, ['#ff4d6d', '#ffd0d8'], 240, 5);
          const cl = Math.hypot(cdx, cdy) || 1;
          const dir = Math.atan2(player.y - e.y, player.x - e.x);
          e.kx += Math.cos(dir) * 280;
          e.ky += Math.sin(dir) * 280;
          player.vx -= (cdx / cl) * 260;
          player.vy -= (cdy / cl) * 260;
          addText(player.x, player.y - player.r - 14, `-${hitDmg}`, '#ff6b81', 22);
          if (hp <= 0) {
            endRun(false);
            return;
          }
        }
      }

      // --- chest ---
      if (chest) {
        chest.t += dt;
        if (!chest.opened && Math.hypot(player.x - chest.x, player.y - chest.y) < 66) collectChest();
      }

      // --- merchant: walk up to open the shop ---
      merchantCd = Math.max(0, merchantCd - dt);
      if (merchant && merchantCd <= 0 && Math.hypot(player.x - merchant.x, player.y - merchant.y) < 74) {
        openShop();
        return;
      }

      // --- doors (open once the room is cleared) ---
      if (room.cleared && transT <= 0.05 && state === 'playing') {
        const midY = RH * 0.5;
        const midX = RW * 0.5;
        if (player.x >= RW - player.r - 3 && Math.abs(player.y - midY) < DOOR_HALF) nextRoom('right');
        else if (player.x <= player.r + 3 && Math.abs(player.y - midY) < DOOR_HALF) nextRoom('left');
        else if (player.y <= player.r + 3 && Math.abs(player.x - midX) < DOOR_HALF) nextRoom('top');
        else if (player.y >= RH - player.r - 3 && Math.abs(player.x - midX) < DOOR_HALF) nextRoom('bottom');
      }

      // --- floating texts ---
      for (let i = texts.length - 1; i >= 0; i--) {
        const ft = texts[i];
        ft.life += dt;
        ft.y += ft.vy * dt;
        ft.vy *= Math.pow(0.05, dt);
        if (ft.life >= ft.max) texts.splice(i, 1);
      }
    }

    // ---------- drawing: shell / doors / torches ----------
    function drawShell() {
      const x0 = wx0;
      const y0 = wy0;
      const x1 = wx0 + ww;
      const y1 = wy0 + wh;
      const grad = ctx.createLinearGradient(x0, y0, x0, y1);
      grad.addColorStop(0, '#3e355b');
      grad.addColorStop(1, '#231c37');
      roundRectPath(ctx, x0, y0, ww, wh, 16);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(170,150,235,0.3)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.save();
      roundRectPath(ctx, x0, y0, ww, wh, 16);
      ctx.clip();
      ctx.strokeStyle = 'rgba(10,6,22,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const step = 34;
      for (const sy of [y0, y1 - wt]) {
        for (let row = 0; row < 2; row++) {
          const yy = sy + ((row + 1) * wt) / 2;
          ctx.moveTo(x0, yy);
          ctx.lineTo(x1, yy);
          const off = row % 2 ? step / 2 : 0;
          for (let x = x0 - 40 + off; x < x1 + 40; x += step) {
            ctx.moveTo(x, sy + (row * wt) / 2);
            ctx.lineTo(x, sy + ((row + 1) * wt) / 2);
          }
        }
      }
      for (const sx of [x0, x1 - wt]) {
        for (let k = 0; k < 2; k++) {
          const xx = sx + ((k + 1) * wt) / 2;
          ctx.moveTo(xx, y0);
          ctx.lineTo(xx, y1);
          const off = k % 2 ? step / 2 : 0;
          for (let y = y0 - 40 + off; y < y1 + 40; y += step) {
            ctx.moveTo(sx + (k * wt) / 2, y);
            ctx.lineTo(sx + ((k + 1) * wt) / 2, y);
          }
        }
      }
      ctx.stroke();
      ctx.restore();

      roundRectPath(ctx, fx0 - 2, fy0 - 2, fw + 4, fh + 4, 4);
      ctx.strokeStyle = 'rgba(8,5,16,0.75)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    function drawDoor(side: Side, open: boolean, t: number) {
      const half = DOOR_HALF * sc;
      const midX = fx0 + fw / 2;
      const midY = fy0 + fh / 2;
      let dx = 0;
      let dy = 0;
      let dw = 0;
      let dh = 0;
      if (side === 'left') {
        dx = wx0 - 1;
        dy = midY - half;
        dw = wt + 2;
        dh = half * 2;
      } else if (side === 'right') {
        dx = wx0 + ww - wt - 1;
        dy = midY - half;
        dw = wt + 2;
        dh = half * 2;
      } else if (side === 'top') {
        dx = midX - half;
        dy = wy0 - 1;
        dw = half * 2;
        dh = wt + 2;
      } else {
        dx = midX - half;
        dy = wy0 + wh - wt - 1;
        dw = half * 2;
        dh = wt + 2;
      }
      const horiz = side === 'left' || side === 'right';
      if (open) {
        const pulse = 0.75 + 0.25 * Math.sin(t * 4);
        const g = horiz ? ctx.createLinearGradient(dx, dy, dx + dw, dy) : ctx.createLinearGradient(dx, dy, dx, dy + dh);
        g.addColorStop(0, '#2a1f5c');
        g.addColorStop(0.5, '#6c5ce7');
        g.addColorStop(1, '#2a1f5c');
        roundRectPath(ctx, dx, dy, dw, dh, 5);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = hexToRgba('#c7d2fe', 0.55 + 0.45 * pulse);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = hexToRgba('#ffffff', 0.45 * pulse);
        if (horiz) ctx.fillRect(dx + dw / 2 - 1.5, dy + 5, 3, dh - 10);
        else ctx.fillRect(dx + 5, dy + dh / 2 - 1.5, dw - 10, 3);
        for (let k = 0; k < 2; k++) {
          const ph = (t * 1.3 + k * 0.5) % 1;
          ctx.fillStyle = hexToRgba('#ffffff', (1 - ph) * 0.8);
          ctx.beginPath();
          if (horiz) ctx.arc(dx + dw / 2, dy + 8 + ph * (dh - 16), 2, 0, TAU);
          else ctx.arc(dx + 8 + ph * (dw - 16), dy + dh / 2, 2, 0, TAU);
          ctx.fill();
        }
      } else {
        roundRectPath(ctx, dx, dy, dw, dh, 5);
        ctx.fillStyle = '#161027';
        ctx.fill();
        ctx.strokeStyle = 'rgba(140,120,200,0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.save();
        roundRectPath(ctx, dx, dy, dw, dh, 5);
        ctx.clip();
        ctx.strokeStyle = '#5c4d80';
        ctx.lineWidth = Math.max(2, wt * 0.16);
        ctx.beginPath();
        for (let k = 1; k <= 3; k++) {
          if (horiz) {
            const yy = dy + (dh * k) / 4;
            ctx.moveTo(dx, yy);
            ctx.lineTo(dx + dw, yy);
          } else {
            const xx = dx + (dw * k) / 4;
            ctx.moveTo(xx, dy);
            ctx.lineTo(xx, dy + dh);
          }
        }
        ctx.stroke();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(dx + dw / 2, dy + dh / 2, Math.max(3.5, wt * 0.26), 0, TAU);
        ctx.fillStyle = '#8b7bb8';
        ctx.fill();
        ctx.strokeStyle = '#2a2140';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    function drawTorches(t: number) {
      const gr = clamp(wt * 6, 46, 120);
      const list = [
        { x: wx0 + ww * 0.25, y: wy0 + wt / 2, dir: 1, ph: 0 },
        { x: wx0 + ww * 0.75, y: wy0 + wt / 2, dir: 1, ph: 1.9 },
        { x: wx0 + ww * 0.25, y: wy0 + wh - wt / 2, dir: -1, ph: 3.2 },
        { x: wx0 + ww * 0.75, y: wy0 + wh - wt / 2, dir: -1, ph: 4.6 },
      ];
      for (const tc of list) {
        const fl = 0.86 + 0.14 * Math.sin(t * 13 + tc.ph) + 0.07 * Math.sin(t * 27 + tc.ph * 2);
        const gy = tc.y + tc.dir * wt * 0.9;
        const gl = ctx.createRadialGradient(tc.x, gy, 2, tc.x, gy, gr);
        gl.addColorStop(0, 'rgba(255,176,80,0.3)');
        gl.addColorStop(0.5, 'rgba(255,150,60,0.12)');
        gl.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = gl;
        ctx.fillRect(tc.x - gr, gy - gr, gr * 2, gr * 2);
        ctx.fillStyle = '#1a132b';
        roundRectPath(ctx, tc.x - 7, tc.y - 2, 14, 12, 3);
        ctx.fill();
        const fy = tc.y - 6;
        ctx.fillStyle = '#ff8a1f';
        ctx.beginPath();
        ctx.ellipse(tc.x, fy - 9 * fl, 6.5, 12 * fl, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.ellipse(tc.x, fy - 7 * fl, 3.8, 7.5 * fl, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fff7cc';
        ctx.beginPath();
        ctx.ellipse(tc.x, fy - 5 * fl, 1.8, 3.6 * fl, 0, 0, TAU);
        ctx.fill();
      }
    }

    // ---------- drawing: interior (logical coords) ----------
    function drawFloor() {
      const fg = ctx.createLinearGradient(0, 0, 0, RH);
      fg.addColorStop(0, '#39314f');
      fg.addColorStop(1, '#2a2440');
      ctx.fillStyle = fg;
      ctx.fillRect(0, 0, RW, RH);
      const TS = 100;
      const cols = Math.ceil(RW / TS);
      const rows = Math.ceil(RH / TS);
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const r = hash2(i + room.index * 13, j + room.index * 7);
          if ((i + j) & 1) {
            ctx.fillStyle = 'rgba(255,255,255,0.028)';
            ctx.fillRect(i * TS, j * TS, TS, TS);
          } else if (r < 0.3) {
            ctx.fillStyle = 'rgba(0,0,0,0.09)';
            ctx.fillRect(i * TS, j * TS, TS, TS);
          }
          if (r > 0.9) {
            ctx.strokeStyle = 'rgba(14,10,28,0.5)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            const cx = i * TS + 20 + hash2(i + 3, j + 5) * 56;
            const cy = j * TS + 20 + hash2(i + 7, j + 2) * 56;
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + 22, cy + 14);
            ctx.lineTo(cx + 38, cy + 8);
            ctx.stroke();
          }
        }
      }
      ctx.strokeStyle = 'rgba(12,8,24,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= cols; i++) {
        ctx.moveTo(i * TS, 0);
        ctx.lineTo(i * TS, RH);
      }
      for (let j = 0; j <= rows; j++) {
        ctx.moveTo(0, j * TS);
        ctx.lineTo(RW, j * TS);
      }
      ctx.stroke();
      const vg = ctx.createRadialGradient(RW / 2, RH / 2, Math.min(RW, RH) * 0.32, RW / 2, RH / 2, Math.max(RW, RH) * 0.7);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(6,3,14,0.55)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, RW, RH);
    }

    function drawChest(t: number) {
      if (!chest) return;
      const k = easeOutBack(clamp(chest.t / 0.36, 0, 1));
      if (k <= 0.02) return;
      ctx.save();
      ctx.translate(chest.x, chest.y);
      ctx.scale(k, k);
      // glow
      const gl = ctx.createRadialGradient(0, 0, 10, 0, 0, 110);
      gl.addColorStop(0, chest.opened ? 'rgba(253,224,71,0.35)' : 'rgba(253,224,71,0.2)');
      gl.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(-110, -110, 220, 220);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 28, 54, 15, 0, 0, TAU);
      ctx.fill();
      const bob = chest.opened ? 0 : Math.sin(t * 3 + 0.6) * 2;
      // base
      roundRectPath(ctx, -44, -12, 88, 42, 9);
      ctx.fillStyle = '#7c4a1e';
      ctx.fill();
      ctx.strokeStyle = '#3a2008';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-44, 4, 88, 8);
      if (chest.opened) {
        ctx.save();
        ctx.translate(0, -12);
        ctx.rotate(-0.85);
        roundRectPath(ctx, -44, -32, 88, 34, 10);
        ctx.fillStyle = '#8a5522';
        ctx.fill();
        ctx.strokeStyle = '#3a2008';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.ellipse(0, -10, 34, 11, 0, 0, TAU);
        ctx.fill();
      } else {
        roundRectPath(ctx, -44, -44 + bob, 88, 36, 12);
        ctx.fillStyle = '#93591f';
        ctx.fill();
        ctx.strokeStyle = '#3a2008';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-11, -44 + bob, 22, 36);
        ctx.fillRect(-44, -32 + bob, 88, 7);
        ctx.beginPath();
        ctx.arc(0, -8, 10, 0, TAU);
        ctx.fillStyle = '#fde68a';
        ctx.fill();
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawMerchant(t: number) {
      if (!merchant) return;
      const bob = Math.sin(t * 2.2) * 3;
      const x = merchant.x;
      const y = merchant.y + bob;
      const r = 40;
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(merchant.x, merchant.y + r * 0.96, r * 0.86, r * 0.3, 0, 0, TAU);
      ctx.fill();
      const g = ctx.createRadialGradient(x, y - r * 0.4, 4, x, y - r * 0.4, r * 2);
      g.addColorStop(0, 'rgba(253,224,71,0.28)');
      g.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y - r * 0.4, r * 2, 0, TAU);
      ctx.fill();
      // robe
      ctx.beginPath();
      ctx.moveTo(x, y - r * 0.9);
      ctx.quadraticCurveTo(x + r * 0.95, y - r * 0.2, x + r * 0.78, y + r * 0.8);
      ctx.lineTo(x - r * 0.78, y + r * 0.8);
      ctx.quadraticCurveTo(x - r * 0.95, y - r * 0.2, x, y - r * 0.9);
      ctx.closePath();
      const rg = ctx.createLinearGradient(x, y - r, x, y + r * 0.8);
      rg.addColorStop(0, '#4c1d95');
      rg.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = rg;
      ctx.fill();
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 3;
      ctx.stroke();
      // hood
      ctx.beginPath();
      ctx.arc(x, y - r * 0.72, r * 0.42, 0, TAU);
      ctx.fillStyle = '#3b1d7a';
      ctx.fill();
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#12081f';
      ctx.beginPath();
      ctx.arc(x, y - r * 0.68, r * 0.28, 0, TAU);
      ctx.fill();
      for (const s of [-1, 1]) {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(x + s * r * 0.12, y - r * 0.7, r * 0.06, 0, TAU);
        ctx.fill();
      }
      // floating coin sign
      const sy = y - r * 1.5 + Math.sin(t * 3) * 3;
      ctx.beginPath();
      ctx.arc(x, sy, r * 0.3, 0, TAU);
      ctx.fillStyle = '#fde047';
      ctx.fill();
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#92400e';
      ctx.font = `800 ${r * 0.36}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', x, sy + 1);
      ctx.font = `700 ${r * 0.34}px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillText('SHOP', x, y + r * 1.32);
    }

    function drawSlash(t: number) {
      if (!slash) return;
      const prog = clamp(slash.t / 0.26, 0, 1);
      const a0 = slash.angle - slash.arc * 0.95;
      const aEnd = a0 + slash.arc * 1.9 * easeOutCubic(prog);
      const span = Math.max(0.45, slash.arc * 1.1);
      const aStart = Math.max(a0, aEnd - span);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.globalAlpha = (1 - prog) * 0.45;
      ctx.strokeStyle = '#a5b4fc';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.arc(player.x, player.y, slash.reach * 0.85, aStart, aEnd);
      ctx.stroke();
      ctx.globalAlpha = (1 - prog) * 0.95;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.arc(player.x, player.y, slash.reach * 0.85, aStart, aEnd);
      ctx.stroke();
      ctx.globalAlpha = (1 - prog) * 0.4;
      ctx.strokeStyle = '#c7d2fe';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(player.x, player.y, slash.reach * 0.62, aStart, aEnd);
      ctx.stroke();
      ctx.restore();
      void t;
    }

    function drawEnemy(e: RoomEnemy, t: number) {
      const k = clamp(e.spawnT / 0.26, 0, 1);
      const scE = easeOutBack(k);
      if (scE <= 0.02) return;
      const r = e.r;
      const px = player.x;
      const py = player.y;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + r * 0.94, r * 0.8 * scE, r * 0.28 * scE, 0, 0, TAU);
      ctx.fill();
      const ex = px - e.x;
      const ey = py - e.y;
      const el = Math.hypot(ex, ey) || 1;
      const ux = ex / el;
      const uy = ey / el;

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.scale(scE, scE);

      if (e.kind === 'skeleton') {
        ctx.rotate(Math.sin(t * 9 + e.wob) * 0.1);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.fillStyle = e.hitT > 0 ? '#ffffff' : '#eceaf5';
        ctx.fill();
        ctx.strokeStyle = '#8d88a8';
        ctx.lineWidth = 4.5;
        ctx.stroke();
        if (e.hitT <= 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.beginPath();
          ctx.ellipse(-r * 0.34, -r * 0.4, r * 0.3, r * 0.17, -0.5, 0, TAU);
          ctx.fill();
        }
        // eye sockets + glowing pupils
        for (const s of [-1, 1]) {
          ctx.fillStyle = '#241d38';
          ctx.beginPath();
          ctx.ellipse(s * r * 0.33, -r * 0.08, r * 0.2, r * 0.24, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#ff5c7a';
          ctx.beginPath();
          ctx.arc(s * r * 0.33 + ux * r * 0.07, -r * 0.06 + uy * r * 0.07, r * 0.08, 0, TAU);
          ctx.fill();
        }
        // jaw teeth
        ctx.fillStyle = '#241d38';
        for (let k2 = -1; k2 <= 1; k2++) ctx.fillRect(k2 * r * 0.2 - r * 0.055, r * 0.34, r * 0.11, r * 0.14);
      } else if (e.kind === 'slime') {
        const wob = Math.sin(t * 7 + e.wob);
        ctx.scale(1 + wob * 0.07, 1 - wob * 0.07);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.fillStyle = e.hitT > 0 ? '#f0fff4' : '#4ade80';
        ctx.fill();
        ctx.strokeStyle = e.hitT > 0 ? '#86efac' : '#166534';
        ctx.lineWidth = 4.5;
        ctx.stroke();
        if (e.hitT <= 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.4)';
          ctx.beginPath();
          ctx.ellipse(-r * 0.32, -r * 0.38, r * 0.3, r * 0.17, -0.5, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(187,247,208,0.7)';
          ctx.beginPath();
          ctx.arc(r * 0.36, r * 0.34, r * 0.13, 0, TAU);
          ctx.fill();
        }
        for (const s of [-1, 1]) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(s * r * 0.34 + ux * r * 0.08, -r * 0.05 + uy * r * 0.08, r * 0.28, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#14351f';
          ctx.beginPath();
          ctx.arc(s * r * 0.34 + ux * r * 0.16, -r * 0.03 + uy * r * 0.16, r * 0.12, 0, TAU);
          ctx.fill();
        }
      } else if (e.kind === 'boss') {
        // ---- Arena King: crowned demon boss ----
        ctx.rotate(Math.sin(t * 3 + e.wob) * 0.04);
        // threat aura
        const aura = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.55);
        aura.addColorStop(0, 'rgba(192,132,252,0.34)');
        aura.addColorStop(1, 'rgba(192,132,252,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.55, 0, TAU);
        ctx.fill();
        // horns
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(s * r * 0.66, -r * 0.56);
          ctx.quadraticCurveTo(s * r * 1.2, -r * 1.3, s * r * 0.34, -r * 1.02);
          ctx.closePath();
          ctx.fillStyle = '#fbbf24';
          ctx.fill();
          ctx.strokeStyle = '#7c2d12';
          ctx.lineWidth = 4;
          ctx.stroke();
        }
        // body
        const bg = ctx.createRadialGradient(-r * 0.3, -r * 0.36, r * 0.12, 0, 0, r * 1.06);
        bg.addColorStop(0, e.hitT > 0 ? '#ffffff' : '#c084fc');
        bg.addColorStop(0.55, e.hitT > 0 ? '#f3e8ff' : '#7c2dd6');
        bg.addColorStop(1, '#2e0a5c');
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.strokeStyle = '#2a0b52';
        ctx.lineWidth = 6;
        ctx.stroke();
        // crown
        ctx.beginPath();
        ctx.moveTo(-r * 0.58, -r * 0.84);
        ctx.lineTo(-r * 0.44, -r * 1.22);
        ctx.lineTo(-r * 0.2, -r * 0.94);
        ctx.lineTo(0, -r * 1.34);
        ctx.lineTo(r * 0.2, -r * 0.94);
        ctx.lineTo(r * 0.44, -r * 1.22);
        ctx.lineTo(r * 0.58, -r * 0.84);
        ctx.closePath();
        ctx.fillStyle = '#fde047';
        ctx.fill();
        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = 4;
        ctx.stroke();
        // eyes
        for (const s of [-1, 1]) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(s * r * 0.35, -r * 0.08, r * 0.23, r * 0.19, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.arc(s * r * 0.35 + ux * r * 0.08, -r * 0.08 + uy * r * 0.08, r * 0.1, 0, TAU);
          ctx.fill();
        }
        // jagged mouth
        ctx.beginPath();
        ctx.arc(0, r * 0.2, r * 0.42, 0.16 * Math.PI, 0.84 * Math.PI);
        ctx.closePath();
        ctx.fillStyle = '#2a0b42';
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        for (let i = -1; i <= 1; i++) {
          const fx = i * r * 0.26;
          ctx.beginPath();
          ctx.moveTo(fx - r * 0.09, r * 0.34);
          ctx.lineTo(fx, r * 0.56);
          ctx.lineTo(fx + r * 0.09, r * 0.34);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        // bat: flapping wings drawn behind the body
        const flap = Math.sin(t * 16 + e.phase) * 0.6;
        for (const s of [-1, 1]) {
          ctx.save();
          ctx.scale(s, 1);
          ctx.beginPath();
          ctx.moveTo(r * 0.4, -r * 0.1);
          ctx.quadraticCurveTo(r * 1.7, -r * (0.9 + flap * 0.7), r * 2.15, r * (0.1 - flap * 0.5));
          ctx.quadraticCurveTo(r * 1.45, r * 0.25, r * 0.4, r * 0.45);
          ctx.closePath();
          ctx.fillStyle = e.hitT > 0 ? '#e9d5ff' : '#7c5cf0';
          ctx.fill();
          ctx.strokeStyle = '#3b2a8c';
          ctx.lineWidth = 4;
          ctx.stroke();
          // ears
          ctx.beginPath();
          ctx.moveTo(r * 0.1, -r * 0.75);
          ctx.lineTo(r * 0.38, -r * 1.4);
          ctx.lineTo(r * 0.6, -r * 0.62);
          ctx.closePath();
          ctx.fillStyle = e.hitT > 0 ? '#ffffff' : '#a78bfa';
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.fillStyle = e.hitT > 0 ? '#ffffff' : '#a78bfa';
        ctx.fill();
        ctx.strokeStyle = '#3b2a8c';
        ctx.lineWidth = 4.5;
        ctx.stroke();
        for (const s of [-1, 1]) {
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(s * r * 0.34 + ux * r * 0.08, -r * 0.04 + uy * r * 0.08, r * 0.2, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#3b0764';
          ctx.beginPath();
          ctx.arc(s * r * 0.34 + ux * r * 0.13, -r * 0.04 + uy * r * 0.13, r * 0.09, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();

      if (e.hp < e.maxHp) {
        const bw = r * 2;
        const bh = 8;
        const bx = e.x - bw / 2;
        const by = e.y - r - 26;
        roundRectPath(ctx, bx, by, bw, bh, 4);
        ctx.fillStyle = 'rgba(10,6,20,0.75)';
        ctx.fill();
        ctx.fillStyle = e.kind === 'slime' ? '#22c55e' : e.kind === 'bat' ? '#a78bfa' : '#fb7185';
        roundRectPath(ctx, bx, by, Math.max(4, bw * clamp(e.hp / e.maxHp, 0, 1)), bh, 4);
        ctx.fill();
      }
    }

    function drawKnight(t: number) {
      const px = player.x;
      const py = player.y;
      const r = player.r;
      ctx.save();
      ctx.globalAlpha = invuln > 0 ? 0.55 + 0.35 * Math.sin(t * 34) : 1;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(px, py + r * 0.98, r * 0.85, r * 0.3, 0, 0, TAU);
      ctx.fill();

      // sword (sweeps with the slash, rests at the side otherwise)
      let ang = Math.atan2(player.faceY, player.faceX) + 0.55;
      if (slash) ang = slash.angle - slash.arc * 0.9 + slash.arc * 1.8 * easeOutCubic(clamp(slash.t / 0.26, 0, 1));
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      roundRectPath(ctx, r * 0.5, -6, r * 1.7, 12, 6);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 2.2, -8);
      ctx.lineTo(r * 2.72, 0);
      ctx.lineTo(r * 2.2, 8);
      ctx.closePath();
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(r * 0.38, -14, 9, 28);
      ctx.restore();

      // body
      ctx.beginPath();
      ctx.arc(px, py, r + 3, 0, TAU);
      ctx.fillStyle = '#26268a';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fillStyle = '#6f6ef2';
      ctx.fill();
      ctx.fillStyle = 'rgba(38,38,138,0.4)';
      ctx.beginPath();
      ctx.arc(px, py + r * 0.16, r * 0.86, 0.2, Math.PI - 0.2);
      ctx.closePath();
      ctx.fill();

      // helmet dome
      ctx.beginPath();
      ctx.arc(px, py - r * 0.06, r * 0.95, Math.PI * 1.02, Math.PI * 1.98);
      ctx.quadraticCurveTo(px + r * 0.6, py - r * 0.02, px + r * 0.92, py - r * 0.04);
      ctx.quadraticCurveTo(px, py - r * 0.2, px - r * 0.92, py - r * 0.04);
      ctx.closePath();
      ctx.fillStyle = '#d7dce8';
      ctx.fill();
      ctx.strokeStyle = '#7c869c';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      // visor slit
      roundRectPath(ctx, px - r * 0.74, py - r * 0.2, r * 1.48, r * 0.4, r * 0.18);
      ctx.fillStyle = '#1c1838';
      ctx.fill();
      // glowing eyes inside visor
      const fx2 = player.faceX;
      const fy2 = player.faceY;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(px + s * r * 0.32 + fx2 * r * 0.16, py + fy2 * r * 0.1, r * 0.11, 0, TAU);
        ctx.fillStyle = '#a5f3fc';
        ctx.fill();
      }
      // plume
      ctx.beginPath();
      ctx.moveTo(px - r * 0.1, py - r * 1.0);
      ctx.quadraticCurveTo(px - r * 0.25, py - r * 1.8, px + r * 0.62, py - r * 1.56);
      ctx.quadraticCurveTo(px + r * 0.3, py - r * 1.3, px + r * 0.34, py - r * 0.86);
      ctx.closePath();
      ctx.fillStyle = '#ffd166';
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 3;
      ctx.stroke();
      // shield on the off-hand
      const sa = Math.atan2(player.faceY, player.faceX) + Math.PI * 0.62;
      ctx.save();
      ctx.translate(px + Math.cos(sa) * r * 1.02, py + Math.sin(sa) * r * 1.02);
      ctx.rotate(sa);
      roundRectPath(ctx, -9, -18, 20, 36, 9);
      ctx.fillStyle = '#5e5ce6';
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    function drawTexts() {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const ft of texts) {
        const k = clamp(ft.life / ft.max, 0, 1);
        const alpha = clamp(k * 2.2, 0, 1) * (1 - Math.pow(k, 3));
        const pop = 1 + (1 - clamp(ft.life / 0.12, 0, 1)) * 0.35;
        const sx = fx0 + ft.x * sc;
        const sy = fy0 + ft.y * sc;
        if (sy < -20 || sy > lh + 20 || sx < -40 || sx > lw + 40) continue;
        ctx.globalAlpha = alpha;
        ctx.font = `800 ${Math.round(ft.size * S * pop * 10) / 10}px ${FONT}`;
        ctx.strokeStyle = 'rgba(12,7,24,0.9)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(ft.text, sx, sy);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, sx, sy);
      }
      ctx.restore();
    }

    // ---------- drawing: compose world ----------
    function drawWorld(t: number) {
      const w = lw;
      const h = lh;
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#130e24');
      bg.addColorStop(1, '#070511');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const sh = api.reducedMotion ? 0 : shake;
      const shx = sh > 0.2 ? rand(-sh, sh) : 0;
      const shy = sh > 0.2 ? rand(-sh, sh) : 0;

      ctx.save();
      ctx.translate(shx, shy);
      drawShell();
      const open = room.cleared;
      drawDoor('left', open, t);
      drawDoor('right', open, t);
      drawDoor('top', open, t);
      drawDoor('bottom', open, t);

      ctx.save();
      ctx.beginPath();
      ctx.rect(fx0, fy0, fw, fh);
      ctx.clip();
      ctx.translate(fx0, fy0);
      ctx.scale(sc, sc);
      drawFloor();
      drawChest(t);
      drawMerchant(t);
      for (const e of room.enemies) if (!e.dead) drawEnemy(e, t);
      drawKnight(t);
      drawSlash(t);
      fx.draw(ctx);
      ctx.restore();

      drawTorches(t);
      ctx.restore();

      drawTexts();

      if (hurtFlash > 0.01) {
        ctx.fillStyle = `rgba(255,45,85,${hurtFlash * 0.2})`;
        ctx.fillRect(0, 0, w, h);
      }

      if (roomT < 1.3 && state !== 'over') {
        const a = clamp(roomT / 0.18, 0, 1) * clamp((1.3 - roomT) / 0.5, 0, 1);
        const isBossRoom = BOSS_ROOMS.includes(room.index);
        const cap = isBossRoom
          ? `ROOM ${room.index} — BOSS${room.index === ROOMS ? ' · FINAL' : ''}`
          : `ROOM ${room.index}${room.index === ROOMS ? ' — LAST ROOM' : ''}`;
        ctx.save();
        ctx.globalAlpha = a * 0.88;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${Math.round(24 * S)}px ${FONT}`;
        ctx.fillStyle = 'rgba(10,6,22,0.85)';
        ctx.fillText(cap, w / 2 + 2, fy0 + fh * 0.15 + 2);
        ctx.fillStyle = isBossRoom ? '#fca5a5' : '#e0e7ff';
        ctx.fillText(cap, w / 2, fy0 + fh * 0.15);
        ctx.restore();
      }

      if (transT > 0.001) {
        ctx.fillStyle = `rgba(8,5,16,${clamp(transT / TRANS_DUR, 0, 1) * 0.96})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    function drawHud(t: number) {
      const w = lw;
      ctx.textBaseline = 'middle';

      // hearts, top-center
      const hs = 8.5 * S;
      const gap = 24 * S;
      const hx0 = w / 2 - ((Math.max(1, maxHp) - 1) * gap) / 2;
      const hy = 13 * S;
      for (let i = 0; i < maxHp; i++) {
        heartPath(ctx, hx0 + i * gap, hy, hs);
        if (i < hp) {
          ctx.fillStyle = '#ff4d6d';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.6)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }

      // room pill
      const label = `ROOM ${room.index} / ${ROOMS}`;
      ctx.font = `700 ${Math.round(11 * S)}px ${FONT}`;
      ctx.textAlign = 'center';
      const tw = ctx.measureText(label).width;
      const pw = tw + 22 * S;
      const ph = 18 * S;
      const pxx = w / 2 - pw / 2;
      const pyy = 24 * S;
      roundRectPath(ctx, pxx, pyy, pw, ph, ph / 2);
      ctx.fillStyle = 'rgba(10,6,24,0.62)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(140,130,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#e0e7ff';
      ctx.fillText(label, w / 2, pyy + ph / 2 + 0.5);

      // gold, top-right
      const gt = String(runGold);
      ctx.font = `800 ${Math.round(14 * S)}px ${FONT}`;
      ctx.textAlign = 'right';
      const gw = ctx.measureText(gt).width;
      ctx.fillStyle = '#fde68a';
      ctx.fillText(gt, w - 12 * S, 15 * S);
      const coinX = w - 12 * S - gw - 12 * S;
      ctx.beginPath();
      ctx.arc(coinX, 15 * S, 7 * S, 0, TAU);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(coinX, 15 * S, 3 * S, 0, TAU);
      ctx.fillStyle = '#fef3c7';
      ctx.fill();

      if (legacy > 0) {
        ctx.font = `700 ${Math.round(9.5 * S)}px ${FONT}`;
        ctx.textAlign = 'right';
        ctx.fillStyle = '#a7f3d0';
        ctx.fillText(`LEGACY +${legacy} HP`, w - 12 * S, 31 * S);
      }

      // relic pip row (small, under room pill area when wide enough)
      const owned = RELICS.filter((d) => relics[d.id] > 0);
      if (owned.length) {
        ctx.textAlign = 'left';
        ctx.font = `700 ${Math.round(9.5 * S)}px ${FONT}`;
        ctx.fillStyle = '#b9b0e8';
        ctx.fillText(`RELICS ${owned.length}`, 12 * S, 31 * S);
      }
      void t;
    }

    function drawOver(t: number) {
      const w = lw;
      const h = lh;
      const k = easeOutCubic(clamp(overT / 0.4, 0, 1));
      ctx.fillStyle = `rgba(8,4,18,${0.72 * k})`;
      ctx.fillRect(0, 0, w, h);
      const pw = Math.min(w - 28, 384 * S);
      const ph = Math.min(h - 32, 264 * S);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2 + (1 - k) * 18;

      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      roundRectPath(ctx, px + 2, py + 7, pw, ph, 22);
      ctx.fill();
      const g = ctx.createLinearGradient(px, py, px, py + ph);
      g.addColorStop(0, '#241b55');
      g.addColorStop(1, '#120d26');
      roundRectPath(ctx, px, py, pw, ph, 22);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = win ? '#34d399' : '#f87171';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = win ? '#6ee7b7' : '#fca5a5';
      ctx.font = `800 ${Math.min(28 * S, pw * 0.098)}px ${FONT}`;
      ctx.fillText(win ? 'DUNGEON CLEARED!' : 'YOU FELL', w / 2, py + ph * 0.15);

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.min(40 * S, pw * 0.14)}px ${FONT}`;
      ctx.fillText(`${depth} / ${ROOMS}`, w / 2, py + ph * 0.37);
      ctx.fillStyle = '#b9b0e8';
      ctx.font = `700 ${Math.min(10.5 * S, pw * 0.04)}px ${FONT}`;
      ctx.fillText('ROOMS CLEARED', w / 2, py + ph * 0.37 + 27 * S);

      ctx.fillStyle = '#e0e7ff';
      ctx.font = `700 ${Math.min(14 * S, pw * 0.052)}px ${FONT}`;
      ctx.fillText(`${kills} monsters slain  ·  ${runGold} gold`, w / 2, py + ph * 0.58);

      ctx.fillStyle = '#fde68a';
      ctx.font = `600 ${Math.min(11.5 * S, pw * 0.045)}px ${FONT}`;
      ctx.fillText(`Bank: ${metaGold} gold${legacy > 0 ? `  ·  Legacy bonus +${legacy} HP` : ''}`, w / 2, py + ph * 0.58 + 20 * S);

      ctx.fillStyle = '#a5b4fc';
      ctx.fillText(bestDepth ? `Best depth: ${bestDepth} / ${ROOMS}` : 'First depth logged!', w / 2, py + ph * 0.58 + 38 * S);

      const pulse = 0.7 + 0.3 * Math.sin(t * 4.2);
      ctx.globalAlpha = k * pulse;
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.min(14 * S, pw * 0.054)}px ${FONT}`;
      ctx.fillText('Tap to restart', w / 2, py + ph * 0.88);
      ctx.restore();
    }

    function wrapLines(text: string, maxW: number): string[] {
      const words = text.split(' ');
      const lines: string[] = [];
      let cur = '';
      for (const wd of words) {
        const test = cur ? `${cur} ${wd}` : wd;
        if (ctx.measureText(test).width > maxW && cur) {
          lines.push(cur);
          cur = wd;
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);
      return lines;
    }

    function drawRelicIcon(def: RelicDef, cx: number, cy: number, r: number, color: string) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = hexToRgba(color, 0.18);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(color, 0.85);
      ctx.lineWidth = Math.max(1.5, r * 0.08);
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      const k = r * 0.6;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = Math.max(2, r * 0.12);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (def.id === 'blade') {
        ctx.save();
        ctx.rotate(-Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(-k * 0.55, -k * 0.17);
        ctx.lineTo(k * 0.72, -k * 0.17);
        ctx.lineTo(k * 1.06, 0);
        ctx.lineTo(k * 0.72, k * 0.17);
        ctx.lineTo(-k * 0.55, k * 0.17);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-k * 0.72, -k * 0.46, k * 0.2, k * 0.92);
        ctx.fillRect(-k * 1.08, -k * 0.12, k * 0.36, k * 0.24);
        ctx.restore();
      } else if (def.id === 'fury') {
        ctx.beginPath();
        ctx.moveTo(k * 0.18, -k);
        ctx.lineTo(-k * 0.52, k * 0.08);
        ctx.lineTo(-k * 0.02, k * 0.08);
        ctx.lineTo(-k * 0.22, k);
        ctx.lineTo(k * 0.52, -k * 0.14);
        ctx.lineTo(k * 0.04, -k * 0.14);
        ctx.closePath();
        ctx.fill();
      } else if (def.id === 'vigor') {
        heartPath(ctx, 0, 0, k * 0.86);
        ctx.fill();
      } else if (def.id === 'leech') {
        heartPath(ctx, 0, 0, k * 0.86);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-k * 0.1, -k * 0.42, k * 0.2, k * 0.62);
        ctx.fillRect(-k * 0.31, -k * 0.21, k * 0.62, k * 0.2);
      } else {
        // reach: wide arc with arrow tips
        ctx.lineWidth = Math.max(2, r * 0.13);
        ctx.beginPath();
        ctx.arc(0, k * 0.42, k * 0.86, -Math.PI * 0.82, -Math.PI * 0.18);
        ctx.stroke();
        for (const s of [-1, 1]) {
          const a = s < 0 ? -Math.PI * 0.82 : -Math.PI * 0.18;
          const ax = Math.cos(a) * k * 0.86;
          const ay = k * 0.42 + Math.sin(a) * k * 0.86;
          ctx.beginPath();
          ctx.arc(ax, ay, k * 0.17, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, k * 0.42, k * 0.2, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    function computeCards(w: number, h: number): Rect[] {
      const n = Math.max(1, choices.length);
      const land = w >= h * 1.15;
      const out: Rect[] = [];
      if (land) {
        const gap = clamp(w * 0.022, 10, 22);
        const cw = Math.min(196, (w - gap * (n - 1) - 40) / n);
        const ch = Math.min(236, h * 0.64);
        const totalW = cw * n + gap * (n - 1);
        const x0 = (w - totalW) / 2;
        const y0 = h * 0.5 - ch / 2 + 16;
        for (let i = 0; i < n; i++) out.push({ x: x0 + i * (cw + gap), y: y0, w: cw, h: ch, row: false });
      } else {
        const cw = Math.min(352, w - 28);
        const gap = 10;
        const ch = Math.min(92, (h * 0.6 - gap * (n - 1)) / n);
        const totalH = ch * n + gap * (n - 1);
        const x0 = (w - cw) / 2;
        const y0 = h * 0.5 - totalH / 2 + 20;
        for (let i = 0; i < n; i++) out.push({ x: x0, y: y0 + i * (ch + gap), w: cw, h: ch, row: true });
      }
      return out;
    }

    function drawCard(def: RelicDef, r: Rect, i: number, alpha: number) {
      const app = easeOutBack(clamp((cardAnim - i * 0.055) / 0.3, 0, 1));
      if (app <= 0.001) return;
      const hx = pointer.hoverX;
      const hy = pointer.hoverY;
      const hover = hx >= r.x && hx <= r.x + r.w && hy >= r.y && hy <= r.y + r.h;

      ctx.save();
      ctx.globalAlpha = alpha;
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      ctx.translate(cx, cy);
      const scl = (0.88 + 0.12 * app) * (hover ? 1.035 : 1);
      ctx.scale(scl, scl);
      ctx.translate(-cx, -cy);

      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      roundRectPath(ctx, r.x + 2, r.y + 6, r.w, r.h, 18);
      ctx.fill();
      const g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
      g.addColorStop(0, hover ? '#2c2158' : '#211845');
      g.addColorStop(1, hover ? '#1b133a' : '#130d2b');
      roundRectPath(ctx, r.x, r.y, r.w, r.h, 18);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = hover ? 3 : 2;
      ctx.strokeStyle = hover ? def.color : hexToRgba(def.color, 0.62);
      ctx.stroke();

      ctx.save();
      roundRectPath(ctx, r.x, r.y, r.w, r.h, 18);
      ctx.clip();
      const sg = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y);
      sg.addColorStop(0, hexToRgba(def.color, 0.6));
      sg.addColorStop(1, hexToRgba(def.color, 0.06));
      ctx.fillStyle = sg;
      ctx.fillRect(r.x, r.y, r.w, 4);
      ctx.restore();

      ctx.textBaseline = 'middle';
      if (!r.row) {
        const icR = Math.min(r.w * 0.23, 30);
        const icY = r.y + r.h * 0.27;
        drawRelicIcon(def, cx, icY, icR, def.color);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${clamp(r.w * 0.088, 12.5, 17)}px ${FONT}`;
        ctx.fillText(def.name, cx, r.y + r.h * 0.54);
        ctx.fillStyle = '#d6c9f5';
        ctx.font = `500 ${clamp(r.w * 0.066, 10, 12.5)}px ${FONT}`;
        const lines = wrapLines(def.desc, r.w - 22).slice(0, 3);
        const lineH = clamp(r.w * 0.078, 12.5, 15);
        lines.forEach((ln, li) => ctx.fillText(ln, cx, r.y + r.h * 0.67 + li * lineH));
        const kbY = r.y + r.h - 22;
        ctx.beginPath();
        ctx.arc(cx, kbY, 11, 0, TAU);
        ctx.fillStyle = hexToRgba(def.color, 0.22);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(def.color, 0.9);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 11px ${FONT}`;
        ctx.fillText(String(i + 1), cx, kbY + 0.5);
      } else {
        const icR = Math.min(r.h * 0.33, 21);
        const icX = r.x + 16 + icR + 4;
        drawRelicIcon(def, icX, cy, icR, def.color);
        const tx = icX + icR + 14;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${clamp(r.h * 0.26, 12.5, 15.5)}px ${FONT}`;
        ctx.fillText(def.name, tx, cy - r.h * 0.17);
        ctx.fillStyle = '#d6c9f5';
        ctx.font = `500 ${clamp(r.h * 0.2, 10, 12)}px ${FONT}`;
        const lines = wrapLines(def.desc, r.x + r.w - 48 - tx).slice(0, 2);
        lines.forEach((ln, li) => ctx.fillText(ln, tx, cy + r.h * 0.17 + li * 13));
        const kbX = r.x + r.w - 26;
        ctx.beginPath();
        ctx.arc(kbX, cy, 12, 0, TAU);
        ctx.fillStyle = hexToRgba(def.color, 0.22);
        ctx.fill();
        ctx.strokeStyle = hexToRgba(def.color, 0.9);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = `700 12px ${FONT}`;
        ctx.fillText(String(i + 1), kbX, cy + 0.5);
      }
      ctx.restore();
    }

    function drawRelic() {
      const w = lw;
      const h = lh;
      const k = easeOutCubic(clamp(cardAnim / 0.22, 0, 1));
      ctx.fillStyle = `rgba(8,4,18,${0.74 * k})`;
      ctx.fillRect(0, 0, w, h);

      const rects = computeCards(w, h);
      cardRects = rects;
      const land = w >= h * 1.15;
      const titleSize = clamp(Math.min(w, h) * 0.05, 14, 24);
      const titleY = rects.length ? rects[0].y - (land ? titleSize * 1.5 : titleSize * 1.05) : h * 0.2;

      ctx.save();
      ctx.globalAlpha = k;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tg = ctx.createLinearGradient(w / 2 - 120, 0, w / 2 + 120, 0);
      tg.addColorStop(0, '#fde68a');
      tg.addColorStop(0.5, '#ffffff');
      tg.addColorStop(1, '#a5b4fc');
      ctx.fillStyle = tg;
      ctx.font = `800 ${titleSize}px ${FONT}`;
      ctx.fillText('RELIC FOUND — CHOOSE ONE', w / 2, titleY);
      if (land) {
        ctx.fillStyle = '#b9b0e8';
        ctx.font = `600 ${clamp(titleSize * 0.5, 10, 12)}px ${FONT}`;
        ctx.fillText('click a card or press 1 · 2 · 3', w / 2, titleY + titleSize * 0.95);
      }
      ctx.restore();

      for (let i = 0; i < choices.length && i < rects.length; i++) drawCard(choices[i], rects[i], i, k);
    }

    function drawShop() {
      const w = lw;
      const h = lh;
      const k = easeOutCubic(clamp(shopT / 0.2, 0, 1));
      ctx.fillStyle = `rgba(8,4,18,${0.74 * k})`;
      ctx.fillRect(0, 0, w, h);
      const n = shopRows.length;
      const gap = 10;
      const cw = Math.min(470, w - 40);
      const ch = Math.min(64, (h * 0.6) / Math.max(1, n) - gap);
      const totalH = n * ch + Math.max(0, n - 1) * gap;
      const x0 = (w - cw) / 2;
      const y0 = h * 0.5 - totalH / 2 + 14;
      const titleSize = clamp(Math.min(w, h) * 0.05, 14, 22);

      ctx.save();
      ctx.globalAlpha = k;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fde68a';
      ctx.font = `800 ${titleSize}px ${FONT}`;
      ctx.fillText('MERCHANT', w / 2, y0 - titleSize * 2.0);
      ctx.font = `700 ${titleSize * 0.66}px ${FONT}`;
      ctx.fillText(`Gold: ${runGold}`, w / 2, y0 - titleSize * 1.05);
      if (!n) {
        ctx.fillStyle = '#cbbcf5';
        ctx.font = `600 ${titleSize * 0.55}px ${FONT}`;
        ctx.fillText('Sold out — come back after the next room', w / 2, h * 0.5);
      }
      ctx.restore();

      const rects: Rect[] = [];
      for (let i = 0; i < n; i++) {
        const r: Rect = { x: x0, y: y0 + i * (ch + gap), w: cw, h: ch, row: true };
        rects.push(r);
        const e = shopRows[i];
        const cost = shopCost(e);
        const afford = runGold >= cost;
        const hover = pointer.hoverX >= r.x && pointer.hoverX <= r.x + r.w && pointer.hoverY >= r.y && pointer.hoverY <= r.y + r.h;
        ctx.save();
        ctx.globalAlpha = k;
        const cg = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
        cg.addColorStop(0, hover && afford ? '#2c2158' : '#1d1540');
        cg.addColorStop(1, '#110b28');
        roundRectPath(ctx, r.x, r.y, r.w, r.h, 16);
        ctx.fillStyle = cg;
        ctx.fill();
        ctx.strokeStyle = afford ? hexToRgba(e.color, hover ? 1 : 0.6) : 'rgba(255,255,255,0.15)';
        ctx.lineWidth = hover && afford ? 2.5 : 1.6;
        ctx.stroke();

        ctx.globalAlpha = k * (afford ? 1 : 0.5);
        const iconR = Math.min(r.h * 0.34, 21);
        const icX = r.x + 16 + iconR;
        const cy = r.y + r.h / 2;
        drawRelicIcon(
          { id: (e.relic ?? 'vigor') as RelicId, name: e.name, desc: e.desc, color: e.color, max: 99 },
          icX,
          cy,
          iconR,
          e.color,
        );
        const tx = icX + iconR + 14;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${clamp(r.h * 0.27, 12, 15.5)}px ${FONT}`;
        ctx.fillText(e.name, tx, cy - r.h * 0.17);
        ctx.fillStyle = '#cbbcf5';
        ctx.font = `500 ${clamp(r.h * 0.2, 9.5, 11.5)}px ${FONT}`;
        ctx.fillText(e.desc, tx, cy + r.h * 0.2);
        // price pill
        const pw = 66;
        const px = r.x + r.w - pw - 12;
        roundRectPath(ctx, px, cy - 12, pw, 24, 12);
        ctx.fillStyle = afford ? 'rgba(253,224,71,0.92)' : 'rgba(255,255,255,0.12)';
        ctx.fill();
        ctx.fillStyle = afford ? '#3b2a00' : '#a1a1aa';
        ctx.textAlign = 'center';
        ctx.font = `800 12.5px ${FONT}`;
        ctx.fillText(`${cost} g`, px + pw / 2, cy + 0.5);
        ctx.restore();
      }
      shopRects = rects;

      // leave button
      const bw = Math.min(170, w * 0.55);
      const bh = 38;
      const br: Rect = { x: w / 2 - bw / 2, y: Math.min(h - bh - 12, y0 + totalH + 14), w: bw, h: bh, row: false };
      shopClose = br;
      const hovC = pointer.hoverX >= br.x && pointer.hoverX <= br.x + br.w && pointer.hoverY >= br.y && pointer.hoverY <= br.y + br.h;
      ctx.save();
      ctx.globalAlpha = k;
      roundRectPath(ctx, br.x, br.y, br.w, br.h, bh / 2);
      ctx.fillStyle = hovC ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 13.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Leave the shop', br.x + br.w / 2, br.y + br.h / 2 + 0.5);
      if (shopMsgT > 0) {
        ctx.globalAlpha = k * clamp(shopMsgT / 0.3, 0, 1);
        ctx.fillStyle = '#fde68a';
        ctx.font = `700 13px ${FONT}`;
        ctx.fillText(shopMsg, w / 2, br.y - 16);
      }
      ctx.restore();
    }

    // ---------- input ----------
    pointer.onDown = (p) => {
      if (state === 'relic') {
        for (let i = 0; i < cardRects.length && i < choices.length; i++) {
          const r = cardRects[i];
          if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
            chooseRelic(i);
            return;
          }
        }
        return;
      }
      if (state === 'shop') {
        for (let i = 0; i < shopRects.length && i < shopRows.length; i++) {
          const r = shopRects[i];
          if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
            buyShop(i);
            return;
          }
        }
        const c = shopClose;
        if (c && p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h) closeShop();
        return;
      }
      if (state === 'over') {
        if (overT > 0.25) startRun();
        return;
      }
      if (state === 'playing' && !joy) joy = { id: p.id, sx: p.startX, sy: p.startY, x: p.x, y: p.y, moved: false };
    };
    pointer.onMove = (p) => {
      if (joy && p.id === joy.id) {
        joy.x = p.x;
        joy.y = p.y;
        if (Math.hypot(joy.x - joy.sx, joy.y - joy.sy) > 12) joy.moved = true;
      }
    };
    pointer.onUp = (p) => {
      if (joy && p.id === joy.id) joy = null;
    };

    // ---------- boot ----------
    layout(api.stage.width, api.stage.height);
    startRun();
    api.hint('WASD or drag to move — you slash automatically!');

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== lw || h !== lh) layout(w, h);
      roomT += dt;

      if (state === 'relic') {
        for (let i = 0; i < 3; i++) {
          if (keys.consume(`Digit${i + 1}`, `Numpad${i + 1}`)) {
            chooseRelic(i);
            break;
          }
        }
      } else if (state === 'shop') {
        shopT += dt;
        shopMsgT = Math.max(0, shopMsgT - dt);
        for (let i = 0; i < 5; i++) {
          if (keys.consume(`Digit${i + 1}`, `Numpad${i + 1}`)) {
            buyShop(i);
            break;
          }
        }
        if (keys.consume('Escape', 'Space', 'Enter')) closeShop();
      } else if (state === 'over' && overT > 0.25) {
        if (keys.consume('Space', 'Enter', 'KeyR')) startRun();
      }

      if (state === 'playing') {
        update(dt);
        fx.update(dt);
      } else if (state === 'relic') {
        cardAnim += dt;
        fx.update(dt * 0.3);
      } else if (state === 'shop') {
        fx.update(dt * 0.3);
      } else {
        overT += dt;
        fx.update(dt);
        if (win && !api.reducedMotion && Math.random() < dt * 10) {
          fx.spawn({
            x: player.x + rand(-200, 200),
            y: player.y - rand(60, 170),
            vx: rand(-60, 60),
            vy: rand(20, 110),
            max: 1.1,
            size: rand(6, 10),
            color: ['#fbbf24', '#a5b4fc', '#34d399', '#ffffff', '#f87171'][randInt(0, 4)],
            gravity: 170,
            drag: 0.99,
            shape: 'square',
            vr: rand(-8, 8),
          });
        }
      }

      drawWorld(t);
      drawHud(t);
      if (state === 'relic') drawRelic();
      else if (state === 'shop') drawShop();
      else if (state === 'over') drawOver(t);
    });

    api.onCleanup(() => {
      fx.clear();
    });

    return {
      destroy() {
        pointer.onDown = undefined;
        pointer.onMove = undefined;
        pointer.onUp = undefined;
        fx.clear();
      },
    };
  },
};

export default game;





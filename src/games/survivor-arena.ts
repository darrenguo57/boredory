import type { GameApi, GameModule } from './types';
import type { Palette } from '../lib/palette';
import { clamp, lerp, rand, randInt, TAU, easeOutCubic, easeOutBack, roundRectPath, fmtTime, hexToRgba } from '../lib/math';
import { Particles } from '../lib/particles';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const RUN_TIME = 180;
const BOSS_AT = 150;
const START_HP = 3;
const MAX_ENEMIES = 65;
const MAX_GEMS = 150;
const TILE = 110;

type EnemyKind = 'slime' | 'fast' | 'tank' | 'boss';
type UpId = 'multishot' | 'pierce' | 'orb' | 'firerate' | 'speed' | 'maxhp' | 'magnet';
type RunState = 'playing' | 'levelup' | 'over';

interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  xp: number;
  wob: number;
  hitT: number;
  auraCd: number;
  kx: number;
  ky: number;
  spawnT: number;
  dead: boolean;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  r: number;
  dmg: number;
  pierce: number;
  hit: number[];
  dead: boolean;
}

interface Gem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  val: number;
  phase: number;
  age: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** true = horizontal row card (icon left, text right) */
  row: boolean;
}

interface UpgradeDef {
  id: UpId;
  name: string;
  desc: string;
  color: string;
  max: number;
}

const UPGRADES: UpgradeDef[] = [
  { id: 'multishot', name: 'Split Shot', desc: '+1 projectile in every volley', color: '#c084fc', max: 3 },
  { id: 'pierce', name: 'Piercing Rune', desc: 'Shots pass through +1 extra slime', color: '#60a5fa', max: 3 },
  { id: 'orb', name: 'Orbit Guard', desc: '+1 orb circles you and stings foes', color: '#22d3ee', max: 4 },
  { id: 'firerate', name: 'Quick Cast', desc: 'Fire 18% faster', color: '#fbbf24', max: 4 },
  { id: 'speed', name: 'Wind Step', desc: '+12% movement speed', color: '#34d399', max: 3 },
  { id: 'maxhp', name: 'Vital Heart', desc: '+1 max heart and heal 2', color: '#fb7185', max: 3 },
  { id: 'magnet', name: 'Gem Magnet', desc: '+40% gem pickup range', color: '#2dd4bf', max: 3 },
];

const KIND_COLORS: Record<EnemyKind, { base: string; dark: string; light: string }> = {
  slime: { base: '#ff4d6d', dark: '#8f1030', light: '#ffb3c0' },
  fast: { base: '#ff9f43', dark: '#96450a', light: '#ffd6a1' },
  tank: { base: '#d62849', dark: '#6e0c22', light: '#ff9db0' },
  boss: { base: '#e5383b', dark: '#560808', light: '#ffb0a8' },
};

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

    // ---------- layout ----------
    let lw = 0;
    let lh = 0;
    let u = 1;
    let halfW = 480;
    let halfH = 240;
    let arenaR = 520;

    // ---------- run state ----------
    let state: RunState = 'playing';
    let time = 0;
    let runT = 0;
    let kills = 0;
    let level = 1;
    let xp = 0;
    let xpNext = 5;
    let hp = START_HP;
    let maxHp = START_HP;
    let pendingLevels = 0;
    let fireT = 0.2;
    let fireInterval = 0.55;
    let bulletCount = 1;
    let pierce = 0;
    let orbCount = 0;
    let orbAngle = 0;
    let moveSpeed = 205;
    let magnetR = 105;
    let invuln = 0;
    let hurtFlash = 0;
    let shake = 0;
    let spawnAcc = 0;
    let nextId = 1;
    let boss: Enemy | null = null;
    let bossSpawned = false;
    /** endless mode: a new boss arrives every RUN_TIME seconds */
    let nextBossT = BOSS_AT;
    let win = false;
    let overT = 0;
    let ups: Record<UpId, number> = { multishot: 0, pierce: 0, orb: 0, firerate: 0, speed: 0, maxhp: 0, magnet: 0 };
    let choices: UpgradeDef[] = [];
    let cardAnim = 0;
    let cardRects: Rect[] = [];
    let lastKillSfx = -1;
    let lastGemSfx = -1;
    let lastProg = -1;

    let bestKills = storage.get<number>('survivor-arena:best', 0);

    const player = { x: 0, y: 0, vx: 0, vy: 0, r: 15, faceX: 1, faceY: 0 };
    const cam = { x: 0, y: 0 };
    let enemies: Enemy[] = [];
    let bullets: Bullet[] = [];
    let gems: Gem[] = [];
    let joy: { id: number; sx: number; sy: number; x: number; y: number; moved: boolean } | null = null;
    const fx = new Particles(380);

    // ---------- helpers ----------
    function burst(x: number, y: number, n: number, colors: string[], speed = 170, size = 3.4) {
      fx.burst(x, y, {
        count: api.reducedMotion ? Math.ceil(n * 0.5) : n,
        colors,
        speed,
        life: 0.42,
        size,
        drag: 0.92,
      });
    }

    function layout(w: number, h: number) {
      lw = w;
      lh = h;
      u = clamp(Math.min(w, h) / 480, 0.68, 1.25);
      halfW = w / (2 * u);
      halfH = h / (2 * u);
      arenaR = Math.hypot(halfW, halfH);
    }

    function makeEnemy(kind: EnemyKind, x: number, y: number): Enemy {
      let eh = 2;
      let r = 15;
      let speed = 62;
      let xpVal = 1;
      if (kind === 'fast') {
        eh = 1;
        r = 12;
        speed = 108;
      } else if (kind === 'tank') {
        eh = 3;
        r = 22;
        speed = 48;
        xpVal = 3;
      } else if (kind === 'boss') {
        eh = 60;
        r = 46;
        speed = 52;
        xpVal = 14;
      }
      return {
        id: nextId++,
        kind,
        x,
        y,
        r,
        hp: eh,
        maxHp: eh,
        speed,
        xp: xpVal,
        wob: rand(0, TAU),
        hitT: 0,
        auraCd: 0,
        kx: 0,
        ky: 0,
        spawnT: 0,
        dead: false,
      };
    }

    function spawnPoint() {
      const mx = halfW + 48;
      const my = halfH + 48;
      const side = randInt(0, 3);
      let x = cam.x;
      let y = cam.y;
      if (side === 0) {
        x = cam.x + mx;
        y = cam.y + rand(-my, my);
      } else if (side === 1) {
        x = cam.x - mx;
        y = cam.y + rand(-my, my);
      } else if (side === 2) {
        x = cam.x + rand(-mx, mx);
        y = cam.y - my;
      } else {
        x = cam.x + rand(-mx, mx);
        y = cam.y + my;
      }
      const dx = x - player.x;
      const dy = y - player.y;
      const d = Math.hypot(dx, dy) || 1;
      const minD = Math.min(halfW, halfH) * 0.9 + 50;
      if (d < minD) {
        x = player.x + (dx / d) * minD;
        y = player.y + (dy / d) * minD;
      }
      return { x, y };
    }

    function spawnInitial() {
      // six slimes close enough to be on screen and in auto-fire range right away
      const angles = [0.35, 0.95, 2.55, 3.55, 4.4, 5.4];
      for (let i = 0; i < angles.length; i++) {
        const ang = angles[i] + rand(-0.1, 0.1);
        const rr = rand(0.35, 0.5) * arenaR;
        enemies.push(makeEnemy('slime', player.x + Math.cos(ang) * rr, player.y + Math.sin(ang) * rr));
      }
    }

    function spawnWave() {
      if (enemies.length >= MAX_ENEMIES) return;
      const count = 1 + (runT > 85 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        if (enemies.length >= MAX_ENEMIES) break;
        const p = spawnPoint();
        let kind: EnemyKind = 'slime';
        const roll = Math.random();
        if (runT > 25 && roll < 0.3) kind = 'fast';
        else if (runT > 60 && roll > 0.8) kind = 'tank';
        enemies.push(makeEnemy(kind, p.x, p.y));
      }
    }

    function nearestEnemy(x: number, y: number, range: number): Enemy | null {
      let best: Enemy | null = null;
      let bd = range * range;
      for (const e of enemies) {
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

    function dropGem(x: number, y: number, val: number) {
      if (gems.length >= MAX_GEMS) {
        const old = gems.shift();
        if (old) val += old.val;
      }
      gems.push({ x, y, vx: rand(-70, 70), vy: rand(-70, 70), val, phase: rand(0, TAU), age: 0 });
    }

    function killEnemy(e: Enemy) {
      if (e.dead) return;
      e.dead = true;
      kills++;
      const col = KIND_COLORS[e.kind];
      if (e.kind === 'boss') {
        burst(e.x, e.y, 64, [col.base, col.light, '#ffffff', '#fbbf24'], 340, 6);
        shake = Math.max(shake, 14);
        api.feel.hitStop(0.12);
        api.feel.haptic(26);
        audio.play('shatter', { gain: 0.32 });
        if (boss === e) boss = null;
        for (let i = 0; i < 10; i++) dropGem(e.x + rand(-26, 26), e.y + rand(-26, 26), e.xp);
      } else {
        burst(e.x, e.y, Math.min(20, 8 + e.r * 0.4), [col.base, col.light], 190, 3.5);
        dropGem(e.x, e.y, e.xp);
        if (e.kind === 'tank') {
          shake = Math.max(shake, 4);
          for (let i = 0; i < 2; i++) dropGem(e.x + rand(-12, 12), e.y + rand(-12, 12), 1);
        }
        if (time - lastKillSfx > 0.045) {
          lastKillSfx = time;
          audio.play('pop', { pitch: 0.68 + Math.random() * 0.6, gain: 0.11 });
        }
      }
      if (kills > bestKills) {
        bestKills = kills;
        storage.set('survivor-arena:best', bestKills);
      }
      api.setScore('Kills', kills, bestKills || undefined);
    }

    function hitEnemy(e: Enemy, dmg: number, angle: number, knock: number) {
      if (e.dead) return;
      e.hp -= dmg;
      e.hitT = 0.09;
      e.kx += Math.cos(angle) * knock;
      e.ky += Math.sin(angle) * knock;
      if (e.hp <= 0) killEnemy(e);
    }

    function applyUpgrade(id: UpId) {
      ups[id]++;
      switch (id) {
        case 'multishot':
          bulletCount = 1 + ups.multishot;
          break;
        case 'pierce':
          pierce = ups.pierce;
          break;
        case 'orb':
          orbCount = ups.orb;
          break;
        case 'firerate':
          fireInterval = 0.55 * Math.pow(0.82, ups.firerate);
          break;
        case 'speed':
          moveSpeed = 205 * (1 + 0.12 * ups.speed);
          break;
        case 'maxhp':
          maxHp++;
          hp = Math.min(maxHp, hp + 2);
          break;
        case 'magnet':
          magnetR = 105 * (1 + 0.4 * ups.magnet);
          break;
      }
    }

    function pickChoices() {
      const pool = UPGRADES.filter((d) => ups[d.id] < d.max);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = randInt(0, i);
        const tmp = pool[i];
        pool[i] = pool[j];
        pool[j] = tmp;
      }
      choices = pool.slice(0, 3);
    }

    function openLevelUp() {
      if (state !== 'playing') return;
      pickChoices();
      if (!choices.length) return;
      state = 'levelup';
      cardAnim = 0;
      cardRects = [];
      keys.clearPressed();
      audio.play('chime', { gain: 0.14 });
    }

    function chooseUpgrade(i: number) {
      if (state !== 'levelup') return;
      const c = choices[i];
      if (!c) return;
      applyUpgrade(c.id);
      pendingLevels = Math.max(0, pendingLevels - 1);
      audio.play('success', { gain: 0.12 });
      burst(player.x, player.y, 16, [c.color, '#ffffff'], 170, 3.2);
      if (pendingLevels > 0) {
        pickChoices();
        cardAnim = 0;
        cardRects = [];
        if (!choices.length) {
          state = 'playing';
        }
      } else {
        state = 'playing';
        fireT = Math.min(fireT, 0.08);
      }
    }

    function gainXp(v: number) {
      xp += v;
      let leveled = false;
      while (xp >= xpNext) {
        xp -= xpNext;
        level++;
        xpNext = 5 + (level - 1) * 4;
        pendingLevels++;
        leveled = true;
      }
      if (leveled && state === 'playing') openLevelUp();
    }

    function endRun(won: boolean) {
      if (state === 'over') return;
      win = won;
      state = 'over';
      overT = 0;
      joy = null;
      if (won) {
        audio.play('success');
        audio.play('bell', { pitch: 1.1, gain: 0.14 });
        burst(player.x, player.y, 50, ['#bf5af2', '#22d3ee', '#fbbf24', '#ffffff'], 300, 4.6);
      } else {
        audio.play('error');
        burst(player.x, player.y, 26, ['#ff4d6d', '#bf5af2'], 230, 4);
      }
      api.hint(
        won
          ? `Victory! ${kills} kills in 3:00${bestKills ? ` — best ${bestKills}` : ''} — tap to restart`
          : `Defeated at ${fmtTime(runT)} with ${kills} kills — tap to restart`,
      );
    }

    function startRun() {
      state = 'playing';
      runT = 0;
      kills = 0;
      level = 1;
      xp = 0;
      xpNext = 5;
      maxHp = START_HP;
      hp = START_HP;
      pendingLevels = 0;
      fireT = 0.2;
      fireInterval = 0.55;
      bulletCount = 1;
      pierce = 0;
      orbCount = 0;
      orbAngle = 0;
      moveSpeed = 205;
      magnetR = 105;
      invuln = 0;
      hurtFlash = 0;
      shake = 0;
      spawnAcc = 0;
      nextId = 1;
      boss = null;
      bossSpawned = false;
      nextBossT = BOSS_AT;
      win = false;
      overT = 0;
      ups = { multishot: 0, pierce: 0, orb: 0, firerate: 0, speed: 0, maxhp: 0, magnet: 0 };
      choices = [];
      cardAnim = 0;
      cardRects = [];
      lastKillSfx = -1;
      lastGemSfx = -1;
      lastProg = -1;
      enemies = [];
      bullets = [];
      gems = [];
      joy = null;
      fx.clear();
      player.x = 0;
      player.y = 0;
      player.vx = 0;
      player.vy = 0;
      player.faceX = 1;
      player.faceY = 0;
      cam.x = 0;
      cam.y = 0;
      spawnInitial();
      api.setScore('Kills', 0, bestKills || undefined);
      api.setProgress(null);
    }

    // ---------- update ----------
    function update(dt: number) {
      runT += dt;
      invuln = Math.max(0, invuln - dt);
      hurtFlash = Math.max(0, hurtFlash - dt * 3);
      shake *= Math.pow(0.0009, dt);
      orbAngle += dt * 2.5;

      // endless mode: the Arena King returns every RUN_TIME seconds and the
      // horde keeps getting tougher — survive as long as you can
      if (runT >= nextBossT) {
        bossSpawned = true;
        nextBossT += RUN_TIME;
        const p = spawnPoint();
        boss = makeEnemy('boss', p.x, p.y);
        enemies.push(boss);
        shake = Math.max(shake, 8);
        audio.play('bell', { pitch: 0.6, gain: 0.22 });
        api.hint('The Arena King is back — the horde grows stronger!');
      }

      // --- player movement: keyboard or pointer ---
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
          // virtual joystick: drag vector from where the finger went down
          const s = clamp(jl / 52, 0.25, 1);
          dx = (jx / jl) * s;
          dy = (jy / jl) * s;
        } else {
          // hold without dragging: walk toward the pointer
          const wx = cam.x + (joy.x - lw / 2) / u;
          const wy = cam.y + (joy.y - lh / 2) / u;
          const tx = wx - player.x;
          const ty = wy - player.y;
          const tl = Math.hypot(tx, ty);
          if (tl > 6) {
            const s = clamp(tl / 26, 0, 1);
            dx = (tx / tl) * s;
            dy = (ty / tl) * s;
          }
        }
      }
      const mk = Math.min(1, dt * 14);
      player.vx += (dx * moveSpeed - player.vx) * mk;
      player.vy += (dy * moveSpeed - player.vy) * mk;
      player.x += player.vx * dt;
      player.y += player.vy * dt;
      if (dx !== 0 || dy !== 0) {
        const dl = Math.hypot(dx, dy) || 1;
        player.faceX = dx / dl;
        player.faceY = dy / dl;
      }

      const ck = Math.min(1, dt * 9);
      cam.x += (player.x - cam.x) * ck;
      cam.y += (player.y - cam.y) * ck;

      // --- auto fire at nearest enemy ---
      fireT -= dt;
      if (fireT <= 0) {
        const target = nearestEnemy(player.x, player.y, 640);
        if (target) {
          fireT = fireInterval;
          const base = Math.atan2(target.y - player.y, target.x - player.x);
          const n = bulletCount;
          for (let i = 0; i < n; i++) {
            const a = base + (i - (n - 1) / 2) * 0.13;
            if (bullets.length > 170) break;
            bullets.push({
              x: player.x + Math.cos(a) * 14,
              y: player.y + Math.sin(a) * 14,
              vx: Math.cos(a) * 450,
              vy: Math.sin(a) * 450,
              life: 1.15,
              r: 6.5,
              dmg: 1,
              pierce,
              hit: [],
              dead: false,
            });
          }
          burst(player.x + Math.cos(base) * 18, player.y + Math.sin(base) * 18, 3, ['#f3d6ff', '#bf5af2'], 90, 2.4);
          audio.tone(660 + rand(-40, 40) - ups.firerate * 26, 0.06, { type: 'sine', slideTo: 320, gain: 0.05 });
        } else {
          fireT = 0.06;
        }
      }

      // --- spawn waves ---
      const interval = Math.max(0.34, lerp(1.25, 0.62, clamp(runT / 150, 0, 1)) - Math.max(0, runT - 150) * 0.0011);
      spawnAcc += dt;
      while (spawnAcc >= interval) {
        spawnAcc -= interval;
        spawnWave();
      }

      // --- bullets ---
      for (const b of bullets) {
        if (b.dead) continue;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
        if (b.life <= 0) {
          b.dead = true;
          continue;
        }
        for (const e of enemies) {
          if (e.dead) continue;
          const rr = b.r + e.r;
          const ddx = b.x - e.x;
          const ddy = b.y - e.y;
          if (ddx * ddx + ddy * ddy < rr * rr) {
            if (b.hit.includes(e.id)) continue;
            b.hit.push(e.id);
            hitEnemy(e, b.dmg, Math.atan2(b.vy, b.vx), 95);
            burst(b.x, b.y, 4, ['#ffffff', '#f3d6ff'], 120, 2.6);
            if (b.pierce <= 0) {
              b.dead = true;
              break;
            }
            b.pierce--;
          }
        }
      }

      // --- enemies chase ---
      for (const e of enemies) {
        if (e.dead) continue;
        e.spawnT += dt;
        e.hitT = Math.max(0, e.hitT - dt);
        e.auraCd = Math.max(0, e.auraCd - dt);
        const ddx = player.x - e.x;
        const ddy = player.y - e.y;
        const d = Math.hypot(ddx, ddy) || 1;
        const sp = e.speed * (e.spawnT < 0.4 ? 0.35 : 1);
        e.x += (ddx / d) * sp * dt + e.kx * dt;
        e.y += (ddy / d) * sp * dt + e.ky * dt;
        const kd = Math.pow(0.0006, dt);
        e.kx *= kd;
        e.ky *= kd;
      }
      // soft separation so the horde spreads into a crowd
      const n = enemies.length;
      for (let i = 0; i < n; i++) {
        const a = enemies[i];
        if (a.dead) continue;
        for (let j = i + 1; j < n; j++) {
          const b = enemies[j];
          if (b.dead) continue;
          const ddx = b.x - a.x;
          const ddy = b.y - a.y;
          const min = (a.r + b.r) * 0.92;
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

      // --- orbs + contact damage ---
      for (const e of enemies) {
        if (e.dead) continue;
        if (orbCount > 0) {
          for (let k = 0; k < orbCount; k++) {
            const a = orbAngle + (k / orbCount) * TAU;
            const ox = player.x + Math.cos(a) * 56;
            const oy = player.y + Math.sin(a) * 56;
            const rr = e.r + 11;
            if (e.auraCd <= 0 && (e.x - ox) * (e.x - ox) + (e.y - oy) * (e.y - oy) < rr * rr) {
              hitEnemy(e, 1, Math.atan2(e.y - player.y, e.x - player.x), 140);
              e.auraCd = 0.36;
              burst(ox, oy, 3, ['#67e8f9', '#ffffff'], 110, 2.4);
              break;
            }
          }
        }
        if (e.dead) continue;
        const rr = e.r + player.r * 0.8;
        if (invuln <= 0 && (e.x - player.x) * (e.x - player.x) + (e.y - player.y) * (e.y - player.y) < rr * rr) {
          hp--;
          invuln = 1.15;
          hurtFlash = 1;
          shake = Math.max(shake, 8);
          audio.play('thud', { pitch: 1.3, gain: 0.3 });
          burst(player.x, player.y, 14, ['#ff4d6d', '#ffd0d8'], 200, 3.4);
          const ang = Math.atan2(e.y - player.y, e.x - player.x);
          e.kx += Math.cos(ang) * 260;
          e.ky += Math.sin(ang) * 260;
          if (hp <= 0) {
            endRun(false);
            return;
          }
        }
      }

      // --- gems ---
      for (let i = gems.length - 1; i >= 0; i--) {
        const g = gems[i];
        g.age += dt;
        const ddx = player.x - g.x;
        const ddy = player.y - g.y;
        const d = Math.hypot(ddx, ddy) || 1;
        if (d < magnetR) {
          const k = Math.min(1, dt * 7);
          g.vx += ((ddx / d) * 400 - g.vx) * k;
          g.vy += ((ddy / d) * 400 - g.vy) * k;
        } else {
          const drag = Math.pow(0.02, dt);
          g.vx *= drag;
          g.vy *= drag;
        }
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        if (d < 18) {
          gems.splice(i, 1);
          burst(g.x, g.y, 3, ['#22e0c8', '#a7f3d0'], 80, 2.2);
          if (time - lastGemSfx > 0.05) {
            lastGemSfx = time;
            audio.play('tick', { pitch: 1.0 + Math.min(0.7, xp * 0.025), gain: 0.05 });
          }
          gainXp(g.val);
          if (state !== 'playing') return;
        }
      }

      if (enemies.length > 0 || bullets.length > 0) {
        enemies = enemies.filter((e) => !e.dead);
        bullets = bullets.filter((b) => !b.dead);
      }

      // DOM progress bar shows how close the next Arena King is
      const prog = Math.round(clamp(1 - (nextBossT - runT) / RUN_TIME, 0, 1) * 200) / 200;
      if (prog !== lastProg) {
        lastProg = prog;
        api.setProgress(prog);
      }
    }

    // ---------- drawing ----------
    function drawGround(dark: boolean) {
      const left = cam.x - halfW - 40;
      const right = cam.x + halfW + 40;
      const top = cam.y - halfH - 40;
      const bottom = cam.y + halfH + 40;
      const i0 = Math.floor(left / TILE);
      const i1 = Math.floor(right / TILE);
      const j0 = Math.floor(top / TILE);
      const j1 = Math.floor(bottom / TILE);

      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const r = hash2(i, j);
          const x = i * TILE;
          const y = j * TILE;
          if (r < 0.5) {
            ctx.fillStyle = dark ? 'rgba(255,255,255,0.03)' : 'rgba(110,80,190,0.06)';
            ctx.fillRect(x, y, TILE, TILE);
          } else if (r > 0.93) {
            ctx.fillStyle = dark ? 'rgba(191,90,242,0.07)' : 'rgba(140,90,230,0.09)';
            ctx.fillRect(x, y, TILE, TILE);
          }
        }
      }

      ctx.strokeStyle = dark ? 'rgba(191,90,242,0.11)' : 'rgba(110,80,190,0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = i0; i <= i1 + 1; i++) {
        ctx.moveTo(i * TILE, j0 * TILE);
        ctx.lineTo(i * TILE, (j1 + 1) * TILE);
      }
      for (let j = j0; j <= j1 + 1; j++) {
        ctx.moveTo(i0 * TILE, j * TILE);
        ctx.lineTo((i1 + 1) * TILE, j * TILE);
      }
      ctx.stroke();

      // scattered rune dots + little rune rings for texture
      ctx.fillStyle = dark ? 'rgba(191,90,242,0.22)' : 'rgba(120,80,210,0.2)';
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const r = hash2(i + 17, j + 31);
          if (r < 0.14) {
            const px = i * TILE + 22 + hash2(i + 5, j + 9) * (TILE - 44);
            const py = j * TILE + 22 + hash2(i + 11, j + 3) * (TILE - 44);
            ctx.beginPath();
            ctx.arc(px, py, 3.5 + hash2(i + 2, j + 7) * 3.5, 0, TAU);
            ctx.fill();
          }
        }
      }
    }

    function drawGem(g: Gem, t: number) {
      const bob = Math.sin(t * 5 + g.phase) * 2;
      const s = 5.6 + Math.min(4.5, g.val * 0.8);
      ctx.save();
      ctx.translate(g.x, g.y + bob);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(34,224,200,0.22)';
      ctx.fillRect(-s * 1.28, -s * 1.28, s * 2.56, s * 2.56);
      ctx.fillStyle = g.val >= 3 ? '#34d399' : '#22e0c8';
      ctx.fillRect(-s * 0.78, -s * 0.78, s * 1.56, s * 1.56);
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.fillRect(-s * 0.46, -s * 0.46, s * 0.56, s * 0.56);
      ctx.restore();
    }

    function drawBullet(b: Bullet) {
      ctx.fillStyle = 'rgba(214,166,255,0.28)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 1.85, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#d8a8ff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.22, b.y - b.r * 0.22, b.r * 0.45, 0, TAU);
      ctx.fill();
    }

    function drawEnemy(e: Enemy, t: number) {
      const k = clamp(e.spawnT / 0.28, 0, 1);
      const sc = easeOutBack(k);
      if (sc <= 0.02) return;
      const col = KIND_COLORS[e.kind];
      const r = e.r;
      const wob = Math.sin(t * 7 + e.wob);

      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + r * 0.92, r * 0.82 * sc, r * 0.3 * sc, 0, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.scale(sc * (1 + wob * 0.065), sc * (1 - wob * 0.065));

      if (e.kind === 'fast') {
        // little speed fins
        ctx.fillStyle = col.dark;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * r * 0.35, -r * 0.72);
          ctx.lineTo(side * r * 0.78, -r * 1.32);
          ctx.lineTo(side * r * 0.82, -r * 0.42);
          ctx.closePath();
          ctx.fill();
        }
      }
      if (e.kind === 'boss') {
        // golden crown
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.moveTo(-r * 0.56, -r * 0.78);
        ctx.lineTo(-r * 0.62, -r * 1.34);
        ctx.lineTo(-r * 0.26, -r * 1.02);
        ctx.lineTo(0, -r * 1.46);
        ctx.lineTo(r * 0.26, -r * 1.02);
        ctx.lineTo(r * 0.62, -r * 1.34);
        ctx.lineTo(r * 0.56, -r * 0.78);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // body
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fillStyle = e.hitT > 0 ? '#fff1f4' : col.base;
      ctx.fill();
      ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.strokeStyle = e.hitT > 0 ? '#ffffff' : col.dark;
      ctx.stroke();

      if (e.hitT <= 0) {
        // glossy highlight
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.34, -r * 0.4, r * 0.32, r * 0.19, -0.5, 0, TAU);
        ctx.fill();
      }

      // eyes track the player
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dl = Math.hypot(dx, dy) || 1;
      const ex = dx / dl;
      const ey = dy / dl;
      const eyeR = r * 0.3;
      const pupilR = r * 0.13;
      for (const side of [-1, 1]) {
        const cx = side * r * 0.36 + ex * r * 0.1;
        const cy = -r * 0.06 + ey * r * 0.1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx, cy, eyeR, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#3a0a14';
        ctx.beginPath();
        ctx.arc(cx + ex * eyeR * 0.42, cy + ey * eyeR * 0.42, pupilR, 0, TAU);
        ctx.fill();
      }

      if (e.kind === 'tank' || e.kind === 'boss') {
        ctx.strokeStyle = col.dark;
        ctx.lineWidth = Math.max(2, r * 0.12);
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(side * r * 0.66, -r * 0.56);
          ctx.lineTo(side * r * 0.18, -r * 0.38);
          ctx.stroke();
        }
      }
      ctx.restore();

      if (e.kind === 'tank' && e.hp < e.maxHp) {
        const bw = r * 1.8;
        const bh = 4.5;
        const bx = e.x - bw / 2;
        const by = e.y - r - 14;
        ctx.fillStyle = 'rgba(10,6,20,0.7)';
        roundRectPath(ctx, bx, by, bw, bh, 2.5);
        ctx.fill();
        ctx.fillStyle = '#ff4d6d';
        roundRectPath(ctx, bx, by, bw * clamp(e.hp / e.maxHp, 0, 1), bh, 2.5);
        ctx.fill();
      }
    }

    function drawPlayer(t: number) {
      const p = player;
      const r = p.r;
      ctx.save();
      ctx.globalAlpha = invuln > 0 ? 0.55 + 0.35 * Math.sin(t * 34) : 1;

      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + r * 0.96, r * 0.86, r * 0.32, 0, 0, TAU);
      ctx.fill();

      if (orbCount > 0) {
        ctx.strokeStyle = 'rgba(103,232,249,0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 56, 0, TAU);
        ctx.stroke();
      }

      // body outline + fill
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 2.5, 0, TAU);
      ctx.fillStyle = '#5b21a8';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fillStyle = '#bf5af2';
      ctx.fill();
      // bottom shade crescent
      ctx.fillStyle = 'rgba(91,33,168,0.4)';
      ctx.beginPath();
      ctx.arc(p.x, p.y + r * 0.18, r * 0.86, 0.2, Math.PI - 0.2);
      ctx.closePath();
      ctx.fill();
      // highlight
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.ellipse(p.x - r * 0.34, p.y - r * 0.34, r * 0.34, r * 0.2, -0.55, 0, TAU);
      ctx.fill();

      // eyes
      const fx = p.faceX;
      const fy = p.faceY;
      const eyeR = r * 0.24;
      for (const side of [-1, 1]) {
        const ex = p.x + fx * r * 0.22 + side * r * 0.33;
        const ey = p.y + fy * r * 0.16 + r * 0.02;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex, ey, eyeR, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#2a1150';
        ctx.beginPath();
        ctx.arc(ex + fx * eyeR * 0.42, ey + fy * eyeR * 0.42, eyeR * 0.52, 0, TAU);
        ctx.fill();
      }

      // wizard hat
      const hatX = p.x + fx * r * 0.28;
      const tipX = hatX + fx * r * 0.34;
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.72, p.y - r * 0.56);
      ctx.quadraticCurveTo(p.x, p.y - r * 1.2, tipX, p.y - r * 1.86);
      ctx.quadraticCurveTo(p.x + r * 0.2, p.y - r * 1.16, p.x + r * 0.72, p.y - r * 0.56);
      ctx.closePath();
      ctx.fillStyle = '#7c3aed';
      ctx.fill();
      ctx.strokeStyle = '#4c1d95';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - r * 0.56, r * 0.96, r * 0.24, 0, 0, TAU);
      ctx.fillStyle = '#6d28d9';
      ctx.fill();
      ctx.strokeStyle = '#4c1d95';
      ctx.lineWidth = 2;
      ctx.stroke();
      // hat star
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(hatX, p.y - r * 0.98, r * 0.15, 0, TAU);
      ctx.fill();

      ctx.restore();
    }

    function drawOrbs(t: number) {
      for (let k = 0; k < orbCount; k++) {
        const a = orbAngle + (k / orbCount) * TAU;
        const ox = player.x + Math.cos(a) * 56;
        const oy = player.y + Math.sin(a) * 56;
        ctx.fillStyle = 'rgba(103,232,249,0.22)';
        ctx.beginPath();
        ctx.arc(ox, oy, 15, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(ox, oy, 9, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(ox - 2.6, oy - 2.6, 3.2, 0, TAU);
        ctx.fill();
      }
      void t;
    }

    // ---------- HUD ----------
    function drawWorld(t: number) {
      const dark = api.palette().dark;
      const w = lw;
      const h = lh;

      const bg = ctx.createLinearGradient(0, 0, w, h);
      if (dark) {
        bg.addColorStop(0, '#0f0a1e');
        bg.addColorStop(1, '#1b1032');
      } else {
        bg.addColorStop(0, '#f5f0ff');
        bg.addColorStop(1, '#e7dcfb');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const sh = api.reducedMotion ? 0 : shake;
      const shx = sh > 0.2 ? rand(-sh, sh) : 0;
      const shy = sh > 0.2 ? rand(-sh, sh) : 0;

      ctx.save();
      ctx.translate(w / 2 + shx, h / 2 + shy);
      ctx.scale(u, u);
      ctx.translate(-cam.x, -cam.y);

      drawGround(dark);
      for (const g of gems) drawGem(g, t);
      for (const b of bullets) if (!b.dead) drawBullet(b);
      for (const e of enemies) if (!e.dead) drawEnemy(e, t);
      drawOrbs(t);
      drawPlayer(t);
      fx.draw(ctx);

      ctx.restore();

      // vignette
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, dark ? 'rgba(4,2,12,0.5)' : 'rgba(80,50,150,0.13)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      if (hurtFlash > 0.01) {
        ctx.fillStyle = `rgba(255,45,85,${hurtFlash * 0.2})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    function drawJoystick() {
      if (!joy || state !== 'playing') return;
      const jx = joy.x - joy.sx;
      const jy = joy.y - joy.sy;
      const jl = Math.hypot(jx, jy);
      const baseR = 44;
      if (joy.moved && jl > 8) {
        ctx.save();
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.arc(joy.sx, joy.sy, baseR, 0, TAU);
        ctx.fillStyle = 'rgba(18,10,36,0.45)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(191,90,242,0.7)';
        ctx.lineWidth = 2;
        ctx.stroke();
        const kr = Math.min(jl, baseR);
        ctx.beginPath();
        ctx.arc(joy.sx + (jx / jl) * kr, joy.sy + (jy / jl) * kr, 18, 0, TAU);
        ctx.fillStyle = 'rgba(191,90,242,0.85)';
        ctx.fill();
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.beginPath();
        ctx.arc(joy.x, joy.y, 16, 0, TAU);
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawHud(t: number) {
      const w = lw;
      const h = lh;
      const S = clamp(Math.min(w, h) / 480, 0.72, 1.15);

      // timer pill, top-center — endless mode counts UP, boss every 3 minutes
      const sinceBoss = nextBossT - runT;
      const bossSoon = sinceBoss <= 15;
      const pillW = 92 * S;
      const pillH = 26 * S;
      const pillX = w / 2 - pillW / 2;
      const pillY = 8 * S;
      roundRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fillStyle = 'rgba(10,6,24,0.62)';
      ctx.fill();
      ctx.strokeStyle = bossSoon ? 'rgba(255,77,109,0.9)' : 'rgba(191,90,242,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = bossSoon ? '#ffb3c0' : '#ffffff';
      ctx.font = `700 ${13.5 * S}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fmtTime(runT), w / 2, pillY + pillH / 2 + 0.5);

      // hearts
      const hs = 9.5 * S;
      const gap = 25 * S;
      const hx0 = w / 2 - ((Math.max(1, maxHp) - 1) * gap) / 2;
      const hy = pillY + pillH + 13 * S;
      for (let i = 0; i < maxHp; i++) {
        heartPath(ctx, hx0 + i * gap, hy, hs);
        if (i < hp) {
          ctx.fillStyle = '#ff4d6d';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.3)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }

      // xp bar
      const bw = clamp(w * 0.52, 150, 380);
      const bh = 9 * S;
      const bx = w / 2 - bw / 2;
      const by = hy + 15 * S;
      roundRectPath(ctx, bx, by, bw, bh, bh / 2);
      ctx.fillStyle = 'rgba(8,4,20,0.62)';
      ctx.fill();
      const xr = clamp(xp / xpNext, 0, 1);
      if (xr > 0.005) {
        ctx.save();
        roundRectPath(ctx, bx, by, bw, bh, bh / 2);
        ctx.clip();
        const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        g.addColorStop(0, '#22d3ee');
        g.addColorStop(1, '#34d399');
        ctx.fillStyle = g;
        ctx.fillRect(bx, by, Math.max(bh, bw * xr), bh);
        ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        roundRectPath(ctx, bx + 2, by + 1.5, Math.max(0, bw * xr - 4), bh * 0.34, bh * 0.17);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      roundRectPath(ctx, bx, by, bw, bh, bh / 2);
      ctx.stroke();
      ctx.font = `700 ${10.5 * S}px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#c4b5fd';
      ctx.fillText(`LV ${level}`, bx - 6 * S, by + bh / 2 + 0.5);

      // boss hp bar
      if (boss && !boss.dead) {
        const bbw = clamp(w * 0.5, 150, 320);
        const bbh = 10 * S;
        const bbx = w / 2 - bbw / 2;
        const bby = by + bh + 11 * S;
        roundRectPath(ctx, bbx, bby, bbw, bbh, bbh / 2);
        ctx.fillStyle = 'rgba(8,4,20,0.7)';
        ctx.fill();
        const br = clamp(boss.hp / boss.maxHp, 0, 1);
        if (br > 0.004) {
          ctx.save();
          roundRectPath(ctx, bbx, bby, bbw, bbh, bbh / 2);
          ctx.clip();
          const g = ctx.createLinearGradient(bbx, 0, bbx + bbw, 0);
          g.addColorStop(0, '#ff2d55');
          g.addColorStop(1, '#ff9f0a');
          ctx.fillStyle = g;
          ctx.fillRect(bbx, bby, bbw * br, bbh);
          ctx.restore();
        }
        ctx.strokeStyle = 'rgba(255,179,193,0.7)';
        ctx.lineWidth = 1.2;
        roundRectPath(ctx, bbx, bby, bbw, bbh, bbh / 2);
        ctx.stroke();
        ctx.font = `700 ${9.5 * S}px ${FONT}`;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffb3c1';
        ctx.fillText('ARENA KING', bbx, bby - 6 * S);
      }

      drawJoystick();
      void t;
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

    function drawUpIcon(def: UpgradeDef, cx: number, cy: number, r: number, color: string) {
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
      ctx.lineWidth = Math.max(2, r * 0.13);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (def.id === 'multishot') {
        for (const a of [-0.52, 0, 0.52]) {
          ctx.beginPath();
          ctx.moveTo(-k, 0);
          ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(Math.cos(a) * k, Math.sin(a) * k, k * 0.2, 0, TAU);
          ctx.fill();
        }
      } else if (def.id === 'pierce') {
        ctx.beginPath();
        ctx.moveTo(-k, 0);
        ctx.lineTo(k * 0.95, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(k * 0.42, -k * 0.34);
        ctx.lineTo(k * 0.95, 0);
        ctx.lineTo(k * 0.42, k * 0.34);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = Math.max(1.6, r * 0.095);
        ctx.beginPath();
        ctx.arc(-k * 0.05, 0, k * 0.44, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (def.id === 'orb') {
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = Math.max(1.5, r * 0.085);
        ctx.beginPath();
        ctx.arc(0, 0, k * 0.66, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(0, 0, k * 0.22, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(k * 0.66, 0, k * 0.27, 0, TAU);
        ctx.fill();
      } else if (def.id === 'firerate') {
        ctx.beginPath();
        ctx.moveTo(k * 0.18, -k);
        ctx.lineTo(-k * 0.52, k * 0.08);
        ctx.lineTo(-k * 0.02, k * 0.08);
        ctx.lineTo(-k * 0.22, k);
        ctx.lineTo(k * 0.52, -k * 0.14);
        ctx.lineTo(k * 0.04, -k * 0.14);
        ctx.closePath();
        ctx.fill();
      } else if (def.id === 'speed') {
        for (const o of [-k * 0.46, k * 0.08]) {
          ctx.beginPath();
          ctx.moveTo(o, -k * 0.56);
          ctx.lineTo(o + k * 0.54, 0);
          ctx.lineTo(o, k * 0.56);
          ctx.stroke();
        }
      } else if (def.id === 'maxhp') {
        heartPath(ctx, 0, 0, k * 0.86);
        ctx.fill();
      } else if (def.id === 'magnet') {
        ctx.beginPath();
        ctx.arc(0, k * 0.14, k * 0.7, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-k * 0.7, k * 0.14);
        ctx.lineTo(-k * 0.7, k * 0.76);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(k * 0.7, k * 0.14);
        ctx.lineTo(k * 0.7, k * 0.76);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-k * 0.9, k * 0.66, k * 0.4, k * 0.28);
        ctx.fillRect(k * 0.5, k * 0.66, k * 0.4, k * 0.28);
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

    function drawCard(def: UpgradeDef, r: Rect, i: number, alpha: number) {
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
      const sc = (0.88 + 0.12 * app) * (hover ? 1.035 : 1);
      ctx.scale(sc, sc);
      ctx.translate(-cx, -cy);

      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      roundRectPath(ctx, r.x + 2, r.y + 6, r.w, r.h, 18);
      ctx.fill();
      const g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
      g.addColorStop(0, hover ? '#2f1e50' : '#241640');
      g.addColorStop(1, hover ? '#1d1236' : '#150d29');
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
        drawUpIcon(def, cx, icY, icR, def.color);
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
        drawUpIcon(def, icX, cy, icR, def.color);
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

    function drawLevelUp() {
      const w = lw;
      const h = lh;
      const k = easeOutCubic(clamp(cardAnim / 0.22, 0, 1));
      ctx.fillStyle = `rgba(8,4,18,${0.74 * k})`;
      ctx.fillRect(0, 0, w, h);

      const rects = computeCards(w, h);
      cardRects = rects;
      const land = w >= h * 1.15;
      const titleSize = clamp(Math.min(w, h) * 0.052, 14, 26);
      const titleY = rects.length ? rects[0].y - (land ? titleSize * 1.5 : titleSize * 1.05) : h * 0.2;

      ctx.save();
      ctx.globalAlpha = k;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tg = ctx.createLinearGradient(w / 2 - 120, 0, w / 2 + 120, 0);
      tg.addColorStop(0, '#e9d5ff');
      tg.addColorStop(0.5, '#ffffff');
      tg.addColorStop(1, '#a5f3fc');
      ctx.fillStyle = tg;
      ctx.font = `800 ${titleSize}px ${FONT}`;
      ctx.fillText('LEVEL UP — CHOOSE ONE', w / 2, titleY);
      if (land) {
        ctx.fillStyle = '#b9a8e0';
        ctx.font = `600 ${clamp(titleSize * 0.5, 10, 12)}px ${FONT}`;
        ctx.fillText('click a card or press 1 · 2 · 3', w / 2, titleY + titleSize * 0.95);
      }
      ctx.restore();

      for (let i = 0; i < choices.length && i < rects.length; i++) drawCard(choices[i], rects[i], i, k);
    }

    function drawOver(t: number) {
      const w = lw;
      const h = lh;
      const k = easeOutCubic(clamp(overT / 0.4, 0, 1));
      ctx.fillStyle = `rgba(8,4,18,${0.7 * k})`;
      ctx.fillRect(0, 0, w, h);
      const S = clamp(Math.min(w, h) / 480, 0.72, 1.15);
      const pw = Math.min(w - 28, 380 * S);
      const ph = Math.min(h - 32, 252 * S);
      const px = (w - pw) / 2;
      const py = (h - ph) / 2 + (1 - k) * 18;

      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      roundRectPath(ctx, px + 2, py + 7, pw, ph, 22);
      ctx.fill();
      const g = ctx.createLinearGradient(px, py, px, py + ph);
      g.addColorStop(0, '#271852');
      g.addColorStop(1, '#140c27');
      roundRectPath(ctx, px, py, pw, ph, 22);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = win ? '#34d399' : '#ff4d6d';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = win ? '#6ee7b7' : '#ff8fa3';
      ctx.font = `800 ${Math.min(30 * S, pw * 0.105)}px ${FONT}`;
      ctx.fillText(win ? 'VICTORY!' : 'DEFEATED', w / 2, py + ph * 0.17);

      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.min(42 * S, pw * 0.15)}px ${FONT}`;
      ctx.fillText(String(kills), w / 2, py + ph * 0.4);
      ctx.fillStyle = '#b9a8e0';
      ctx.font = `700 ${10.5 * S}px ${FONT}`;
      ctx.fillText('SLIMES SLAIN', w / 2, py + ph * 0.4 + 28 * S);

      ctx.fillStyle = '#e9d5ff';
      ctx.font = `700 ${Math.min(14 * S, pw * 0.055)}px ${FONT}`;
      ctx.fillText(`${fmtTime(runT)} survived  ·  Lv ${level}`, w / 2, py + ph * 0.62);

      ctx.fillStyle = '#a78bfa';
      ctx.font = `600 ${Math.min(11.5 * S, pw * 0.048)}px ${FONT}`;
      ctx.fillText(bestKills ? `Best: ${bestKills} kills` : 'First run logged!', w / 2, py + ph * 0.62 + 21 * S);

      const pulse = 0.7 + 0.3 * Math.sin(t * 4.2);
      ctx.globalAlpha = k * pulse;
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.min(14 * S, pw * 0.058)}px ${FONT}`;
      ctx.fillText('Tap to restart', w / 2, py + ph * 0.86);
      ctx.restore();
    }

    // ---------- input ----------
    pointer.onDown = (p) => {
      if (state === 'levelup') {
        for (let i = 0; i < cardRects.length && i < choices.length; i++) {
          const r = cardRects[i];
          if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
            chooseUpgrade(i);
            return;
          }
        }
        return;
      }
      if (state === 'over') {
        if (overT > 0.25) startRun();
        return;
      }
      if (!joy) joy = { id: p.id, sx: p.startX, sy: p.startY, x: p.x, y: p.y, moved: false };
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

    // ---------- frame loop ----------
    layout(api.stage.width, api.stage.height);
    startRun();
    api.hint('WASD or drag to move — you fire automatically!');

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== lw || h !== lh) layout(w, h);

      if (state === 'levelup') {
        for (let i = 0; i < 3; i++) {
          if (keys.consume(`Digit${i + 1}`, `Numpad${i + 1}`)) {
            chooseUpgrade(i);
            break;
          }
        }
      } else if (state === 'over' && overT > 0.25) {
        if (keys.consume('Space', 'Enter', 'KeyR')) startRun();
      }

      if (state === 'playing') {
        update(dt);
        fx.update(dt);
      } else if (state === 'levelup') {
        cardAnim += dt;
        fx.update(dt * 0.3);
      } else {
        overT += dt;
        fx.update(dt);
        if (win && !api.reducedMotion && Math.random() < dt * 10) {
          fx.spawn({
            x: player.x + rand(-140, 140),
            y: player.y - rand(80, 200),
            vx: rand(-40, 40),
            vy: rand(20, 120),
            max: 1.1,
            size: rand(4, 8),
            color: ['#bf5af2', '#22d3ee', '#fbbf24', '#34d399', '#ffffff'][randInt(0, 4)],
            gravity: 120,
            drag: 0.99,
            shape: 'square',
            vr: rand(-8, 8),
          });
        }
      }

      drawWorld(t);
      if (state === 'playing') {
        drawHud(t);
      } else if (state === 'levelup') {
        drawHud(t);
        drawLevelUp();
      } else {
        drawHud(t);
        drawOver(t);
      }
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

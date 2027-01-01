export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  gravity: number;
  drag: number;
  shape: 'circle' | 'square' | 'spark';
  rot: number;
  vr: number;
}

export interface BurstOpts {
  count?: number;
  colors?: string[];
  speed?: number;
  spread?: number; // radians, default full circle
  angle?: number; // direction in radians
  life?: number;
  size?: number;
  gravity?: number;
  drag?: number;
  shape?: Particle['shape'];
}

/** Lightweight pooled particle system. */
export class Particles {
  list: Particle[] = [];
  private cap: number;

  constructor(cap = 500) {
    this.cap = cap;
  }

  spawn(p: Partial<Particle> & { x: number; y: number }) {
    if (this.list.length >= this.cap) this.list.shift();
    this.list.push({
      x: p.x,
      y: p.y,
      vx: p.vx ?? 0,
      vy: p.vy ?? 0,
      life: 0,
      max: p.max ?? p.life ?? 1,
      size: p.size ?? 4,
      color: p.color ?? '#ffffff',
      gravity: p.gravity ?? 0,
      drag: p.drag ?? 0.98,
      shape: p.shape ?? 'circle',
      rot: p.rot ?? 0,
      vr: p.vr ?? 0,
    });
  }

  burst(x: number, y: number, opts: BurstOpts = {}) {
    const count = opts.count ?? 12;
    const colors = opts.colors ?? ['#ffffff'];
    const speed = opts.speed ?? 180;
    const spread = opts.spread ?? Math.PI * 2;
    const angle = opts.angle ?? 0;
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const sp = speed * (0.35 + Math.random() * 0.75);
      this.spawn({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        max: (opts.life ?? 0.7) * (0.6 + Math.random() * 0.7),
        size: (opts.size ?? 4) * (0.6 + Math.random() * 0.8),
        color: colors[(Math.random() * colors.length) | 0],
        gravity: opts.gravity ?? 0,
        drag: opts.drag ?? 0.98,
        shape: opts.shape ?? 'circle',
        rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 10,
      });
    }
  }

  update(dt: number) {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) {
      const p = l[i];
      p.life += dt;
      if (p.life >= p.max) {
        l.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d;
      p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
  }

  draw(ctx: CanvasRenderingContext2D) {
    for (const p of this.list) {
      const k = 1 - p.life / p.max;
      ctx.globalAlpha = Math.max(0, Math.min(1, k));
      ctx.fillStyle = p.color;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * k), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'square') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      } else {
        // spark: short line along velocity
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, p.size * 0.5);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  clear() {
    this.list.length = 0;
  }

  /** Confetti burst — the default "win" feedback for satisfying games. */
  confetti(x: number, y: number, count = 24) {
    this.burst(x, y, {
      count,
      colors: ['#ff5d8f', '#ffb347', '#ffe156', '#7bed9f', '#70a1ff', '#c56cf0'],
      speed: 260,
      spread: Math.PI * 2,
      angle: -Math.PI / 2,
      life: 1.4,
      size: 5,
      gravity: 320,
      drag: 0.985,
      shape: 'square',
    });
  }

  /** Soft dust puff — landings, squishes, quiet touches. */
  puff(x: number, y: number, count = 8) {
    this.burst(x, y, {
      count,
      colors: ['#ffffff', '#e8e4df', '#d4cfc8'],
      speed: 60,
      life: 0.6,
      size: 7,
      drag: 0.94,
    });
  }
}

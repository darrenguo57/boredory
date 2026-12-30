export interface StageHooks {
  onFrame: (dt: number, t: number) => void;
  onResize?: (w: number, h: number) => void;
}

/** DPR aware canvas stage with a clamped requestAnimationFrame loop and auto-pause when hidden. */
export class Stage {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly parent: HTMLElement;
  width = 0;
  height = 0;
  dpr = 1;
  frames = 0;
  fps = 60;
  running = false;

  private hooks: StageHooks;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private accFrames = 0;
  private ro: ResizeObserver | null = null;
  private vis = () => {
    if (document.hidden) {
      this.pausedByVisibility = true;
      this.stop();
    } else if (this.pausedByVisibility) {
      this.pausedByVisibility = false;
      this.start();
    }
  };
  private pausedByVisibility = false;

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement, hooks: StageHooks) {
    this.canvas = canvas;
    this.parent = parent;
    this.hooks = hooks;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Canvas 2D not supported');
    this.ctx = ctx;
    this.measure();
    if (typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => this.measure());
      this.ro.observe(parent);
    } else {
      window.addEventListener('resize', this.onWinResize);
    }
    document.addEventListener('visibilitychange', this.vis);
  }
  private onWinResize = () => this.measure();

  measure() {
    const r = this.parent.getBoundingClientRect();
    const w = Math.max(50, Math.round(r.width));
    const h = Math.max(50, Math.round(r.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this.width && h === this.height && dpr === this.dpr) return;
    this.width = w;
    this.height = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.hooks.onResize?.(w, h);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    this.accFrames = 0;
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private loop = (now: number) => {
    if (!this.running) return;
    const rawDt = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.frames++;
    this.acc += rawDt;
    this.accFrames++;
    if (this.acc >= 0.4) {
      this.fps = Math.round(this.accFrames / this.acc);
      this.acc = 0;
      this.accFrames = 0;
    }
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    try {
      this.hooks.onFrame(dt, now / 1000);
    } catch (err) {
      console.error('[game frame error]', err);
      this.stop();
      return;
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  destroy() {
    this.stop();
    this.ro?.disconnect();
    window.removeEventListener('resize', this.onWinResize);
    document.removeEventListener('visibilitychange', this.vis);
  }
}

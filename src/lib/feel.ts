/**
 * Engine-neutral game feel ("juice") layer, modelled on the game-feel discipline:
 *  - trauma-based screen shake: offset = max * trauma² * sum-of-sines (never per-frame white noise)
 *  - hit-stop: a single owner with one shared deadline so overlapping hits never
 *    restore the time scale early; measured on the real clock so it still expires at scale 0
 *  - flash: decays fast, and is skipped / reduced when `reducedMotion`
 *  - haptics: optional short vibration on supported touch devices
 *
 * Games call `api.feel.pulse('small' | 'medium' | 'large')` on a real state change.
 * The engine applies shake/flash and scales the simulation delta while a hit-stop runs.
 */

export type FeelTier = 'small' | 'medium' | 'large';

/** Per-tier bundle from the game-feel guidance table. */
const TIERS: Record<FeelTier, { trauma: number; stop: number; flash: number; haptic: number }> = {
  small: { trauma: 0.14, stop: 0, flash: 0, haptic: 6 },
  medium: { trauma: 0.4, stop: 0.05, flash: 0.18, haptic: 14 },
  large: { trauma: 0.85, stop: 0.12, flash: 0.42, haptic: 26 },
};

export class Feel {
  /** 0..1 — squared before it reaches the offset so tiny values stay subtle */
  trauma = 0;
  shakeX = 0;
  shakeY = 0;
  roll = 0;
  /** 0..1 white flash overlay */
  flashAlpha = 0;
  flashColor = '#ffffff';

  private reduced: boolean;
  private t = 0;
  private maxOffsetX = 8;
  private maxOffsetY = 6;
  private maxRoll = 0.012;
  /** real-time deadline (ms) of the current hit-stop; 0 = none */
  private stopUntil = 0;
  private stopScale = 1;
  private lastHaptic = 0;

  constructor(opts: { reducedMotion?: boolean } = {}) {
    this.reduced = !!opts.reducedMotion;
  }

  setViewport(w: number, h: number) {
    const m = Math.min(w, h);
    this.maxOffsetX = Math.max(3, m * 0.022);
    this.maxOffsetY = Math.max(2.5, m * 0.017);
    this.maxRoll = 0.012;
  }

  /** Add shake energy. Clamped so repeated hits do not run away. */
  addShake(amount: number) {
    if (this.reduced) return;
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
  }

  /**
   * Freeze the simulation briefly. Overlapping calls keep the latest deadline and
   * never restore the scale before the longest freeze has finished.
   */
  hitStop(seconds: number, slow = 0.06) {
    if (seconds <= 0 || this.reduced) return;
    const now = performance.now();
    const prev = this.stopUntil;
    this.stopUntil = Math.max(this.stopUntil, now + seconds * 1000);
    // keep the previous scale while a stop is already running (a hit during slow-mo
    // must never speed the game up), otherwise adopt the requested slow factor
    this.stopScale = prev > now ? Math.min(this.stopScale, slow) : slow;
  }

  /** Real-time simulation scale (1 normally, `slow` during a hit-stop). */
  get timeScale(): number {
    return performance.now() < this.stopUntil ? this.stopScale : 1;
  }

  flash(alpha: number, color = '#ffffff') {
    if (this.reduced) return;
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  /** Short vibration on devices that support it. Rate-limited so hits do not buzz non-stop. */
  haptic(ms: number) {
    if (this.reduced || ms <= 0) return;
    const nav = navigator as Navigator & { vibrate?: (pattern: number | number[]) => boolean };
    if (typeof nav.vibrate !== 'function') return;
    // Chrome blocks vibrate() until the user has interacted; calling it earlier logs a
    // console warning (and trips automated QA), so wait for real activation.
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }).userActivation;
    if (ua && ua.hasBeenActive === false) return;
    const now = performance.now();
    if (now - this.lastHaptic < 45) return;
    this.lastHaptic = now;
    try {
      nav.vibrate(ms);
    } catch {
      /* ignore */
    }
  }

  /** One call for a whole feedback bundle, so the game stays proportional. */
  pulse(tier: FeelTier, opts: { shake?: number; stop?: number; flash?: number; haptic?: number } = {}) {
    const t = TIERS[tier];
    this.addShake(opts.shake ?? t.trauma);
    this.hitStop(opts.stop ?? t.stop);
    if (t.flash > 0) this.flash(opts.flash ?? t.flash);
    this.haptic(opts.haptic ?? t.haptic);
  }

  /**
   * One-line juice entry: shake + (optional) hit-stop for a gameplay event.
   * Games that only need a proportional "something happened" call this with the
   * event's tier — particles/SFX are added by the caller at the event site.
   */
  burst(tier: FeelTier) {
    this.pulse(tier);
  }

  /** Advance on the *real* clock so shake decays even during a hit-stop. */
  tick(realDt: number) {
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - 1.25 * realDt);
      this.t += realDt * 30;
      const s = this.trauma * this.trauma;
      this.shakeX = Math.sin(this.t * 1.7) * this.maxOffsetX * s;
      this.shakeY = Math.sin(this.t * 2.3) * this.maxOffsetY * s;
      this.roll = Math.sin(this.t * 1.1) * this.maxRoll * s;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
      this.roll = 0;
      this.trauma = 0;
    }
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - realDt * 3.4);
    }
  }

  /** Draw the flash tint on top of the finished frame. */
  drawFlash(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (this.flashAlpha <= 0.002) return;
    const prev = ctx.globalAlpha;
    ctx.save();
    ctx.globalAlpha = Math.min(0.6, this.flashAlpha);
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    ctx.globalAlpha = prev;
  }

  reset() {
    this.trauma = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.roll = 0;
    this.flashAlpha = 0;
    this.stopUntil = 0;
    this.stopScale = 1;
  }
}

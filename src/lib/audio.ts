import { store } from './storage';

export type SfxName =
  | 'pop'
  | 'click'
  | 'boing'
  | 'chime'
  | 'whoosh'
  | 'shatter'
  | 'tick'
  | 'thud'
  | 'success'
  | 'error'
  | 'slice'
  | 'splash'
  | 'crack'
  | 'drop'
  | 'bell';

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
  delay?: number;
  attack?: number;
}
interface NoiseOpts {
  freq?: number;
  q?: number;
  gain?: number;
  type?: BiquadFilterType;
  delay?: number;
  dur?: number;
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

/** Tiny WebAudio synth — no audio files, everything is generated. */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  muted: boolean;
  /** master volume 0..1, independent of the mute toggle */
  volume: number;

  constructor() {
    this.muted = store.get<boolean>('muted', false);
    this.volume = clamp01(store.get<number>('volume', 0.8));
  }

  setMuted(m: boolean) {
    this.muted = m;
    store.set('muted', m);
  }

  setVolume(v: number) {
    this.volume = clamp01(v);
    store.set('volume', this.volume);
    if (this.master) this.master.gain.value = 0.55 * this.volume;
  }

  /** Call from a user gesture to make sure audio is allowed. */
  unlock() {
    try {
      this.ensure();
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      /* audio unavailable */
    }
  }

  private ensure() {
    if (this.ctx) return;
    const AC: typeof AudioContext | undefined =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55 * this.volume;
    this.master.connect(this.ctx.destination);
    // shared 1s white noise buffer
    const len = Math.floor(this.ctx.sampleRate * 1);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  tone(freq: number, dur = 0.15, opts: ToneOpts = {}) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx || !this.master) return;
    try {
      const t0 = this.ctx.currentTime + (opts.delay ?? 0);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = opts.type ?? 'sine';
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + dur);
      const gain = opts.gain ?? 0.25;
      const attack = opts.attack ?? 0.005;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch {
      /* ignore */
    }
  }

  noise(opts: NoiseOpts = {}) {
    if (this.muted) return;
    this.ensure();
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    try {
      const t0 = this.ctx.currentTime + (opts.delay ?? 0);
      const dur = opts.dur ?? 0.2;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = opts.type ?? 'bandpass';
      filter.frequency.value = opts.freq ?? 2000;
      filter.Q.value = opts.q ?? 1;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.2, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter).connect(g).connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.05);
    } catch {
      /* ignore */
    }
  }

  /** play a named preset. `pitch` multiplies frequency for variation. */
  play(name: SfxName, opts: { pitch?: number; gain?: number } = {}) {
    // audio-design §3: automatic ±6% pitch randomization so the same cue
    // repeated 30x a minute never sounds like a machine gun.
    const jitter = 0.94 + Math.random() * 0.12;
    const p = (opts.pitch ?? 1) * jitter;
    const g = opts.gain;
    switch (name) {
      case 'pop':
        this.tone(760 * p, 0.07, { type: 'sine', slideTo: 180 * p, gain: g ?? 0.35 });
        this.noise({ freq: 3200 * p, dur: 0.04, gain: g ?? 0.12 });
        break;
      case 'click':
        this.tone(1500 * p, 0.035, { type: 'square', gain: g ?? 0.14 });
        break;
      case 'tick':
        this.tone(2400 * p, 0.02, { type: 'square', gain: g ?? 0.1 });
        break;
      case 'boing':
        this.tone(190 * p, 0.32, { type: 'sine', slideTo: 420 * p, gain: g ?? 0.3 });
        this.tone(95 * p, 0.34, { type: 'triangle', slideTo: 160 * p, gain: g ?? 0.12 });
        break;
      case 'chime':
        this.tone(880 * p, 0.5, { type: 'sine', gain: g ?? 0.2 });
        this.tone(1320 * p, 0.4, { type: 'sine', gain: g ?? 0.1, delay: 0.02 });
        break;
      case 'bell':
        this.tone(1046 * p, 0.9, { type: 'sine', gain: g ?? 0.22 });
        this.tone(1568 * p, 0.6, { type: 'sine', gain: g ?? 0.1, delay: 0.01 });
        break;
      case 'whoosh':
        this.noise({ freq: 900 * p, q: 0.8, dur: 0.32, gain: g ?? 0.22, type: 'bandpass' });
        break;
      case 'shatter':
        this.noise({ freq: 5200 * p, dur: 0.35, gain: g ?? 0.3, type: 'highpass' });
        this.noise({ freq: 1800 * p, dur: 0.25, gain: g ?? 0.2, delay: 0.02, type: 'bandpass' });
        for (let i = 0; i < 5; i++) this.tone(1800 + Math.random() * 2200, 0.06, { type: 'triangle', gain: 0.1, delay: 0.03 + i * 0.03 });
        break;
      case 'thud':
        this.tone(130 * p, 0.2, { type: 'sine', slideTo: 45 * p, gain: g ?? 0.38 });
        this.noise({ freq: 300 * p, dur: 0.08, gain: g ?? 0.16, type: 'lowpass' });
        break;
      case 'success':
        [523, 659, 784].forEach((f, i) => this.tone(f * p, 0.22, { type: 'triangle', gain: g ?? 0.18, delay: i * 0.08 }));
        break;
      case 'error':
        this.tone(210 * p, 0.22, { type: 'sawtooth', slideTo: 140 * p, gain: g ?? 0.16 });
        break;
      case 'slice':
        this.noise({ freq: 4200 * p, dur: 0.09, gain: g ?? 0.2, type: 'highpass' });
        break;
      case 'splash':
        this.noise({ freq: 700 * p, dur: 0.28, gain: g ?? 0.22, type: 'lowpass' });
        break;
      case 'crack':
        this.noise({ freq: 2600 * p, dur: 0.08, gain: g ?? 0.26, type: 'bandpass', q: 2 });
        this.tone(340 * p, 0.06, { type: 'square', gain: g ?? 0.1 });
        break;
      case 'drop':
        this.tone(420 * p, 0.09, { type: 'sine', slideTo: 1100 * p, gain: g ?? 0.22 });
        break;
      default:
        this.tone(600, 0.06, { gain: 0.15 });
    }
  }
}

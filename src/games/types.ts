import type { Stage } from '../lib/stage';
import type { Pointer, Keys } from '../lib/input';
import type { Sfx } from '../lib/audio';
import type { Store } from '../lib/storage';
import type { Palette } from '../lib/palette';
import type { Feel } from '../lib/feel';

export interface GameApi {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** DOM layer positioned over the canvas (for cards, menus, buttons) */
  ui: HTMLElement;
  stage: Stage;
  pointer: Pointer;
  keys: Keys;
  audio: Sfx;
  /** shared juice layer: trauma shake, hit-stop, flash, haptics */
  feel: Feel;
  storage: Store;
  palette: () => Palette;
  /** floating hint shown until the first interaction fades it out */
  hint(text: string): void;
  /** top score badge. pass best to show a "Best: x" suffix */
  setScore(label: string, value: number | string, best?: number | string): void;
  /** 0..1 progress bar, pass null to hide */
  setProgress(ratio: number | null): void;
  /** register the per-frame update/draw callback (dt and t in seconds) */
  onFrame(cb: (dt: number, t: number) => void): void;
  /** register cleanup to run on restart/destroy (timers, extra listeners) */
  onCleanup(fn: () => void): void;
  reducedMotion: boolean;
  /** accent color of the game (hex) */
  accent: string;
}

export interface GameHandle {
  destroy?: () => void;
}

export interface GameModule {
  mount(api: GameApi): GameHandle | void;
}

import './common';
import './game-widget';
import { loaders } from '../games/index';
import { Stage } from '../lib/stage';
import { Pointer, Keys } from '../lib/input';
import { Sfx } from '../lib/audio';
import { store } from '../lib/storage';
import { palette } from '../lib/palette';
import { clamp } from '../lib/math';
import { Feel } from '../lib/feel';
import type { GameApi } from '../games/types';

const body = document.body;
const slug = body.dataset.game || '';
const accent = body.dataset.accent || '#0a84ff';
const clipMode = new URLSearchParams(location.search).has('clip');
if (clipMode) document.documentElement.classList.add('clip-mode');

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const stageWrap = document.getElementById('stage') as HTMLElement;
const ui = document.getElementById('game-ui') as HTMLElement;
const hintEl = document.getElementById('game-hint') as HTMLElement;
const loadingEl = document.getElementById('stage-loading') as HTMLElement;
const scoreBadge = document.getElementById('score-badge') as HTMLElement;
const scoreLabel = document.getElementById('score-label') as HTMLElement;
const scoreValue = document.getElementById('score-value') as HTMLElement;
const scoreBest = document.getElementById('score-best') as HTMLElement;
const progressEl = document.getElementById('game-progress') as HTMLElement;
const progressFill = document.getElementById('progress-fill') as HTMLElement;
const btnRestart = document.getElementById('btn-restart') as HTMLButtonElement | null;
const btnSound = document.getElementById('btn-sound') as HTMLButtonElement | null;
const btnSoundLabel = document.getElementById('btn-sound-label');
const volInput = document.getElementById('volume') as HTMLInputElement | null;
const volVal = document.getElementById('volume-val');
const btnFullscreen = document.getElementById('btn-fullscreen') as HTMLButtonElement | null;
const btnShare = document.getElementById('btn-share') as HTMLButtonElement | null;

const audio = new Sfx();

/** state exposed for the automated QA harness */
const qaState = { slug, frames: 0, inputs: 0, score: '', fps: 60, ready: false };
(window as unknown as { __gameState: typeof qaState }).__gameState = qaState;

interface Active {
  stage: Stage;
  pointer: Pointer;
  keys: Keys;
  handle?: { destroy?: () => void };
  cleanups: (() => void)[];
}

let active: Active | null = null;
let mountToken = 0;
let hintTimer = 0;

function dismissHint() {
  if (hintEl.hidden) return;
  hintEl.classList.remove('is-visible');
  window.clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => {
    hintEl.hidden = true;
  }, 320);
}

function teardown() {
  window.clearTimeout(hintTimer);
  if (!active) return;
  try {
    active.handle?.destroy?.();
  } catch (err) {
    console.error('[game destroy error]', err);
  }
  for (const fn of active.cleanups) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
  active.pointer.destroy();
  active.keys.destroy();
  active.stage.destroy();
  active = null;
}

function updateSoundButton() {
  if (!btnSound) return;
  btnSound.classList.toggle('is-muted', audio.muted);
  btnSound.setAttribute('aria-pressed', String(!audio.muted));
  if (btnSoundLabel) btnSoundLabel.textContent = audio.muted ? 'Sound off' : 'Sound on';
}

function resetChrome() {
  ui.innerHTML = '';
  hintEl.hidden = true;
  hintEl.classList.remove('is-visible');
  scoreBadge.hidden = true;
  scoreLabel.textContent = '';
  scoreValue.textContent = '';
  scoreBest.hidden = true;
  progressEl.hidden = true;
  progressFill.style.width = '0%';
}

async function mountGame() {
  const token = ++mountToken;
  teardown();
  resetChrome();
  qaState.ready = false;
  loadingEl.hidden = false;
  loadingEl.innerHTML = '<span class="spinner" aria-hidden="true"></span> Loading game…';

  const loader = loaders[slug];
  if (!loader) {
    loadingEl.textContent = 'Game not found.';
    return;
  }
  let mod;
  try {
    mod = (await loader()).default;
  } catch (err) {
    console.error('[game load error]', err);
    loadingEl.textContent = 'Could not load this game.';
    return;
  }
  if (token !== mountToken) return;

  let frameCb: (dt: number, t: number) => void = () => {};
  const cleanups: (() => void)[] = [];

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const feel = new Feel({ reducedMotion });

  const stage = new Stage(canvas, stageWrap, {
    onFrame: (dt, t) => {
      qaState.frames++;
      feel.setViewport(stage.width, stage.height);
      feel.tick(dt);
      const ctx = stage.ctx;
      ctx.save();
      ctx.translate(feel.shakeX, feel.shakeY);
      frameCb(dt * feel.timeScale, t);
      ctx.restore();
      feel.drawFlash(ctx, stage.width, stage.height);
    },
  });
  const pointer = new Pointer(canvas);
  const keys = new Keys();

  // count any input for QA + unlock audio + dismiss hint
  const markInput = () => {
    qaState.inputs++;
    audio.unlock();
    dismissHint();
  };
  canvas.addEventListener('pointerdown', markInput, true);
  window.addEventListener('keydown', markInput, true);
  cleanups.push(() => {
    canvas.removeEventListener('pointerdown', markInput, true);
    window.removeEventListener('keydown', markInput, true);
  });

  const api: GameApi = {
    canvas,
    ctx: stage.ctx,
    ui,
    stage,
    pointer,
    keys,
    audio,
    feel,
    storage: store,
    palette: () => palette(accent),
    reducedMotion,
    accent,
    onFrame: (cb) => {
      frameCb = cb;
    },
    onCleanup: (fn) => {
      cleanups.push(fn);
    },
    hint: (text: string) => {
      hintEl.textContent = text;
      hintEl.hidden = false;
      window.requestAnimationFrame(() => hintEl.classList.add('is-visible'));
    },
    setScore: (label, value, best) => {
      scoreBadge.hidden = false;
      scoreLabel.textContent = label;
      scoreValue.textContent = String(value);
      qaState.score = String(value);
      if (best !== undefined) {
        scoreBest.hidden = false;
        scoreBest.textContent = `Best: ${best}`;
      } else {
        scoreBest.hidden = true;
      }
    },
    setProgress: (ratio) => {
      if (ratio === null) {
        progressEl.hidden = true;
        return;
      }
      progressEl.hidden = false;
      progressFill.style.width = `${Math.round(clamp(ratio, 0, 1) * 100)}%`;
    },
  };

  active = { stage, pointer, keys, cleanups };

  try {
    const handle = mod.mount(api);
    if (handle) active.handle = handle;
    loadingEl.hidden = true;
    qaState.ready = true;
    stage.start();
  } catch (err) {
    console.error('[game mount error]', err);
    loadingEl.textContent = 'Could not start this game.';
  }
}

/* ------------------------------ toolbar -------------------------------- */
btnRestart?.addEventListener('click', () => {
  void mountGame();
});

btnSound?.addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  updateSoundButton();
  if (!audio.muted) {
    audio.unlock();
    audio.play('click');
  }
});
updateSoundButton();

function syncVolumeUi() {
  const pct = Math.round(audio.volume * 100);
  if (volInput) {
    volInput.value = String(pct);
    volInput.style.setProperty('--vol-fill', `${pct}%`);
  }
  if (volVal) volVal.textContent = String(pct);
}

volInput?.addEventListener('input', () => {
  audio.setVolume(clamp(Number(volInput.value) / 100, 0, 1));
  syncVolumeUi();
  audio.unlock();
});
syncVolumeUi();

btnFullscreen?.addEventListener('click', () => {
  const el = stageWrap.parentElement || stageWrap;
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  else void el.requestFullscreen?.().catch(() => undefined);
});

btnShare?.addEventListener('click', async () => {
  const url = window.location.href;
  const title = document.title;
  const shareData = { title, text: `Play ${title} free in your browser`, url };
  try {
    if (navigator.share) {
      await navigator.share(shareData);
    } else {
      await navigator.clipboard.writeText(url);
      btnShare.textContent = 'Link copied!';
      window.setTimeout(() => { btnShare.innerHTML = '<span class="ico-share"></span> Share'; }, 1500);
    }
  } catch {
    /* user cancelled share sheet */
  }
});

/* keep fps mirrored for QA */
window.setInterval(() => {
  if (active) qaState.fps = active.stage.fps;
}, 250);

void mountGame();

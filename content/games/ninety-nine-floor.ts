import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'ninety-nine-floor',
  title: '99 Floors Down',
  category: 'classic',
  accent: '#30d158',
  glyph: 'arrow',
  tagline: 'Hop platform to platform as the shaft scrolls up — how many floors can you drop?',
  description: 'Guide a tiny explorer down a scrolling shaft, hopping platforms and dodging spikes. Play 99 Floors Down free in your browser, no download, phone friendly.',
  controls: 'Arrow keys, A / D or drag to move',
  mode: 'score',
  inspiredBy: 'Classic fall-down arcade platformers',
  howTo: [
    'Move with ArrowLeft / ArrowRight, A / D, or by dragging your finger left and right.',
    'Walk off a platform edge to drop onto the next one — the whole shaft scrolls up under you.',
    'Avoid spiked platforms and spinning saws, and never let the ceiling crusher catch you.',
    'Every floor you descend adds to your depth score, and the shaft speeds up as you go.',
  ],
  tips: [
    'Keep moving: standing still lets a rising platform carry you straight into the ceiling.',
    'Cracked platforms crumble a moment after you land, so step off before they break.',
    'Falling fast is safe — the camera follows you down, and only landed depth counts.',
  ],
  faq: [
    {
      q: 'Is 99 Floors Down free to play?',
      a: 'Yes. 99 Floors Down is completely free, runs in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'Can I play 99 Floors Down on my phone?',
      a: 'Yes. Drag your finger left or right anywhere on the playfield to steer the explorer, or tap the left and right side of the shaft. The shaft fits any screen shape.',
    },
    {
      q: 'How is my depth score counted?',
      a: 'The camera descends as platforms scroll up. Every 16% of a screen height you travel down counts as one floor, and your best depth is saved in this browser.',
    },
  ],
  products: ['bouncy-balls'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'keys', keys: ['ArrowRight'] },
  clip: {
    duration: 16,
    hook: 'Down, down, down…',
    steps: [
      { at: 1.4, type: 'key', key: 'ArrowRight', dur: 0.55 },
      { at: 3.2, type: 'key', key: 'ArrowLeft', dur: 0.5 },
      { at: 5.0, type: 'key', key: 'ArrowRight', dur: 0.9 },
      { at: 7.4, type: 'key', key: 'ArrowLeft', dur: 0.7 },
      { at: 9.6, type: 'key', key: 'ArrowRight', dur: 1.1 },
      { at: 12.2, type: 'key', key: 'ArrowLeft', dur: 0.6 },
      { at: 13.8, type: 'key', key: 'ArrowRight', dur: 0.8 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 4, text: 'Watch the spikes!' },
      { at: 10, text: 'How deep can you go?' },
    ],
  },
  keywords: ['99 floors game', 'fall down game', 'platform drop game', 'endless falling game'],
};

export default meta;

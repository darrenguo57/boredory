import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'slingshot-smash',
  title: 'Slingshot Smash',
  category: 'classic',
  accent: '#ff453a',
  glyph: 'target',
  tagline: 'Pull back, release, and topple the whole tower — pop every green target to clear.',
  description: 'Drag back the slingshot, launch the ball and topple block towers to pop every green target. Free in your browser, no download, works on phone.',
  controls: 'Drag back from the left side to aim, release to launch',
  mode: 'levels',
  inspiredBy: 'Classic slingshot physics games',
  howTo: [
    'Press anywhere on the left side of the screen, then drag back to stretch the slingshot band.',
    'Use the dotted arc to aim, then release to launch the ball toward the block tower.',
    'Smash the blocks and pop every round green target to clear the level.',
    'You get a limited number of balls — when they run out, tap to retry the level.',
  ],
  tips: [
    'Aim low at the base of the tower: toppling blocks crush targets without spending another ball.',
    'Stone blocks soak up hits, so knock out the wooden supports first and let gravity do the rest.',
    'Only a long pull gives full power — short taps drop the ball harmlessly on the grass.',
  ],
  faq: [
    {
      q: 'Is Slingshot Smash free to play?',
      a: 'Yes. Slingshot Smash is completely free, runs in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'How do I aim the slingshot on my phone?',
      a: 'Touch the left side of the screen near the slingshot, drag backwards to stretch the band and lift your finger to launch. The dotted arc shows where the ball will fly.',
    },
    {
      q: 'Why does a block sometimes not break?',
      a: 'Wooden and ice blocks break from a solid hit, while stone blocks need a harder or second impact. Pigs pop when a fast ball or a falling block hits them.',
    },
  ],
  products: ['bouncy-balls'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.2, y: 0.68, toX: 0.06, toY: 0.8 },
  clip: {
    duration: 16,
    hook: 'Pull… and release!',
    steps: [
      { at: 1.4, type: 'drag', x: 0.2, y: 0.68, toX: 0.06, toY: 0.8, dur: 0.6 },
      { at: 4.6, type: 'drag', x: 0.2, y: 0.68, toX: 0.05, toY: 0.74, dur: 0.6 },
      { at: 7.6, type: 'drag', x: 0.2, y: 0.68, toX: 0.08, toY: 0.86, dur: 0.6 },
      { at: 10.6, type: 'drag', x: 0.2, y: 0.68, toX: 0.06, toY: 0.8, dur: 0.6 },
      { at: 13.4, type: 'drag', x: 0.2, y: 0.68, toX: 0.05, toY: 0.78, dur: 0.6 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 2.4, text: 'Timber! 🪵' },
      { at: 8, text: 'Pop the pigs 🐷' },
    ],
  },
  keywords: ['slingshot game', 'angry birds style game', 'physics slingshot game', 'block smash game'],
};

export default meta;

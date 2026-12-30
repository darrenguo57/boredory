import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'stress-ball',
  title: 'Squishy Stress Ball',
  category: 'fidget',
  accent: '#ff6b9d',
  glyph: 'smile',
  tagline: 'Squeeze a squishy little stress buddy — hold to squish, release for a wobbly boing.',
  description: 'Squeeze a cute squishy stress ball and watch it wobble back. Hold and release for a bouncy boing. Free browser fidget game, no download.',
  controls: 'Press, hold and release to squeeze',
  mode: 'relax',
  inspiredBy: 'Foam squishy stress toys',
  howTo: [
    'Press and hold anywhere to squeeze the ball; where you press sets the squash direction.',
    'Keep holding to squish harder — the ball flattens, bulges sideways and its face squints.',
    'Drag while holding to roll the squeeze around and squish it from a new angle.',
    'Release for a bouncy boing and a wobbly rebound. Each full squeeze adds to your count.',
  ],
  tips: [
    'Hold for about a second for the deepest squish and the biggest boing.',
    'Start your press to the left or right of the ball to squish it sideways.',
    'Quick taps barely register — commit to the squeeze, then let go for the wobble.',
  ],
  faq: [
    { q: 'Is Squishy Stress Ball free to play?', a: 'Yes. Squishy Stress Ball is free, runs in your browser and needs no download, sign-up or account.' },
    { q: 'Can I squeeze the stress ball on my phone?', a: 'Yes. Touch and hold anywhere on the canvas — press right on the ball or to one side of it to choose the squeeze direction, then lift your finger for the boing.' },
    { q: 'Does Squishy Stress Ball save my progress?', a: 'Your best squeeze count is kept in your browser, so you can close the tab and come back later to beat it.' },
  ],
  products: ['stress-ball-set', 'fidget-cube'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'press', x: 0.5, y: 0.5 },
  clip: {
    duration: 18,
    hook: 'Squish it. Hear the boing.',
    steps: [
      { at: 1.5, type: 'drag', x: 0.5, y: 0.47, toX: 0.5, toY: 0.43, dur: 1.3 },
      { at: 4.2, type: 'drag', x: 0.47, y: 0.5, toX: 0.35, toY: 0.5, dur: 1.2 },
      { at: 6.6, type: 'drag', x: 0.53, y: 0.5, toX: 0.65, toY: 0.5, dur: 1.2 },
      { at: 9.2, type: 'drag', x: 0.5, y: 0.52, toX: 0.5, toY: 0.72, dur: 1.4 },
      { at: 12.4, type: 'click', x: 0.5, y: 0.5 },
      { at: 13.2, type: 'click', x: 0.5, y: 0.5 },
      { at: 14.2, type: 'drag', x: 0.52, y: 0.48, toX: 0.6, toY: 0.42, dur: 1.5 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.5, text: 'Squeeze and hold…' },
      { at: 4.6, text: 'Boing! Feel that bounce' },
      { at: 11, text: 'How many squeezes can you do?' },
    ],
  },
  keywords: ['stress ball game', 'squishy ball online', 'squeeze toy game', 'relaxing squishy'],
};

export default meta;

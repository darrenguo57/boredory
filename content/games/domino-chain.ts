import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'domino-chain',
  title: 'Domino Chain',
  category: 'physics',
  accent: '#ffd60a',
  glyph: 'domino',
  tagline: 'Push one wooden tile and watch twenty clatter down the line.',
  description: 'Push the first domino and watch a whole row topple with rising wooden clacks. Drag to add more tiles. Free browser game, no download, phone friendly.',
  controls: 'Click anywhere to push · drag to add dominoes',
  mode: 'relax',
  howTo: [
    'Click anywhere (or press Space) to push the first domino and start the chain reaction.',
    'Every tile knocks the next one over faster and with a slightly higher clack — listen for the roll.',
    'Drag on the empty floor to drop a new domino into the nearest slot and make the chain longer.',
    'When the cascade ends the row resets by itself, or tap the Reset chip in the top-right corner.',
  ],
  tips: [
    'Watch the last domino — it falls flat while the others lean on their neighbour.',
    'Tiles are spaced like a real domino run, so a longer chain gives you a longer clatter.',
    'Crank up the volume: each tile has its own rising pitch, turning the fall into a tiny xylophone.',
  ],
  faq: [
    { q: 'Is Domino Chain free to play?', a: 'Yes. Domino Chain is a free physics toy that runs right in your browser with no download, sign-up or account.' },
    { q: 'Can I add more dominoes?', a: 'Yes. Drag anywhere on the empty floor to insert a new domino into the nearest slot. The row re-spaces itself automatically.' },
    { q: 'Does Domino Chain work on a phone?', a: 'Yes. Tap anywhere to push the first tile, or drag with your finger to add dominoes. The whole row resizes to fit your screen.' },
  ],
  products: ['domino-set'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.2, y: 0.62, times: 1 },
  clip: {
    duration: 18,
    hook: 'One push, twenty clacks',
    steps: [
      { at: 1.2, type: 'click', x: 0.2, y: 0.62 },
      { at: 5.2, type: 'drag', x: 0.55, y: 0.6, toX: 0.72, toY: 0.62, dur: 0.6 },
      { at: 6.6, type: 'drag', x: 0.3, y: 0.6, toX: 0.4, toY: 0.62, dur: 0.5 },
      { at: 8, type: 'click', x: 0.5, y: 0.6 },
      { at: 12.5, type: 'key', key: 'Space' },
      { at: 15.5, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 2.2, text: 'Wait for the chain…' },
      { at: 8, text: 'Longer chain, longer clatter' },
    ],
  },
  keywords: ['domino game online', 'falling dominoes', 'domino chain reaction', 'stress relief physics toy'],
};

export default meta;

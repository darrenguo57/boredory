import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'bouncy-balls',
  title: 'Bouncy Balls',
  category: 'physics',
  accent: '#ff9f0a',
  glyph: 'ball',
  tagline: 'Tap to drop colorful bouncy balls and fill the screen with ricochets.',
  description: 'Drop colorful bouncy balls and watch them ricochet off walls and each other. Throw them, pile up to 40. Free browser toy, no download, phone friendly.',
  controls: 'Click to drop · Drag a ball to throw',
  mode: 'relax',
  howTo: [
    'Click or tap anywhere to drop a colorful bouncy ball that falls and bounces.',
    'Press on a ball (or straight after dropping one) and drag to throw it across the screen.',
    'Balls bounce off the walls and collide with each other — pile up to 40 on screen.',
    'Tap the Clear chip in the corner to pop every ball, or drop one more to replace the oldest.',
  ],
  tips: [
    'Drag a ball down into the floor and flick it upward for a fast ricochet.',
    'Drop balls in the same spot until they squirt out sideways.',
    'Watch the small fast balls — they steal energy from the big slow ones.',
  ],
  faq: [
    { q: 'Is Bouncy Balls free to play?', a: 'Yes. Bouncy Balls is a free browser physics toy with no download, sign-up or account required.' },
    { q: 'Can I play Bouncy Balls on my phone?', a: 'Yes. Tap anywhere to drop a ball and drag any ball to throw it. The playfield resizes to fit your screen.' },
    { q: 'How many balls can I drop in Bouncy Balls?', a: 'Up to 40 balls at once. The 41st drop pops the oldest ball, and your record for the most balls on screen is saved in your browser.' },
  ],
  products: ['bouncy-balls'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.35, times: 3 },
  clip: {
    duration: 18,
    hook: 'Drop. Bounce. Repeat.',
    steps: [
      { at: 1.2, type: 'click', x: 0.5, y: 0.3 },
      { at: 2.0, type: 'click', x: 0.38, y: 0.25 },
      { at: 2.8, type: 'click', x: 0.62, y: 0.25 },
      { at: 4.2, type: 'drag', x: 0.45, y: 0.3, toX: 0.72, toY: 0.72, dur: 0.45 },
      { at: 5.4, type: 'click', x: 0.5, y: 0.3 },
      { at: 6.2, type: 'click', x: 0.42, y: 0.32 },
      { at: 7.0, type: 'click', x: 0.58, y: 0.3 },
      { at: 7.8, type: 'click', x: 0.5, y: 0.26 },
      { at: 8.6, type: 'click', x: 0.46, y: 0.28 },
      { at: 9.4, type: 'click', x: 0.54, y: 0.3 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.2, text: 'Tap to drop a ball' },
      { at: 4.2, text: 'Drag to throw it!' },
      { at: 8, text: 'How many can you pile up?' },
    ],
  },
  keywords: ['bouncy balls game', 'drop bouncing balls', 'rubber ball physics toy', 'bouncing balls online'],
};

export default meta;

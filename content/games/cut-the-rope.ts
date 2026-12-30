import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'cut-the-rope',
  title: 'Candy Rope',
  category: 'classic',
  accent: '#ff375f',
  glyph: 'target',
  tagline: 'Snip the ropes, swing the candy and drop it into a hungry little monster’s mouth.',
  description: 'Cut the ropes so the candy falls into the monster’s mouth in this free physics puzzle. 6 levels, instant browser play, works on phone and desktop.',
  controls: 'Drag to cut the rope',
  mode: 'levels',
  inspiredBy: 'Classic cut-the-rope physics puzzles',
  howTo: [
    'Drag your finger or mouse across a rope to slice it — the candy swings or drops as soon as it is free.',
    'Read the angle of the swing: cut the right rope at the right moment so the candy arcs toward the monster.',
    'Collect the little stars on the way down for a higher star rating on each level.',
    'Land the candy inside the monster’s open mouth to clear the level and unlock the next one.',
  ],
  tips: [
    'When two ropes hold the candy, cut the shorter side first — it starts a wider pendulum swing.',
    'You can cut a rope mid-swing: wait until the candy is moving toward the mouth, then snip.',
    'If the candy lands on the floor, tap anywhere to retry the same level instantly.',
  ],
  faq: [
    { q: 'Is Candy Rope free to play?', a: 'Yes. Candy Rope is 100% free, runs in your browser and needs no download, account or sign-up.' },
    { q: 'How many levels does Candy Rope have?', a: 'There are 6 hand-made levels. Each one adds extra ropes, steeper swings or trickier mouth positions, and your progress is saved in your browser.' },
    { q: 'Can I play Candy Rope on a phone?', a: 'Yes. Drag one finger across the rope to cut it. The level layout rescales to fit small portrait screens as well as desktops.' },
  ],
  products: ['jigsaw-puzzle'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.38, y: 0.28, toX: 0.62, toY: 0.28 },
  clip: {
    duration: 16,
    hook: 'One snip…',
    steps: [
      { at: 1.5, type: 'drag', x: 0.38, y: 0.28, toX: 0.62, toY: 0.28, dur: 0.5 },
      { at: 5, type: 'click', x: 0.5, y: 0.5 },
      { at: 6.5, type: 'drag', x: 0.36, y: 0.26, toX: 0.62, toY: 0.26, dur: 0.5 },
      { at: 9, type: 'click', x: 0.5, y: 0.5 },
      { at: 10.5, type: 'drag', x: 0.2, y: 0.28, toX: 0.4, toY: 0.3, dur: 0.5 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 2, text: 'Snip…' },
      { at: 4, text: 'Wait for it…' },
      { at: 11, text: 'So satisfying' },
    ],
  },
  keywords: ['cut the rope game', 'candy rope puzzle', 'free physics puzzle online'],
};

export default meta;

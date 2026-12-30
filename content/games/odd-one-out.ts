import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'odd-one-out',
  title: 'Odd One Out',
  category: 'puzzle',
  accent: '#bf5af2',
  glyph: 'grid',
  tagline: 'One tile is not like the others — tap it fast before the clock runs out.',
  description: 'Spot the one tile that looks slightly different among identical flowers. Tap it before the 45-second timer ends. Free, no download, browser and phone.',
  controls: 'Click or tap the odd tile',
  mode: 'score',
  inspiredBy: 'Spot-the-difference brain tests',
  howTo: [
    'A grid of matching flower tiles appears with exactly one tile subtly changed — rotated, tinted or trimmed.',
    'Click or tap the odd tile to score points, build a combo and jump to a bigger, trickier grid.',
    'A wrong tap costs 3 seconds, so take a breath and compare tile by tile before you commit.',
    'Keep finding tiles for 45 seconds and try to beat your best score.',
  ],
  tips: [
    'Scan the grid in rows and compare each tile against its neighbour — the missing leaf or tilted petal pops out.',
    'Watch the leaves and the tiny dot on the top petal: rotation and trimmed-petal differences show up there first.',
    'Once you build a combo every correct tap is worth more, so accuracy beats panic tapping.',
  ],
  faq: [
    { q: 'Is Odd One Out free to play?', a: 'Yes. Odd One Out is completely free, runs in your browser and needs no download, account or sign-up.' },
    { q: 'Can I play Odd One Out on my phone?', a: 'Yes. Tap the tile that looks different. The grid resizes to your screen and every round gets a little harder.' },
    { q: 'How does the difficulty increase?', a: 'The grid grows from 3×3 up to 6×6 while the difference becomes subtler — smaller rotations, softer colour shifts and trimmed petals.' },
  ],
  products: ['jigsaw-puzzle'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 18,
    hook: 'One of these is not like the others…',
    steps: [
      { at: 1.6, type: 'click', x: 0.5, y: 0.5 },
      { at: 3.4, type: 'click', x: 0.3862, y: 0.564 },
      { at: 5.2, type: 'click', x: 0.6138, y: 0.436 },
      { at: 7.2, type: 'click', x: 0.864, y: 0.6024 },
      { at: 9.4, type: 'click', x: 0.136, y: 0.2953 },
      { at: 11.6, type: 'click', x: 0.8792, y: 0.372 },
      { at: 13.6, type: 'click', x: 0.2725, y: 0.2867 },
      { at: 15.8, type: 'click', x: 0.5, y: 0.5 },
    ],
    captions: [
      { at: 0, text: 'Can you spot it?' },
      { at: 1.5, text: 'Combo x2!' },
      { at: 7, text: 'Bigger grid…' },
      { at: 13, text: 'Trust your eyes' },
    ],
  },
  keywords: ['odd one out game', 'spot the difference brain test', 'find the different tile', 'brain puzzle online'],
};

export default meta;

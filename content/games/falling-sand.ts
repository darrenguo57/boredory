import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'falling-sand',
  title: 'Falling Sand Box',
  category: 'physics',
  accent: '#e0a458',
  glyph: 'sand',
  tagline: 'Pour sand, splash water and set fire to wood — a tiny pixel physics box.',
  description: 'Pour falling sand, splash water and set wood alight in a pixel physics sandbox. Drag to paint elements, erase and reset. Free, no download, phone ready.',
  controls: 'Drag to pour · pick a tool chip',
  mode: 'relax',
  howTo: [
    'Drag anywhere in the box to pour the selected element — Sand is selected at the start.',
    'Switch tools with the chips at the top: Sand, Water, Fire and Erase (Clear wipes the box).',
    'Sand piles up, water spreads and fills gaps, and Fire climbs and burns wooden blocks.',
    'Keep pouring to build dunes, dam the pool or melt the wooden crate — there is no way to lose.',
  ],
  tips: [
    'Drop water onto the sand dune to watch it carve channels down to the stone floor.',
    'Hold Fire against the wooden crate and it smoulders, burns away and leaves rising embers.',
    'Use Erase as a chisel to dig tunnels or open a gap in the stone basin wall.',
  ],
  faq: [
    { q: 'Is Falling Sand Box free?', a: 'Yes. Falling Sand Box is a free, original falling-sand toy that runs entirely in your browser — no download or account needed.' },
    { q: 'Can I play it on my phone?', a: 'Yes. Drag one finger to pour the selected element and tap the tool chips at the top of the box. The grid adapts to portrait and landscape screens.' },
    { q: 'Does fire burn everything?', a: 'Fire spreads through wooden blocks, fades out on its own and is instantly put out by water. Stone and sand are fireproof.' },
  ],
  products: ['kinetic-sand'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.3, y: 0.35, toX: 0.7, toY: 0.35 },
  clip: {
    duration: 18,
    hook: 'A whole beach in a box',
    steps: [
      { at: 1.5, type: 'drag', x: 0.3, y: 0.2, toX: 0.7, toY: 0.2, dur: 1.2 },
      { at: 4.5, type: 'click', x: 0.42, y: 0.3 },
      { at: 5.5, type: 'drag', x: 0.35, y: 0.4, toX: 0.65, toY: 0.4, dur: 1.1 },
      { at: 8, type: 'click', x: 0.6, y: 0.35 },
      { at: 9, type: 'drag', x: 0.5, y: 0.25, toX: 0.72, toY: 0.45, dur: 1.0 },
      { at: 12, type: 'click', x: 0.4, y: 0.28 },
      { at: 13, type: 'drag', x: 0.3, y: 0.5, toX: 0.6, toY: 0.5, dur: 1.2 },
      { at: 16, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Pour it…' },
      { at: 6, text: 'Piles up like real sand' },
      { at: 12, text: 'So satisfying' },
    ],
  },
  keywords: ['falling sand game', 'sandbox physics toy', 'pixel sand simulator', 'stress relief sand game'],
};

export default meta;

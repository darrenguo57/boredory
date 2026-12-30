import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'paint-pour',
  title: 'Fluid Pour',
  category: 'satisfying',
  accent: '#ff375f',
  glyph: 'palette',
  tagline: 'Pick a color, pour a glossy drip, drag a ribbon and watch the paint swirl and blend.',
  description: 'Pour glossy, marbled paint on a blank canvas: click to drip, drag to swirl colorful ribbons. Free fluid-art toy, no download, works on phone.',
  controls: 'Click to drip, drag to pour',
  mode: 'relax',
  inspiredBy: 'Acrylic pour painting',
  howTo: [
    'Pick a paint color from the glossy swatches along the top of the canvas.',
    'Click or tap anywhere on the canvas to pour a wet blob that spreads and blends.',
    'Press and drag to pull the paint into a shiny ribbon that follows your pointer.',
    'Layer colors over each other for marbled swirls, then hit Clear for a fresh canvas.',
  ],
  tips: [
    'Drag slowly for thick, glossy ribbons and quickly for streaky, marbled sweeps.',
    'Pour a light color over a wet dark blob and watch the two melt together as they spread.',
    'Turn the sound on: every drip and swirl gets a soft, bubbly pitch.',
  ],
  faq: [
    { q: 'Is Fluid Pour free to play?', a: 'Yes. Fluid Pour is free to play, runs right in your browser and needs no download, account or sign-up.' },
    { q: 'Can I play Fluid Pour on my phone?', a: 'Yes. Tap to pour a drip or drag a finger across the canvas to swirl paint. The canvas and color palette resize to fit your screen.' },
    { q: 'How do I clear my painting?', a: 'Your painting stays on the canvas while you play. Tap the Clear chip in the top-right corner to wipe the canvas and start a new pour.' },
  ],
  products: ['acrylic-pour-kit'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.3, y: 0.4, toX: 0.7, toY: 0.55 },
  clip: {
    duration: 18,
    hook: 'Pick a color. Pour. Swirl.',
    steps: [
      { at: 1.0, type: 'click', x: 0.094, y: 0.06 },
      { at: 2.0, type: 'click', x: 0.5, y: 0.42 },
      { at: 3.2, type: 'drag', x: 0.28, y: 0.36, toX: 0.72, toY: 0.6, dur: 1.3 },
      { at: 5.2, type: 'click', x: 0.214, y: 0.06 },
      { at: 6.2, type: 'drag', x: 0.66, y: 0.3, toX: 0.3, toY: 0.7, dur: 1.2 },
      { at: 8.2, type: 'click', x: 0.335, y: 0.06 },
      { at: 9.2, type: 'drag', x: 0.24, y: 0.62, toX: 0.78, toY: 0.42, dur: 1.3 },
      { at: 11.4, type: 'click', x: 0.576, y: 0.06 },
      { at: 12.4, type: 'click', x: 0.42, y: 0.5 },
      { at: 13.6, type: 'drag', x: 0.58, y: 0.72, toX: 0.36, toY: 0.5, dur: 1.0 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 2, text: 'Pour a glossy drip' },
      { at: 6.2, text: 'Drag to swirl' },
      { at: 12.4, text: 'Mix & marble' },
    ],
  },
  keywords: ['paint pouring game', 'fluid art online', 'acrylic pour simulator', 'satisfying paint game'],
};

export default meta;

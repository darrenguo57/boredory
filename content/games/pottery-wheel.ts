import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'pottery-wheel',
  title: 'Pottery Wheel',
  category: 'satisfying',
  accent: '#c98a5a',
  glyph: 'pot',
  tagline: 'Coax spinning clay into a vase, bowl or bottle — match the dashed outline, then glaze it.',
  description: 'Shape wet clay on a spinning pottery wheel: drag up, down and sideways to match the dashed silhouette, then pick a glaze. Free, no download, phone-ready.',
  controls: 'Drag up/down for height, left/right to curve',
  mode: 'relax',
  inspiredBy: 'Pottery wheel ASMR',
  howTo: [
    'Drag up or down on the clay to pull it taller and narrower, or squash it shorter and wider.',
    'While holding, drag left or right to bulge the belly out or pinch the clay into a curve.',
    'Line the clay up with the dashed goal silhouette until the match meter reaches 92%.',
    'When it glazes, tap a glaze swatch to recolor it, then press Next shape for a new goal.',
  ],
  tips: [
    'The wheel keeps spinning, so shape in small bursts and watch the match meter react.',
    'Height matters most: get the top of the clay level with the dashed outline before curving it.',
    'Stuck? Tap Reset in the top-left corner to start the current shape over from a fresh mound.',
  ],
  faq: [
    { q: 'Is Pottery Wheel free to play?', a: 'Yes. Pottery Wheel is completely free, runs right in your browser and needs no download, account or sign-up.' },
    { q: 'Can I play Pottery Wheel on my phone?', a: 'Yes. Drag a finger up, down or sideways on the clay to shape it. The wheel, clay and target outline scale to fit any screen.' },
    { q: 'How do I glaze my pot?', a: 'Bring the match meter to 92% or more and release. The clay glazes automatically, then you can tap a glaze swatch to recolor it and hit Next shape for a new goal.' },
  ],
  products: ['pottery-kit', 'kinetic-sand'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.5, y: 0.62, toX: 0.5, toY: 0.32 },
  clip: {
    duration: 18,
    hook: 'Spin it, pull it, glaze it',
    steps: [
      { at: 1.2, type: 'drag', x: 0.5, y: 0.62, toX: 0.5, toY: 0.413, dur: 0.8 },
      { at: 3.2, type: 'drag', x: 0.4, y: 0.6, toX: 0.615, toY: 0.6, dur: 0.8 },
      { at: 6.0, type: 'click', x: 0.419, y: 0.935 },
      { at: 7.5, type: 'click', x: 0.5, y: 0.935 },
      { at: 9.0, type: 'click', x: 0.5, y: 0.973 },
      { at: 10.6, type: 'drag', x: 0.5, y: 0.6, toX: 0.5, toY: 0.639, dur: 0.6 },
      { at: 12.4, type: 'drag', x: 0.45, y: 0.66, toX: 0.545, toY: 0.66, dur: 0.7 },
      { at: 14.6, type: 'click', x: 0.339, y: 0.935 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.2, text: 'Pull the clay tall' },
      { at: 3.2, text: 'Curve the belly…' },
      { at: 6.0, text: 'Pick a glaze ✨' },
      { at: 10.6, text: 'Next shape: bowl' },
    ],
  },
  keywords: ['pottery wheel game', 'pottery game online', 'clay shaping game', 'virtual pottery', 'satisfying clay game'],
};

export default meta;

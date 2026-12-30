import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'slime-stretch',
  title: 'Stretchy Slime',
  category: 'fidget',
  accent: '#4ade80',
  glyph: 'drop',
  tagline: 'Grab the glossy slime, pull it into a taffy strand and let it snap back with a boing.',
  description: 'Stretch a glossy blob of slime into a long saggy strand, watch drips fall, then let it snap back with a boing. Free browser fidget, no download.',
  controls: 'Drag from the slime to stretch',
  mode: 'relax',
  inspiredBy: 'Glossy taffy slime',
  howTo: [
    'Press on the glossy slime blob and drag away to pull out a stretchy taffy strand.',
    'Pull far and the strand sags, thins out and starts dropping little slime drips.',
    'Release to let it snap back with an elastic boing — the longer the pull, the bigger the bounce.',
    'Every pull is measured in centimetres, and your longest stretch is saved as your best.',
  ],
  tips: [
    'Pull diagonally or straight up for the longest stretch before your pointer runs out of room.',
    'Hold near the end of a long pull and drips will start falling from the sagging middle.',
    'On a phone, pull from the slime up toward a top corner for maximum length.',
  ],
  faq: [
    { q: 'Is Stretchy Slime free to play?', a: 'Yes. Stretchy Slime is completely free, runs in your browser and needs no download, account or sign-up.' },
    { q: 'Can I stretch the slime on a phone?', a: 'Yes. Touch the slime blob, drag your finger across the screen to pull the strand and lift to snap it back. The blob rescales to fit any screen.' },
    { q: 'How is my longest stretch measured?', a: 'Every pull is converted into centimetres based on the size of the slime blob, and your best longest stretch is saved in your browser between visits.' },
  ],
  products: ['slime-kit', 'kinetic-sand'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.5, y: 0.5, toX: 0.8, toY: 0.3 },
  clip: {
    duration: 18,
    hook: 'Pull the slime… then let it go',
    steps: [
      { at: 1.5, type: 'drag', x: 0.5, y: 0.52, toX: 0.78, toY: 0.28, dur: 1.1 },
      { at: 4.2, type: 'drag', x: 0.5, y: 0.54, toX: 0.2, toY: 0.3, dur: 1.2 },
      { at: 6.8, type: 'drag', x: 0.5, y: 0.52, toX: 0.82, toY: 0.62, dur: 1.4 },
      { at: 9.6, type: 'drag', x: 0.5, y: 0.54, toX: 0.5, toY: 0.14, dur: 1.4 },
      { at: 12.4, type: 'drag', x: 0.5, y: 0.54, toX: 0.16, toY: 0.2, dur: 1.2 },
      { at: 15.0, type: 'drag', x: 0.5, y: 0.54, toX: 0.5, toY: 0.9, dur: 1.2 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.5, text: 'Grab the slime and pull' },
      { at: 6.8, text: 'Stretch it thin…' },
      { at: 9.6, text: 'Sproing! It snaps right back' },
    ],
  },
  keywords: ['slime game online', 'stretchy slime game', 'virtual slime', 'relaxing slime fidget'],
};

export default meta;

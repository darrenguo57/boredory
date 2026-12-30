import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'hydraulic-press',
  title: 'Hydraulic Press',
  category: 'satisfying',
  accent: '#f97316',
  glyph: 'cube',
  tagline: 'Drop the piston on watermelons, soda cans and toy cars — crunch, splat, repeat.',
  description:
    'Crush a watermelon, soda can, toy car or metal block with a hydraulic press. Free browser stress-relief game — no download, works on phone.',
  controls: 'Tap or hold anywhere to press',
  mode: 'relax',
  inspiredBy: 'Hydraulic press crushing videos',
  howTo: [
    'Tap or hold anywhere on the scene — or press Space — to drop the heavy steel piston onto whatever is on the bed.',
    'Watch the item squash flat, crack and burst into juice, shards or sparks while the whole frame shakes.',
    'Each crush counts on the badge; the next item slides in automatically, or pick one from the chips at the bottom.',
    'Keep holding to chain crushes back to back and chase your best streak saved on this device.',
  ],
  tips: [
    'Hold your finger or mouse down instead of tapping: the next item gets pressed the moment it lands.',
    'Pick the metal block for sparks, the watermelon for the juiciest splat, the can for shards and the toy car for cracks.',
    'Turn the sound on — every item has its own crunch layered over the deep hydraulic thud.',
  ],
  faq: [
    {
      q: 'Is Hydraulic Press free to play?',
      a: 'Yes. Hydraulic Press is completely free, runs in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'How do I press the items?',
      a: 'Tap, click or hold anywhere on the canvas, or press the Space bar. The piston drops, the item squashes and bursts, and the next item slides in a moment later.',
    },
    {
      q: 'Can I choose what gets crushed?',
      a: 'Yes. Tap the four item chips along the bottom to pick a watermelon, soda can, toy car or metal block. It slides onto the bed for the next press.',
    },
  ],
  products: ['stress-ball-set', 'fidget-cube'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 2 },
  clip: {
    duration: 18,
    hook: 'Here it comes…',
    steps: [
      { at: 1.2, type: 'click', x: 0.5, y: 0.5 },
      { at: 4.2, type: 'click', x: 0.5, y: 0.5 },
      { at: 7.2, type: 'click', x: 0.5, y: 0.5 },
      { at: 10.2, type: 'click', x: 0.5, y: 0.5 },
      { at: 12.6, type: 'click', x: 0.5, y: 0.5 },
      { at: 14.6, type: 'click', x: 0.5, y: 0.5 },
      { at: 16.8, type: 'click', x: 0.5, y: 0.5 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 4.2, text: 'Splat.' },
      { at: 13.4, text: 'One more…' },
    ],
  },
  keywords: ['hydraulic press game', 'crushing game', 'smash things game', 'stress relief press game'],
};

export default meta;

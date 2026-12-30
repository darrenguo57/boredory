import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'soap-slicing',
  title: 'Soap Slicing',
  category: 'satisfying',
  accent: '#f472b6',
  glyph: 'sparkle',
  tagline: 'Drag the knife across layered soap and watch glossy curls shave off.',
  description:
    'Slice a colorful layered soap bar with a knife and watch each curl shave off. Oddly satisfying free browser game — no download, works on phone.',
  controls: 'Drag the knife across the soap',
  mode: 'relax',
  inspiredBy: 'Soap-cutting ASMR videos',
  howTo: [
    'Press and drag the knife sideways across the soap bar — it slices along the height where your pointer crosses.',
    'The slab above the cut peels off as a curling ribbon, leaving a fresh, shorter bar with its layers exposed.',
    'Make quick back-to-back cuts to build a combo, then slice the last thin layer to clear the whole bar.',
    'Each cleared bar saves your best time, and a brand new colour combo slides in for the next one.',
  ],
  tips: [
    'Thin cuts near the top give the prettiest curls — thick slabs curl less but clear the bar faster.',
    'Sweep all the way across the bar in one smooth drag; a half-hearted swipe leaves only a score line.',
    'Chain cuts within a second of each other to stack a combo counter while the ribbons are still falling.',
  ],
  faq: [
    {
      q: 'Is Soap Slicing free to play?',
      a: 'Yes. Soap Slicing is completely free, runs in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'How do I slice the soap?',
      a: 'Press and drag the knife across the bar from one side to the other. The cut happens at the height of your drag, and the soap above it curls away as a slice.',
    },
    {
      q: 'What happens when the bar is gone?',
      a: 'Your time for that bar is saved as your best, then a fresh bar in a new colour combination slides in so you can keep slicing without stopping.',
    },
  ],
  products: ['slime-kit', 'stress-ball-set'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.3, y: 0.5, toX: 0.7, toY: 0.5 },
  clip: {
    duration: 18,
    hook: 'Watch the first curl peel off…',
    steps: [
      { at: 1.4, type: 'drag', x: 0.16, y: 0.6, toX: 0.84, toY: 0.6, dur: 0.8 },
      { at: 2.9, type: 'drag', x: 0.84, y: 0.65, toX: 0.16, toY: 0.65, dur: 0.8 },
      { at: 4.4, type: 'drag', x: 0.16, y: 0.69, toX: 0.84, toY: 0.69, dur: 0.8 },
      { at: 5.9, type: 'drag', x: 0.84, y: 0.725, toX: 0.16, toY: 0.725, dur: 0.8 },
      { at: 8.9, type: 'drag', x: 0.16, y: 0.615, toX: 0.84, toY: 0.615, dur: 0.8 },
      { at: 10.2, type: 'drag', x: 0.84, y: 0.66, toX: 0.16, toY: 0.66, dur: 0.8 },
      { at: 11.5, type: 'drag', x: 0.16, y: 0.7, toX: 0.84, toY: 0.7, dur: 0.8 },
      { at: 12.8, type: 'drag', x: 0.84, y: 0.725, toX: 0.16, toY: 0.725, dur: 0.8 },
      { at: 15.4, type: 'drag', x: 0.16, y: 0.615, toX: 0.84, toY: 0.615, dur: 0.9 },
      { at: 16.8, type: 'click', x: 0.5, y: 0.6 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 6.4, text: 'Curls for days…' },
      { at: 13.4, text: 'Next bar, please ✨' },
    ],
  },
  keywords: ['soap slicing game', 'soap cutting asmr', 'slice soap online', 'satisfying cutting game'],
};

export default meta;

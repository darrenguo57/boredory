import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'car-wash',
  title: 'Car Wash',
  category: 'satisfying',
  accent: '#38bdf8',
  glyph: 'car',
  tagline: 'Blast the mud off a dirty car with a pressure spray and reveal the gloss.',
  description:
    'Spray mud off a dirty car with a pressure washer and reveal glossy paint. Free browser game — no download, works on phone and desktop.',
  controls: 'Drag to spray',
  mode: 'relax',
  inspiredBy: 'Power-washing ASMR videos',
  howTo: [
    'Press and drag across the muddy car to fire the pressure spray — or just hold still to keep blasting one spot.',
    'The mud disappears wherever the water jet lands, uncovering the glossy paint, glass and chrome underneath.',
    'Watch the Cleaned % climb and sweep over stubborn corners, bumpers and wheel arches to find the last specks.',
    'Reach 100% for a showroom shine, your finish time, and a new best saved on this device.',
  ],
  tips: [
    'Long horizontal sweeps from roof to sill clear a wide path faster than scrubbing in little circles.',
    'The timer starts on your first spray, so plan a route over the car before you pull the trigger.',
    'On a phone, use one thumb and keep the jet aimed toward the middle of the car — the nozzle follows your finger.',
  ],
  faq: [
    {
      q: 'Is Car Wash free to play?',
      a: 'Yes. Car Wash is completely free, runs in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'How do I clean the whole car faster?',
      a: 'Drag in long, overlapping sweeps instead of tapping. The jet cleans a circle around the pointer, so a steady drag covers far more area than stopping to spray one spot.',
    },
    {
      q: 'Does Car Wash work on a phone?',
      a: 'Yes. Touch and drag to spray — the car, the mud layer and the water jet all rescale to fit your screen, and the timer only starts when you begin spraying.',
    },
  ],
  products: ['water-gun', 'car-cleaning-kit'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.3, y: 0.45, toX: 0.7, toY: 0.5 },
  clip: {
    duration: 18,
    hook: 'Watch the mud melt away…',
    steps: [
      { at: 1.4, type: 'drag', x: 0.12, y: 0.46, toX: 0.88, toY: 0.46, dur: 1.0 },
      { at: 2.9, type: 'drag', x: 0.88, y: 0.5, toX: 0.12, toY: 0.5, dur: 1.0 },
      { at: 4.4, type: 'drag', x: 0.12, y: 0.54, toX: 0.88, toY: 0.54, dur: 1.0 },
      { at: 5.9, type: 'drag', x: 0.88, y: 0.58, toX: 0.12, toY: 0.58, dur: 1.0 },
      { at: 7.4, type: 'drag', x: 0.12, y: 0.435, toX: 0.88, toY: 0.435, dur: 1.0 },
      { at: 8.9, type: 'drag', x: 0.88, y: 0.62, toX: 0.12, toY: 0.62, dur: 1.0 },
      { at: 10.4, type: 'drag', x: 0.16, y: 0.58, toX: 0.84, toY: 0.45, dur: 1.1 },
      { at: 12.2, type: 'drag', x: 0.84, y: 0.46, toX: 0.16, toY: 0.615, dur: 1.1 },
      { at: 14.2, type: 'drag', x: 0.5, y: 0.44, toX: 0.5, toY: 0.62, dur: 0.8 },
      { at: 15.6, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 6, text: 'Peel the mud away…' },
      { at: 13.5, text: 'Glossy finish ✨' },
    ],
  },
  keywords: ['car wash game', 'pressure washer game', 'clean the car online', 'stress relief car wash'],
};

export default meta;

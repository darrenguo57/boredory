import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'pen-spin',
  title: 'Pen Spin',
  category: 'fidget',
  accent: '#5e5ce6',
  glyph: 'spinner',
  tagline: 'Balance a pen on one finger, flick it into a blur and keep the spins alive.',
  description: 'Flick a pen into a fast spin on your finger, keep it balanced and stack rotations. Free pen-spinning fidget game for desktop and phone, no download.',
  controls: 'Flick or drag across the pen to spin',
  mode: 'score',
  inspiredBy: 'Pen spinning around the thumb',
  howTo: [
    'Press anywhere and flick or drag across the pen to throw it into a spin around your finger.',
    'Each full rotation adds one to your spin streak while the pen keeps some momentum.',
    'Gravity slowly drags the spin down — when it slows too far the pen slips off and the streak resets.',
    'Flick again to catch a fresh pen and beat your longest spin streak.',
  ],
  tips: [
    'Start your flick near the tip or the cap, not the pivot — a longer lever arm means more spin.',
    'Swipe fast in one smooth stroke and release while still moving for maximum rotations.',
    'Swipe across the pen rather than straight along it, so your finger pushes the end around the pivot.',
  ],
  faq: [
    { q: 'Is Pen Spin free to play?', a: 'Yes. Pen Spin is completely free, runs right in your browser and needs no download, account or sign-up.' },
    { q: 'Can I play Pen Spin on my phone?', a: 'Yes. Swipe a thumb across the pen to flick it into a spin. The pen, finger and spin counter all scale to fit your screen.' },
    { q: 'How do I keep the pen spinning longer?', a: 'Flick fast and from near one end of the pen so it gains a lot of angular speed. When the RPM drops you can grab and flick it again before it slips off your finger.' },
  ],
  products: ['magnetic-rings', 'fidget-spinner'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'flick', x: 0.3, y: 0.35, toX: 0.7, toY: 0.65 },
  clip: {
    duration: 18,
    hook: 'One flick. Keep it spinning.',
    steps: [
      { at: 1.2, type: 'drag', x: 0.32, y: 0.34, toX: 0.68, toY: 0.62, dur: 0.16 },
      { at: 4.4, type: 'drag', x: 0.68, y: 0.32, toX: 0.34, toY: 0.64, dur: 0.16 },
      { at: 7.2, type: 'drag', x: 0.5, y: 0.24, toX: 0.52, toY: 0.68, dur: 0.16 },
      { at: 10.4, type: 'drag', x: 0.76, y: 0.46, toX: 0.26, toY: 0.5, dur: 0.16 },
      { at: 13.2, type: 'drag', x: 0.34, y: 0.6, toX: 0.66, toY: 0.34, dur: 0.16 },
      { at: 15.6, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.2, text: 'Flick the pen' },
      { at: 4.4, text: 'Keep it spinning…' },
      { at: 7.2, text: 'Stack those rotations ✨' },
      { at: 13.2, text: 'Beat your best streak' },
    ],
  },
  keywords: ['pen spin game', 'pen spinning online', 'flick pen game', 'fidget pen game', 'finger spin game'],
};

export default meta;

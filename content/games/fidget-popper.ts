import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'fidget-popper',
  title: 'Pop It Board',
  category: 'fidget',
  accent: '#ff375f',
  glyph: 'grid',
  tagline: 'Press every dome on a rainbow pop-it board — pop all 36 and race the clock.',
  description: 'Pop all 36 bubbles on a rainbow silicone pop-it board. Tap or click each dome to press it in, then beat your best time. Free browser fidget, no download.',
  controls: 'Click or drag across the domes',
  mode: 'score',
  inspiredBy: 'Silicone pop-it fidget boards',
  howTo: [
    'Click or tap any dome on the pop-it board to press it in with a satisfying pop.',
    'Click a pressed dome again to pop it back up — press all 36 in to clear the board.',
    'The timer starts on your first pop, so plan a quick route across the rows.',
    'When every dome is pressed the board locks in your time — restart for a fresh board.',
  ],
  tips: [
    'Sweep with a drag instead of clicking one by one — dragging only presses domes down, so it never undoes your work.',
    'Work row by row so you never lose track of which domes are still up.',
    'Every bubble has its own pop pitch, so a full board sounds like a tiny melody.',
  ],
  faq: [
    { q: 'Is Pop It Board free to play?', a: 'Yes. Pop It Board is completely free, runs in your browser and needs no download, account or sign-up.' },
    { q: 'Can I play Pop It Board on my phone?', a: 'Yes. Tap domes one by one or drag a thumb across the board. The 6×6 tray resizes to fit any screen.' },
    { q: 'How do I beat my best time?', a: 'The timer starts on your first pop. Drag in long sweeps across each row instead of clicking single domes, and restart any time for a fresh board.' },
  ],
  products: ['pop-it-board', 'fidget-cube'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 18,
    hook: 'Can you pop all 36?',
    steps: [
      { at: 1.2, type: 'click', x: 0.3, y: 0.32 },
      { at: 1.9, type: 'click', x: 0.42, y: 0.34 },
      { at: 2.6, type: 'click', x: 0.55, y: 0.35 },
      { at: 3.3, type: 'click', x: 0.68, y: 0.36 },
      { at: 4.8, type: 'drag', x: 0.24, y: 0.46, toX: 0.76, toY: 0.49, dur: 1.0 },
      { at: 6.8, type: 'drag', x: 0.76, y: 0.6, toX: 0.24, toY: 0.63, dur: 1.0 },
      { at: 8.8, type: 'drag', x: 0.24, y: 0.74, toX: 0.76, toY: 0.77, dur: 1.0 },
      { at: 11.0, type: 'drag', x: 0.76, y: 0.42, toX: 0.24, toY: 0.44, dur: 0.9 },
      { at: 13.4, type: 'click', x: 0.5, y: 0.5 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.2, text: 'Press every dome' },
      { at: 4.8, text: 'Sweep for faster pops' },
      { at: 11, text: '36 / 36 — so satisfying' },
    ],
  },
  keywords: ['pop it game', 'pop it online', 'virtual pop it board', 'fidget pop it'],
};

export default meta;

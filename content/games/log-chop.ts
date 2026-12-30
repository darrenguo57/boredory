import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'log-chop',
  title: 'Log Chop',
  category: 'satisfying',
  accent: '#e0a458',
  glyph: 'bolt',
  tagline: 'Tap to swing the axe — split a fresh log in two with crunching wood ASMR.',
  description: 'Chop virtual firewood with one tap: split logs, fly wood chips and build a rhythm combo. Free stress-relief axe game, no download, phone friendly.',
  controls: 'Click or tap to chop (Space works too)',
  mode: 'score',
  inspiredBy: 'Chopping wood ASMR',
  howTo: [
    'Click or tap anywhere on the screen to swing the axe and split the log down the middle.',
    'Every chop scores points equal to your combo — keep chopping within a second to stack it.',
    'Each split log flies apart in two halves and a fresh log drops in right away.',
    'Watch the combo chip in the top-right corner and try to beat your best combo.',
  ],
  tips: [
    'Find a steady rhythm — chopping in time keeps your combo rising instead of resetting to one.',
    'Turn the sound on: every crack gets a little brighter as your combo climbs.',
    'On a phone, tap the same spot with one thumb for faster, cleaner combos.',
  ],
  faq: [
    { q: 'Is Log Chop free to play?', a: 'Yes. Log Chop is completely free, runs right in your browser and needs no download, account or sign-up.' },
    { q: 'Can I play Log Chop on my phone?', a: 'Yes. Tap anywhere with your thumb to swing the axe. The log, chopping block and axe all scale to fit your screen.' },
    { q: 'How does the combo score work?', a: 'Every chop adds points equal to your current combo. Keep chopping within about a second of the last split to grow the combo — pause too long and it resets to one.' },
  ],
  products: ['stress-ball-set'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 16,
    hook: 'One tap, one clean split',
    steps: [
      { at: 1.2, type: 'click', x: 0.5, y: 0.45 },
      { at: 2.0, type: 'click', x: 0.5, y: 0.45 },
      { at: 2.8, type: 'click', x: 0.5, y: 0.45 },
      { at: 3.6, type: 'click', x: 0.5, y: 0.45 },
      { at: 4.4, type: 'click', x: 0.5, y: 0.45 },
      { at: 5.2, type: 'click', x: 0.5, y: 0.45 },
      { at: 7.6, type: 'click', x: 0.52, y: 0.42 },
      { at: 8.8, type: 'click', x: 0.48, y: 0.44 },
      { at: 10.8, type: 'click', x: 0.5, y: 0.45 },
      { at: 12.0, type: 'click', x: 0.5, y: 0.45 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.2, text: 'Tap to chop' },
      { at: 4.4, text: 'Keep the rhythm…' },
      { at: 9, text: 'Combo x5!' },
      { at: 12, text: 'Fresh log every time' },
    ],
  },
  keywords: ['log chop game', 'chopping wood game', 'satisfying wood cutting', 'stress relief axe game'],
};

export default meta;

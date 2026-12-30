import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'lucky-fortune-cookie',
  title: 'Lucky Fortune Cookie',
  category: 'satisfying',
  accent: '#e74c3c',
  glyph: 'bubbles',
  tagline: 'Crack open a fortune cookie, reveal your lucky message, and feel the good vibes.',
  description:
    'Crack open a virtual fortune cookie and reveal your daily lucky message. Satisfying cookie crack, golden glow, random fortunes. Free browser game, no download.',
  controls: 'Click to crack the cookie',
  mode: 'relax',
  howTo: [
    'Click or tap the cookie to crack it open.',
    'Watch the cookie split and the fortune slip slide out.',
    'Read your lucky message and lucky numbers.',
    'Click again to grab a fresh cookie.',
  ],
  tips: [
    'Every cookie has a unique fortune — collect them all.',
    'The lucky numbers are randomly generated, save your favorites.',
    'Sound on for the satisfying crack.',
  ],
  faq: [
    {
      q: 'Is the fortune cookie game free?',
      a: 'Yes. It runs in your browser, no download, no account.',
    },
    {
      q: 'Are the fortunes real predictions?',
      a: 'They are fun, random messages for entertainment. Enjoy them as a daily vibe boost.',
    },
    {
      q: 'Can I play it on my phone?',
      a: 'Yes. Tap the cookie to crack it. Built for touch.',
    },
  ],
  products: [],
  featured: true,
  added: '2026-12-30',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5 },
  clip: {
    duration: 15,
    hook: 'What is your fortune?',
    steps: [
      { at: 2, type: 'click', x: 0.5, y: 0.5 },
      { at: 6, type: 'click', x: 0.5, y: 0.5 },
      { at: 10, type: 'click', x: 0.5, y: 0.5 },
    ],
    captions: [
      { at: 0, text: 'Crack it…' },
      { at: 4, text: 'Your fortune awaits' },
    ],
  },
  keywords: ['fortune cookie game', 'lucky cookie', 'daily fortune'],
};

export default meta;

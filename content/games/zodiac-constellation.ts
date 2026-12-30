import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'zodiac-constellation',
  title: 'Zodiac Constellation',
  category: 'puzzle',
  accent: '#9b59b6',
  glyph: 'zen',
  tagline: 'Connect the stars to reveal your zodiac constellation. A cosmic puzzle.',
  description:
    'Connect glowing stars in the night sky to reveal 12 zodiac constellations. Beautiful starfield, satisfying connections. Free browser game.',
  controls: 'Click stars in order to connect them',
  mode: 'relax',
  howTo: [
    'Each level shows a pattern of glowing stars.',
    'Click the stars in the correct order to connect them.',
    'Complete the constellation to reveal the zodiac sign.',
    'Move to the next level to discover a new constellation.',
  ],
  tips: [
    'The stars pulse brighter when you are about to click the right one.',
    'Take your time — there is no timer.',
    'Each constellation has 4-6 stars to connect.',
  ],
  faq: [
    {
      q: 'Is Zodiac Constellation free?',
      a: 'Yes. It runs in your browser, no download, no account.',
    },
    {
      q: 'How many constellations are there?',
      a: '12 zodiac signs, each with a unique star pattern.',
    },
    {
      q: 'Can I play it on my phone?',
      a: 'Yes. Tap stars to connect them. Built for touch.',
    },
  ],
  products: [],
  featured: true,
  added: '2026-12-30',
  status: 'shipped',
  qa: { action: 'click', x: 0.3, y: 0.4 },
  clip: {
    duration: 20,
    hook: 'Connect the stars…',
    steps: [
      { at: 2, type: 'click', x: 0.3, y: 0.4 },
      { at: 4, type: 'click', x: 0.5, y: 0.3 },
      { at: 6, type: 'click', x: 0.7, y: 0.4 },
      { at: 8, type: 'click', x: 0.5, y: 0.6 },
      { at: 12, type: 'click', x: 0.4, y: 0.5 },
      { at: 14, type: 'click', x: 0.6, y: 0.5 },
    ],
    captions: [
      { at: 0, text: 'Find your constellation' },
      { at: 10, text: '✨ So beautiful' },
    ],
  },
  keywords: ['zodiac game', 'constellation game', 'stars puzzle', 'astrology game'],
};

export default meta;

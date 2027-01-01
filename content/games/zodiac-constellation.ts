import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'zodiac-constellation',
  title: 'Zodiac Constellation',
  category: 'puzzle',
  accent: '#9b59b6',
  glyph: 'zen',
  tagline: 'Tap glowing stars to connect them and reveal your zodiac constellation. A cosmic puzzle.',
  description:
    'Tap glowing stars in the night sky to link them and reveal 12 zodiac constellations. Beautiful starfield, satisfying connections. Free browser game.',
  controls: 'Tap stars to link them',
  mode: 'relax',
  howTo: [
    'Each level shows a pattern of glowing stars in the night sky.',
    'Tap any unlinked star to connect it into the constellation.',
    'Linked stars glow gold and ripple with a soft chime.',
    'Link every star to reveal your zodiac sign, then move on.',
  ],
  tips: [
    'Stars pulse brighter when they are about to be linked.',
    'Take your time — there is no timer or wrong taps.',
    'Each constellation has 4–7 stars to link.',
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

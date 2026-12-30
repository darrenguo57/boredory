import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'ink-wash-garden',
  title: 'Ink Wash Garden',
  category: 'calm',
  accent: '#2c3e50',
  glyph: 'zen',
  tagline: 'Paint a serene ink wash garden. Bamboo, mountains, mist — one brush at a time.',
  description:
    'A calming ink wash painting game. Paint bamboo, mountains, and mist in traditional Chinese style. Free browser game, no download.',
  controls: 'Drag to paint, click to add elements',
  mode: 'relax',
  howTo: [
    'Drag your brush across the canvas to paint ink strokes.',
    'Click on the palette to switch between ink tones (light to dark).',
    'Click the mountain/bamboo/mist buttons to add elements to your painting.',
    'Watch your ink wash garden come to life.',
  ],
  tips: [
    'Use light ink for distant mountains, dark ink for foreground bamboo.',
    'Mist adds depth and serenity to your painting.',
    'Slow, deliberate strokes create the best ink wash effect.',
  ],
  faq: [
    {
      q: 'Is Ink Wash Garden free?',
      a: 'Yes. It runs in your browser, no download, no account.',
    },
    {
      q: 'Can I save my painting?',
      a: 'Your painting stays on screen while you play. Refresh to start a new canvas.',
    },
    {
      q: 'Is it suitable for kids?',
      a: 'Yes. It is a relaxing creative game, suitable for all ages.',
    },
  ],
  products: [],
  featured: true,
  added: '2026-12-30',
  status: 'shipped',
  qa: { action: 'drag', x: 0.2, y: 0.3, toX: 0.8, toY: 0.7 },
  clip: {
    duration: 20,
    hook: 'Paint your zen garden…',
    steps: [
      { at: 2, type: 'drag', x: 0.3, y: 0.5, toX: 0.7, toY: 0.5, dur: 2 },
      { at: 6, type: 'click', x: 0.5, y: 0.8 },
      { at: 10, type: 'drag', x: 0.2, y: 0.4, toX: 0.6, toY: 0.6, dur: 2 },
      { at: 14, type: 'click', x: 0.5, y: 0.3 },
    ],
    captions: [
      { at: 0, text: 'Ink wash painting' },
      { at: 8, text: 'So zen…' },
    ],
  },
  keywords: ['ink wash game', 'Chinese painting game', 'zen garden', 'calming art game'],
};

export default meta;

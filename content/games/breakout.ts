import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'breakout',
  title: 'Brick Breaker',
  category: 'classic',
  accent: '#0a84ff',
  glyph: 'grid',
  tagline: 'Slide the paddle, keep the ball alive and smash every brick in the wall.',
  description: 'Slide the paddle, bounce the ball and smash rows of colorful bricks. Catch power-ups, clear each wall and chase a high score. Free, no download, phone ready.',
  controls: 'Move the pointer or drag to slide the paddle',
  mode: 'levels',
  inspiredBy: 'Classic brick-breaker arcade games',
  howTo: [
    'Move your mouse or drag your finger left and right — the paddle follows your pointer.',
    'Keep the ball in play with the paddle; the angle changes with where the ball lands.',
    'Break every colored brick to clear the level — silver bricks take two hits, steel ones never break.',
    'Catch falling capsules for a wider paddle, extra balls or a slower ball, and guard your 3 lives.',
  ],
  tips: [
    'Hit the ball with the edge of the paddle to send it sideways and reach bricks in the corners.',
    'The blue multi-ball capsule is the fastest way to clear a wall — drop everything to catch it.',
    'Save the purple slow-ball capsule for the last few bricks when the ball gets too fast.',
  ],
  faq: [
    {
      q: 'Is Brick Breaker free to play?',
      a: 'Yes. Brick Breaker is completely free, runs right in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'Can I play Brick Breaker on my phone?',
      a: 'Yes. Drag your finger anywhere on the playfield and the paddle slides to follow it. The brick wall and paddle resize to fit your screen.',
    },
    {
      q: 'What do the falling capsules do?',
      a: 'Green widens the paddle for a while, blue splits the ball into three, and purple slows the ball down. Catch them with the paddle before they drop off the bottom.',
    },
  ],
  products: ['bouncy-balls'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.25, y: 0.86, toX: 0.65, toY: 0.86 },
  clip: {
    duration: 16,
    hook: 'Keep it alive…',
    steps: [
      { at: 1.0, type: 'drag', x: 0.3, y: 0.86, toX: 0.14, toY: 0.86, dur: 0.5 },
      { at: 2.8, type: 'drag', x: 0.14, y: 0.86, toX: 0.86, toY: 0.86, dur: 0.7 },
      { at: 5.0, type: 'drag', x: 0.86, y: 0.86, toX: 0.2, toY: 0.86, dur: 0.8 },
      { at: 7.2, type: 'drag', x: 0.2, y: 0.86, toX: 0.78, toY: 0.86, dur: 0.7 },
      { at: 9.6, type: 'drag', x: 0.78, y: 0.86, toX: 0.3, toY: 0.86, dur: 0.6 },
      { at: 12.0, type: 'drag', x: 0.3, y: 0.86, toX: 0.7, toY: 0.86, dur: 0.6 },
      { at: 14.2, type: 'drag', x: 0.7, y: 0.86, toX: 0.25, toY: 0.86, dur: 0.5 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 4, text: 'Bounce, bounce…' },
      { at: 11, text: 'Clear the wall!' },
    ],
  },
  keywords: ['brick breaker game', 'breakout game online', 'brick breaker free', 'paddle ball game'],
};

export default meta;

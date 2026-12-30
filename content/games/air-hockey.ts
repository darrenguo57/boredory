import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'air-hockey',
  title: 'Air Hockey',
  category: 'classic',
  accent: '#5ac8fa',
  glyph: 'puck',
  tagline: 'Glide your paddle, smash the puck and out-score the CPU on a glowing table.',
  description:
    'Air Hockey is a free browser tabletop classic: drag your paddle, smash the puck and beat the CPU 7 goals to win. No download, plays on phone.',
  controls: 'Drag or move the pointer on the left half to move your paddle',
  mode: 'score',
  inspiredBy: 'Classic tabletop air hockey',
  howTo: [
    'Move your mouse or finger on the left half of the rink — your cyan paddle follows your pointer, sliding up and down to block shots.',
    'The puck is served automatically from the centre circle after a short countdown; hit it with your paddle to send it flying toward the CPU goal on the right.',
    'Each puck that crosses the right goal mouth is a goal for you, while pucks that slip past your paddle into the left goal count for the CPU.',
    'First player to 7 goals wins the match — tap the table or press Space to rematch with the CPU.',
  ],
  tips: [
    'Swipe through the puck as you hit it: the paddle\'s own speed adds extra power to your shots.',
    'Aim for the corners — the CPU paddle is fast through the middle but struggles to reach sharp angles.',
    'Keep your paddle near the centre-left when the puck is on the far side, then jump across to block a shot.',
  ],
  faq: [
    {
      q: 'Is Air Hockey free to play?',
      a: 'Yes. Air Hockey is completely free, runs right in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'Can I play Air Hockey on my phone?',
      a: 'Yes. Drag your finger anywhere on the left half of the table and your paddle glides after it. The rink, paddles and puck all scale to fit your screen.',
    },
    {
      q: 'How many goals do I need to win Air Hockey?',
      a: 'The first side to score 7 goals wins the match. After a goal the puck is re-served from the centre and the score is shown on the table and beside the canvas.',
    },
  ],
  products: ['mini-air-hockey'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.2, y: 0.35, toX: 0.2, toY: 0.72 },
  clip: {
    duration: 18,
    hook: 'Puck drop — first to 7.',
    steps: [
      { at: 1.4, type: 'drag', x: 0.2, y: 0.42, toX: 0.2, toY: 0.62, dur: 0.4 },
      { at: 2.8, type: 'drag', x: 0.24, y: 0.62, toX: 0.3, toY: 0.36, dur: 0.35 },
      { at: 4.4, type: 'drag', x: 0.2, y: 0.5, toX: 0.22, toY: 0.72, dur: 0.45 },
      { at: 6.0, type: 'drag', x: 0.26, y: 0.68, toX: 0.3, toY: 0.34, dur: 0.35 },
      { at: 8.0, type: 'drag', x: 0.2, y: 0.4, toX: 0.22, toY: 0.64, dur: 0.4 },
      { at: 9.6, type: 'drag', x: 0.26, y: 0.62, toX: 0.3, toY: 0.38, dur: 0.35 },
      { at: 11.6, type: 'drag', x: 0.2, y: 0.5, toX: 0.22, toY: 0.7, dur: 0.45 },
      { at: 15.5, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 2, text: 'Defend, then strike' },
      { at: 7, text: 'Aim for the corners' },
      { at: 12, text: 'First to 7 wins' },
    ],
  },
  keywords: ['air hockey online', 'air hockey unblocked game', 'free tabletop hockey', 'play air hockey against computer'],
};

export default meta;

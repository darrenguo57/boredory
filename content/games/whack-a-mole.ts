import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'whack-a-mole',
  title: 'Whack-a-Mole',
  category: 'classic',
  accent: '#ff9f0a',
  glyph: 'target',
  tagline: 'Bonk the moles, chase the gold ones and keep your mallet off the bombs.',
  description:
    'Whack-a-Mole is a free browser arcade game: bonk moles, go for gold and avoid bombs in a fast 30-second round. No download, plays on phone.',
  controls: 'Click or tap a raised mole to whack it',
  mode: 'score',
  inspiredBy: 'Whack-a-mole arcade games',
  howTo: [
    'Moles pop up from the nine grass holes — click or tap a raised mole to bonk it before it ducks back down.',
    'A normal mole scores 10 points, a sparkling gold mole scores 30, and a round black bomb costs you 15 points and stuns you briefly.',
    'The round lasts 30 seconds — watch the timer bar run down at the top of the garden.',
    'When time runs out, tap the screen or press Space to start a fresh round and beat your best score.',
  ],
  tips: [
    'Stay calm and aim for the holes rather than the back of the mole — hits register as soon as the head is up.',
    'Gold moles are only around for a moment; take them first, then clean up the brown ones.',
    'Bombs look round and dark with a burning fuse — a quick glance before you tap saves you 15 points.',
  ],
  faq: [
    {
      q: 'Is Whack-a-Mole free to play?',
      a: 'Yes. Whack-a-Mole is completely free, runs right in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'Can I play Whack-a-Mole on my phone?',
      a: 'Yes. Tap the moles directly on the touchscreen. The 3x3 garden grid, timer bar and moles all resize to fit your phone or tablet.',
    },
    {
      q: 'What happens if I hit a bomb in Whack-a-Mole?',
      a: 'Hitting a bomb costs 15 points (never below zero) and stuns your mallet for a split second, so you miss whatever pops up next. Wait for the smoke to clear before tapping again.',
    },
  ],
  products: ['stress-ball-set'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 18,
    hook: 'Bonk, bonk, bonk…',
    steps: [
      { at: 1.2, type: 'click', x: 0.5, y: 0.5 },
      { at: 2.6, type: 'click', x: 0.5, y: 0.28 },
      { at: 3.4, type: 'click', x: 0.28, y: 0.5 },
      { at: 4.6, type: 'click', x: 0.72, y: 0.5 },
      { at: 6.2, type: 'click', x: 0.28, y: 0.28 },
      { at: 7.4, type: 'click', x: 0.72, y: 0.72 },
      { at: 9.0, type: 'click', x: 0.5, y: 0.72 },
      { at: 11.0, type: 'click', x: 0.72, y: 0.28 },
      { at: 14.5, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1, text: 'Bonk the moles' },
      { at: 8, text: 'Gold = 30 points ✨' },
      { at: 12, text: 'Avoid the bombs 💣' },
    ],
  },
  keywords: ['whack a mole game', 'whack a mole online free', 'arcade whack game', 'reaction arcade game'],
};

export default meta;

import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'memory-match',
  title: 'Memory Match',
  category: 'puzzle',
  accent: '#ff375f',
  glyph: 'grid',
  tagline: 'Flip two cards, remember what you saw and clear all eight pairs in as few moves as possible.',
  description: 'Play free Memory Match online: a 4×4 card-matching game with 8 colorful pairs. Track your moves and time, beat your best, play on phone or desktop.',
  controls: 'Tap cards to flip',
  mode: 'score',
  inspiredBy: 'Classic memory card games',
  howTo: [
    'Tap any card to flip it face-up and reveal its symbol.',
    'Tap a second card. If the two symbols match, the pair stays face-up with a sparkle.',
    'If they do not match, the cards flip back after a moment — try to remember where each symbol was.',
    'Clear all 8 pairs to win. Fewer moves and less time mean a better score, and your best move count is saved.',
  ],
  tips: [
    'Flip cards in a steady left-to-right sweep first so you learn the whole board in 8 moves or fewer.',
    'When you find a pair, remember its neighbours — those symbols usually show up again shortly.',
    'If you already know one card of a pending pair, reveal it first, then hunt for its twin.',
  ],
  faq: [
    { q: 'Is Memory Match free to play?', a: 'Yes. Memory Match is completely free, runs in your browser and needs no download, account or sign-up.' },
    { q: 'How many cards are in Memory Match?', a: 'There are 16 cards in a 4×4 grid, making 8 pairs of colorful symbols — star, heart, drop, leaf, bolt, moon, sun and smile.' },
    { q: 'Can I play Memory Match on my phone?', a: 'Yes. Tap cards with one finger. The 4×4 grid scales to fit portrait phone screens as well as desktops.' },
  ],
  products: ['jigsaw-puzzle', 'fidget-cube'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 16,
    hook: 'Can you remember?',
    steps: [
      { at: 1.2, type: 'click', x: 0.5, y: 0.3 },
      { at: 2.0, type: 'click', x: 0.7, y: 0.3 },
      { at: 3.4, type: 'click', x: 0.3, y: 0.5 },
      { at: 4.2, type: 'click', x: 0.5, y: 0.3 },
      { at: 5.6, type: 'click', x: 0.3, y: 0.7 },
      { at: 6.4, type: 'click', x: 0.7, y: 0.3 },
      { at: 8.2, type: 'click', x: 0.7, y: 0.5 },
      { at: 9.0, type: 'click', x: 0.3, y: 0.5 },
      { at: 10.6, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 3, text: 'Remember it…' },
      { at: 9, text: 'Match!' },
    ],
  },
  keywords: ['memory match game', 'memory card game online', 'free matching game browser'],
};

export default meta;

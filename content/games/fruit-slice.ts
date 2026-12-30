import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'fruit-slice',
  title: 'Fruit Slice',
  category: 'satisfying',
  accent: '#ff453a',
  glyph: 'heart',
  tagline: 'Swipe through flying fruit, split it mid-air and chase juicy combos before time runs out.',
  description:
    'Slice flying fruit with one swipe, chain combos and dodge bombs in a 60-second round. Free browser game, no download, works on phone and desktop.',
  controls: 'Drag to slice',
  mode: 'score',
  inspiredBy: 'Fruit Ninja',
  howTo: [
    'Press and drag anywhere on the board to swing your blade — the first swipe starts the 60-second round.',
    'Pass the blade through flying fruit to split it in two; every fruit you slice adds 10 points to your score.',
    'Slice three or more fruit in one swipe to earn a combo bonus — the longer the chain, the bigger the bonus.',
    'Avoid the black bombs with the sparking fuse: each one costs a life and 15 points. When the timer runs out, drag to play again.',
  ],
  tips: [
    'Sweep in long, smooth arcs across the middle of the board — most fruit peaks right there.',
    'For a combo, wait until two or three fruit line up near the top of their arc, then cut through them in one motion.',
    'A bomb is round and dark with a bright sparking fuse — flick your blade away the moment you spot one.',
  ],
  faq: [
    {
      q: 'Is Fruit Slice free to play?',
      a: 'Yes. Fruit Slice is completely free, runs right in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'Can I play Fruit Slice on my phone?',
      a: 'Yes. Swipe with one finger to swing the blade; the board, the fruit and the on-screen buttons all scale to fit your screen.',
    },
    {
      q: 'How do combos work in Fruit Slice?',
      a: 'Slice three or more fruit without lifting your finger or mouse button. Every extra fruit in the same swipe adds a bigger combo bonus to your score.',
    },
  ],
  products: ['bouncy-balls'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.15, y: 0.55, toX: 0.85, toY: 0.5 },
  clip: {
    duration: 18,
    hook: 'Fruit flies — one clean swipe!',
    steps: [
      { at: 1.6, type: 'drag', x: 0.15, y: 0.55, toX: 0.85, toY: 0.5, dur: 0.7 },
      { at: 4.2, type: 'drag', x: 0.2, y: 0.6, toX: 0.8, toY: 0.42, dur: 0.6 },
      { at: 6.8, type: 'drag', x: 0.85, y: 0.48, toX: 0.15, toY: 0.55, dur: 0.6 },
      { at: 9.2, type: 'drag', x: 0.3, y: 0.45, toX: 0.7, toY: 0.6, dur: 0.5 },
      { at: 11.6, type: 'drag', x: 0.15, y: 0.5, toX: 0.85, toY: 0.56, dur: 0.8 },
      { at: 14.5, type: 'drag', x: 0.85, y: 0.52, toX: 0.2, toY: 0.5, dur: 0.6 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.4, text: 'One swipe…' },
      { at: 6.5, text: 'Juicy combos!' },
      { at: 12, text: 'Mind the bombs 💣' },
    ],
  },
  keywords: ['fruit slice game', 'fruit ninja online free', 'slice fruit game', 'fruit cutting game browser'],
};

export default meta;

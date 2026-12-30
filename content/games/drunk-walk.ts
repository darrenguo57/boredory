import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'drunk-walk',
  title: 'Wobble Walk',
  category: 'classic',
  accent: '#bf5af2',
  glyph: 'smile',
  tagline: 'Lean left and right to keep a tipsy walker upright on a windy street.',
  description:
    'Wobble Walk is a free browser balance game: lean left and right to keep a tipsy walker upright on a windy street. No download, plays on phone.',
  controls: 'Move mouse or finger left / right, or press ArrowLeft / ArrowRight',
  mode: 'score',
  inspiredBy: 'Classic balance-walk Flash games',
  howTo: [
    'The walker staggers forward on his own — move your mouse or finger left or right of the screen centre to shift his weight.',
    'Pointer left of centre leans him back, pointer right of centre leans him forward; ArrowLeft and ArrowRight do the same job.',
    'Gravity and random wind gusts try to tip him over — counter-steer against the gusts before the balance arc fills red.',
    'If he leans past 65 degrees he hits the pavement. Tap or press Space to help him stagger back up.',
  ],
  tips: [
    'Make small corrections early: a tiny nudge from the centre is stronger than a wild swing across the screen.',
    'Watch the balance arc above his head — react to the needle, not to the wobble of his body.',
    'Each gust is announced by streaks in the air; lean into the wind before it pushes him over.',
  ],
  faq: [
    {
      q: 'Is Wobble Walk free to play?',
      a: 'Yes. Wobble Walk is completely free, runs right in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'Can I play Wobble Walk on my phone?',
      a: 'Yes. Touch and slide your finger left or right of the screen centre to shift the walker\'s weight. The street and character scale to fit your display.',
    },
    {
      q: 'How does the scoring work in Wobble Walk?',
      a: 'Your score is the distance the walker staggers in metres. The longer you keep him upright, the faster the wind gusts grow, and your best distance is saved in your browser.',
    },
  ],
  products: ['stress-ball-set'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.4, y: 0.6, toX: 0.7, toY: 0.6 },
  clip: {
    duration: 18,
    hook: 'Steady… steady… whoa.',
    steps: [
      { at: 1.2, type: 'move', x: 0.3, y: 0.6 },
      { at: 2.6, type: 'drag', x: 0.3, y: 0.6, toX: 0.62, toY: 0.6, dur: 1.2 },
      { at: 4.6, type: 'drag', x: 0.62, y: 0.6, toX: 0.38, toY: 0.6, dur: 1.0 },
      { at: 6.4, type: 'drag', x: 0.38, y: 0.6, toX: 0.55, toY: 0.6, dur: 0.8 },
      { at: 8.4, type: 'drag', x: 0.55, y: 0.6, toX: 0.35, toY: 0.6, dur: 1.4 },
      { at: 10.6, type: 'drag', x: 0.35, y: 0.6, toX: 0.6, toY: 0.6, dur: 1.0 },
      { at: 12.6, type: 'drag', x: 0.6, y: 0.6, toX: 0.44, toY: 0.6, dur: 0.8 },
      { at: 15.5, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 2, text: 'Steer with the pointer' },
      { at: 7, text: 'Gust incoming…' },
      { at: 12, text: 'Stay on your feet' },
    ],
  },
  keywords: ['balance walk game', 'drunken walk game', 'wobble walk online', 'free balance arcade game'],
};

export default meta;

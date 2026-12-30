import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'dig-water',
  title: 'Dig for Water',
  category: 'classic',
  accent: '#0a84ff',
  glyph: 'drop',
  tagline: 'Drag to dig channels through dirt and guide every drop of water into the pipe.',
  description:
    'Dig channels through dirt to guide water to the pipe in this free physics puzzle. No download — play in your browser on desktop or phone.',
  controls: 'Drag to dig dirt channels',
  mode: 'levels',
  inspiredBy: 'Dig-the-water physics puzzles',
  howTo: [
    'Drag across the dirt to dig a channel — the dark tunnel shows exactly where you dug.',
    'Water pours and spreads from the tap at the top; open a path that leads it to the pipe mouth at the bottom.',
    'Every water cell that reaches the pipe is collected — fill the goal to clear the level.',
    'Stone blocks cannot be dug, so route around them. Tap Reset (or press R) to flood the current level back to its start.',
  ],
  tips: [
    'Keep channels about two cells thick: water only spreads sideways when there is a second open cell above the floor.',
    'Dig from the pipe upward — a continuous slope from the tap down to the pipe mouth clears a level fastest.',
    'When stone shelves block you, dig a shaft at the open end first, then carve the next corridor underneath.',
  ],
  faq: [
    {
      q: 'Is Dig for Water free to play?',
      a: 'Yes. Dig for Water is a completely free browser puzzle — no download, no account and no sign-up. It runs on desktop and phone.',
    },
    {
      q: 'How does the water flow in Dig for Water?',
      a: 'The water is simulated cell by cell: every drop falls, slides diagonally and spreads sideways along your tunnels until it pours into the pipe mouth.',
    },
    {
      q: 'What happens if I get stuck?',
      a: 'Tap Reset in the top-right corner (or press R) to restore the current level to its start and carve a fresh route. Your current level is saved in the browser.',
    },
  ],
  products: ['water-gun'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.3, y: 0.45, toX: 0.7, toY: 0.45 },
  clip: {
    duration: 18,
    hook: 'Dig a path… let the water do the rest',
    steps: [
      { at: 1.4, type: 'drag', x: 0.2, y: 0.492, toX: 0.62, toY: 0.492, dur: 1.0 },
      { at: 3.6, type: 'drag', x: 0.62, y: 0.494, toX: 0.62, toY: 0.665, dur: 0.9 },
      { at: 5.6, type: 'drag', x: 0.64, y: 0.666, toX: 0.82, toY: 0.666, dur: 0.7 },
      { at: 7.6, type: 'drag', x: 0.8, y: 0.51, toX: 0.8, toY: 0.66, dur: 0.8 },
      { at: 10.2, type: 'drag', x: 0.22, y: 0.455, toX: 0.5, toY: 0.455, dur: 0.9 },
      { at: 12.4, type: 'drag', x: 0.5, y: 0.52, toX: 0.5, toY: 0.62, dur: 0.7 },
      { at: 14.6, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Water on 💧' },
      { at: 4, text: 'Dig a channel for the water' },
      { at: 9, text: 'Let gravity do the work' },
      { at: 13.5, text: 'Every drop counts' },
    ],
  },
  keywords: ['dig for water game', 'water digging puzzle', 'water flow puzzle online', 'dig water browser game'],
};

export default meta;

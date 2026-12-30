import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'merge-2048',
  title: 'Merge 2048',
  category: 'puzzle',
  accent: '#ff9f0a',
  glyph: 'grid',
  tagline: 'Swipe or use arrow keys to merge tiles and chase the 2048 tile.',
  description: 'Slide and merge matching numbered tiles to reach 2048 on a 4x4 board. Arrow keys, WASD or swipe — free, no download, works in browser on phone and desktop.',
  controls: 'Arrow keys, WASD or swipe',
  mode: 'score',
  inspiredBy: '2048 number puzzles',
  howTo: [
    'Swipe with your finger or press the arrow keys (or WASD) to slide every tile in that direction.',
    'Two tiles with the same number merge into one tile worth double, and a new 2 or 4 pops up after each move.',
    'Chain merges to grow 2 → 4 → 8 → 16 and keep going until you build the golden 2048 tile.',
    'Stuck? Tap Undo to take back your last move, or tap the board when it is game over to restart.',
  ],
  tips: [
    'Keep your biggest tile in one corner and never swipe it out of that corner.',
    'Build rows in a snake pattern and keep one edge filled so new tiles cannot trap your board.',
    'Undo only rewinds one move at a time, so save it for a mis-swipe near the end.',
  ],
  faq: [
    { q: 'Is Merge 2048 free to play?', a: 'Yes. Merge 2048 is completely free, runs in your browser and needs no download, account or sign-up.' },
    { q: 'Can I play Merge 2048 on my phone?', a: 'Yes. Swipe in any direction anywhere on the board to slide the tiles, and tap the Undo chip at the top right to take back a move.' },
    { q: 'What happens when I reach the 2048 tile?', a: 'A "You made 2048!" banner celebrates your win and the game keeps going so you can chase 4096, your best score and a bigger board.' },
  ],
  products: ['fidget-cube'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'keys', keys: ['ArrowLeft'] },
  clip: {
    duration: 16,
    hook: 'Two 2s make a 4…',
    steps: [
      { at: 1.0, type: 'key', key: 'ArrowLeft' },
      { at: 2.2, type: 'key', key: 'ArrowDown' },
      { at: 3.4, type: 'key', key: 'ArrowRight' },
      { at: 4.6, type: 'key', key: 'ArrowDown' },
      { at: 5.8, type: 'key', key: 'ArrowLeft' },
      { at: 7.2, type: 'key', key: 'ArrowUp' },
      { at: 8.6, type: 'key', key: 'ArrowLeft' },
      { at: 10.0, type: 'key', key: 'ArrowDown' },
      { at: 11.4, type: 'key', key: 'ArrowRight' },
      { at: 12.8, type: 'key', key: 'ArrowLeft' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 3.2, text: 'Slide, merge, repeat' },
      { at: 8.4, text: 'Keep the big tile in a corner' },
      { at: 12.6, text: 'Chasing 2048…' },
    ],
  },
  keywords: ['2048 game', '2048 online free', 'merge number puzzle', 'play 2048 browser'],
};

export default meta;

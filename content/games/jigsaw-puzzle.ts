import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'jigsaw-puzzle',
  title: 'Jigsaw Puzzle',
  category: 'puzzle',
  accent: '#ffd60a',
  glyph: 'puzzle',
  tagline: 'Drag the pieces onto the board and rebuild a hand-painted sunset, one piece at a time.',
  description: 'Play a free online jigsaw puzzle with a hand-painted sunset scene. Drag pieces to the board, 3×3 up to 5×4, instant play on phone or desktop.',
  controls: 'Drag pieces onto the board',
  mode: 'relax',
  inspiredBy: 'Classic jigsaw puzzles',
  howTo: [
    'Drag a piece from the tray on the right onto the board on the left.',
    'Drop it close to its matching slot — the faint picture outline shows where pieces belong — and it snaps into place.',
    'Finish the 3×3 sunset to unlock a 4×3 grid, then a tougher 5×4 grid.',
    'Your fastest time for each puzzle is saved in your browser, so come back and beat it.',
  ],
  tips: [
    'Start with the corner and edge pieces — they are the easiest to place from the outline.',
    'Look at the big color blocks first: sky pieces belong on top, lake pieces along the bottom.',
    'On a phone, drag with one finger and drop slightly inside the slot — the snap radius is generous.',
  ],
  faq: [
    { q: 'Is Jigsaw Puzzle free to play?', a: 'Yes. Jigsaw Puzzle is free, runs entirely in your browser and needs no download, account or sign-up.' },
    { q: 'Do I need to create a picture first?', a: 'No. Every puzzle uses the same original sunset painting, sliced into 9, 12 or 20 pieces depending on the grid size you are on.' },
    { q: 'Can I play Jigsaw Puzzle on my phone?', a: 'Yes. Drag pieces with one finger. The board and tray scale down to fit portrait phone screens.' },
  ],
  products: ['jigsaw-puzzle', 'fidget-cube'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.68, y: 0.24, toX: 0.32, toY: 0.5 },
  clip: {
    duration: 16,
    hook: 'One piece at a time…',
    steps: [
      { at: 1.4, type: 'drag', x: 0.68, y: 0.24, toX: 0.11, toY: 0.24, dur: 0.9 },
      { at: 3.2, type: 'drag', x: 0.79, y: 0.24, toX: 0.29, toY: 0.24, dur: 0.9 },
      { at: 5.0, type: 'drag', x: 0.9, y: 0.24, toX: 0.47, toY: 0.24, dur: 0.9 },
      { at: 6.8, type: 'drag', x: 0.68, y: 0.5, toX: 0.11, toY: 0.5, dur: 0.9 },
      { at: 8.6, type: 'drag', x: 0.79, y: 0.5, toX: 0.29, toY: 0.5, dur: 0.9 },
      { at: 10.4, type: 'drag', x: 0.9, y: 0.5, toX: 0.47, toY: 0.5, dur: 0.9 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 4, text: 'Snap…' },
      { at: 10, text: 'So satisfying' },
    ],
  },
  keywords: ['jigsaw puzzle online', 'free jigsaw puzzle', 'play jigsaw puzzle browser'],
};

export default meta;

import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'zen-tiles',
  title: 'Zen Tiles',
  category: 'calm',
  accent: '#bf5af2',
  glyph: 'grid',
  tagline: 'Light up a 4x4 grid of glass tiles — every tile rings a soft kalimba note.',
  description:
    'Tap glowing glass tiles to play soft kalimba notes and paint a 4x4 grid with light. Free browser zen toy, no download, works on phone and desktop.',
  controls: 'Tap tiles to light them',
  mode: 'relax',
  inspiredBy: 'Kalimba thumb pianos & light-up fidget boards',
  howTo: [
    'Tap any of the 16 glass tiles to light it up with a glowing ripple and a soft kalimba note.',
    'Each tile plays the next note of a pentatonic scale, so tapping around builds gentle melodies.',
    'Tap a lit tile again to switch it off, or press Clear in the bottom corner to dim them all.',
    'Press Auto to let the board play a slow, random light show by itself — tap Auto again to stop.',
  ],
  tips: [
    'Use headphones: the low tiles sit bottom-left and the high ones top-right, like a thumb piano.',
    'Tap four lit tiles, then a fifth to hear how pentatonic notes always sound good together.',
    'Turn on Auto and leave the board glowing while you work — it is a calm, musical desk lamp.',
  ],
  faq: [
    {
      q: 'Is Zen Tiles free to play?',
      a: 'Yes. Zen Tiles is a free browser toy — no download, no account and no sign-up required.',
    },
    {
      q: 'What scale do the tiles play?',
      a: 'Each tile plays one note of a C major pentatonic scale (C, D, E, G, A) rising across two octaves, which is why any combination sounds calm and pleasant.',
    },
    {
      q: 'Does Zen Tiles work on my phone?',
      a: 'Yes. Tap tiles with one finger, or turn on Auto for a hands-free light show. The 4x4 board and the chips resize to fit any screen.',
    },
  ],
  products: ['fidget-cube', 'pop-it-board'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 18,
    hook: 'Each tile rings a note…',
    steps: [
      { at: 1.6, type: 'click', x: 0.5, y: 0.5 },
      { at: 2.8, type: 'click', x: 0.36, y: 0.32 },
      { at: 4, type: 'click', x: 0.64, y: 0.4 },
      { at: 5.2, type: 'click', x: 0.42, y: 0.64 },
      { at: 6.4, type: 'click', x: 0.6, y: 0.58 },
      { at: 8.2, type: 'click', x: 0.14, y: 0.95 },
      { at: 14, type: 'click', x: 0.14, y: 0.95 },
      { at: 16, type: 'click', x: 0.86, y: 0.95 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.6, text: 'Tap tiles to play notes' },
      { at: 8.5, text: 'Auto light show ✨' },
    ],
  },
  keywords: ['zen tiles', 'kalimba online', 'light up tiles game', 'calm music toy', 'relaxing tile game'],
};

export default meta;

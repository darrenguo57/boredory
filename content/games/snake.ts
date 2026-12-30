import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'snake',
  title: 'Neon Snake',
  category: 'classic',
  accent: '#30d158',
  glyph: 'bolt',
  tagline: 'Steer a glowing neon snake, gobble pulsing orbs and beat your best length.',
  description:
    'Play Neon Snake, a glowing remake of the classic snake game. Steer with arrows or swipe, eat orbs and beat your best. Free, no download, works on phone.',
  controls: 'Arrow keys, WASD or swipe to steer',
  mode: 'score',
  inspiredBy: 'Snake (Nokia)',
  howTo: [
    'Use the arrow keys or WASD on desktop, or swipe on the screen, to steer the neon snake up, down, left and right.',
    'Grab the pulsing golden orbs to grow one segment longer and earn one point — each snack also makes the snake a little faster.',
    'The walls are deadly and so is your own glowing tail: a single wrong turn ends the run, so plan your turn early.',
    'When the run ends, tap the board or press Space to restart and chase a new personal best.',
  ],
  tips: [
    'Turn early and in pairs: two quick taps make a neat corner that keeps the snake away from the walls.',
    'Long straight sweeps along the outer edge build a tidy coil, so the next orb is always a short safe trip away.',
    'Once the snake is long, let the tail follow your old path — never cross your own body near the centre of the board.',
  ],
  faq: [
    {
      q: 'Is Neon Snake free to play?',
      a: 'Yes. Neon Snake is completely free, runs right in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'Can I play Neon Snake on my phone?',
      a: 'Yes. Swipe up, down, left or right anywhere on the board to steer. The grid and the snake resize to fit your screen.',
    },
    {
      q: 'Does Neon Snake get faster?',
      a: 'Yes. Every orb you eat adds one segment and nudges the speed up, so the first minute is calm and the last minute is chaos.',
    },
  ],
  products: ['fidget-cube'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'keys', keys: ['ArrowRight'] },
  clip: {
    duration: 18,
    hook: 'One glowing snake. Three snacks. Zero brakes.',
    steps: [
      { at: 0.9, type: 'key', key: 'ArrowRight' },
      { at: 1.9, type: 'key', key: 'ArrowDown' },
      { at: 2.9, type: 'key', key: 'ArrowLeft' },
      { at: 3.9, type: 'key', key: 'ArrowUp' },
      { at: 5.0, type: 'key', key: 'ArrowRight' },
      { at: 6.2, type: 'key', key: 'ArrowUp' },
      { at: 7.6, type: 'key', key: 'ArrowLeft' },
      { at: 9.0, type: 'key', key: 'ArrowDown' },
      { at: 10.6, type: 'key', key: 'ArrowRight' },
      { at: 13.0, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.6, text: 'Neon glow…' },
      { at: 6.0, text: 'Om nom nom' },
      { at: 12.0, text: 'Can you beat it?' },
    ],
  },
  keywords: ['neon snake game', 'classic snake online', 'snake game browser', 'play snake on phone'],
};

export default meta;

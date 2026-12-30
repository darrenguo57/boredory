import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'flap-dash',
  title: 'Flap Dash',
  category: 'classic',
  accent: '#64d2ff',
  glyph: 'sparkle',
  tagline: 'Tap to flap, thread the glowing pillars and chase a new high score.',
  description:
    'Flap Dash is a free browser arcade game: tap or click to flap a round bird through glowing pillars as day turns to night. No download, works on phone.',
  controls: 'Click, tap or press Space to flap',
  mode: 'score',
  inspiredBy: 'Flappy Bird',
  howTo: [
    'Click, tap or press Space to flap your wings — every flap gives the bird a small upward boost before gravity pulls it back down.',
    'Fly through the gaps between the glowing pillars without touching them, the ceiling or the ground.',
    'Each pillar pair you pass adds one point to your score, and the sky slowly rolls from bright day to sunset to a starry night.',
    'Touch anything solid and the run ends: tap the screen or press Space to take off again straight away.',
  ],
  tips: [
    'Tap in a steady rhythm instead of mashing — three or four small flaps hold the bird at the same height.',
    'Aim for the middle of each gap and watch the next pillar rather than the one you are passing.',
    'When the bird starts dropping fast, one extra tap is enough: big panicked flurries push you toward the ceiling.',
  ],
  faq: [
    {
      q: 'Is Flap Dash free to play?',
      a: 'Yes. Flap Dash is completely free, runs right in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'Can I play Flap Dash on my phone?',
      a: 'Yes. Tap anywhere on the screen to flap. The sky, the pillars and the bird all scale to fit your phone or tablet.',
    },
    {
      q: 'Why does the sky change colour in Flap Dash?',
      a: 'The scene slowly cycles through a bright day, a warm sunset and a starry night to keep long runs interesting. It is purely visual and does not change the difficulty.',
    },
  ],
  products: ['bouncy-balls'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 18,
    hook: 'Day, sunset, night — just keep flapping.',
    steps: [
      { at: 1.2, type: 'click', x: 0.5, y: 0.5 },
      { at: 1.8, type: 'click', x: 0.5, y: 0.5 },
      { at: 2.4, type: 'click', x: 0.5, y: 0.5 },
      { at: 3.0, type: 'click', x: 0.5, y: 0.5 },
      { at: 3.6, type: 'click', x: 0.5, y: 0.5 },
      { at: 4.2, type: 'click', x: 0.5, y: 0.5 },
      { at: 4.8, type: 'click', x: 0.5, y: 0.5 },
      { at: 5.4, type: 'click', x: 0.5, y: 0.5 },
      { at: 6.0, type: 'click', x: 0.5, y: 0.5 },
      { at: 12.5, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.4, text: 'Tap, tap, tap…' },
      { at: 5.0, text: 'Thread the pillars' },
      { at: 10.0, text: 'Golden hour ☀️' },
    ],
  },
  keywords: ['flappy bird style game', 'flap dash game', 'one tap arcade game', 'free flappy game online'],
};

export default meta;

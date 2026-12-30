import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'ragdoll-throw',
  title: 'Ragdoll Fling',
  category: 'physics',
  accent: '#ff9f0a',
  glyph: 'smile',
  tagline: 'Grab the clumsy ragdoll, drag back and fling it wall to wall.',
  description: 'Drag and fling a floppy ragdoll around a bouncy room, count the bonks and chase your best distance. Free browser physics game, no download, works on phone.',
  controls: 'Drag the ragdoll and release to fling',
  mode: 'score',
  howTo: [
    'Press and hold on the ragdoll, drag back like a slingshot and release to fling it.',
    'Each wall, ceiling and floor hit counts as a bonk — harder impacts make bigger stars.',
    'Watch the meter: your fling distance and bonk count update live in the top-left badge.',
    'When the ragdoll settles it walks back on its own, or press R or tap the Reset chip.',
  ],
  tips: [
    'A short pull straight up sends it high; a long sideways pull plus the ceiling gets more bonks.',
    'Aim for the corner — the ragdoll bounces between two walls and racks up several bonks per throw.',
    'Fling from up high so gravity adds speed before the first bounce.',
  ],
  faq: [
    { q: 'Is Ragdoll Fling free to play?', a: 'Yes. Ragdoll Fling is a free, original ragdoll physics game in your browser — no download, no account, no ads inside the game.' },
    { q: 'How do I get more bonks?', a: 'Pull the ragdoll further before releasing and aim at the corners. Every solid hit on a wall, the ceiling or the floor adds a bonk to your total.' },
    { q: 'Can I play Ragdoll Fling on my phone?', a: 'Yes. Touch and hold the ragdoll, drag back with your thumb and let go to fling. The room and ragdoll scale to fit any screen.' },
  ],
  products: ['stress-ball-set'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'flick', x: 0.45, y: 0.55, toX: 0.85, toY: 0.25 },
  clip: {
    duration: 18,
    hook: 'Bonk. Bonk. Bonk.',
    steps: [
      { at: 1.2, type: 'drag', x: 0.44, y: 0.56, toX: 0.2, toY: 0.62, dur: 0.5 },
      { at: 2.2, type: 'drag', x: 0.44, y: 0.56, toX: 0.85, toY: 0.4, dur: 0.4 },
      { at: 7.5, type: 'drag', x: 0.44, y: 0.56, toX: 0.25, toY: 0.2, dur: 0.45 },
      { at: 13, type: 'drag', x: 0.44, y: 0.56, toX: 0.8, toY: 0.2, dur: 0.4 },
      { at: 17, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Poor little guy…' },
      { at: 2.6, text: 'BONK!' },
      { at: 8, text: 'One more fling' },
    ],
  },
  keywords: ['ragdoll game', 'ragdoll throw', 'fling game online', 'physics stress relief game'],
};

export default meta;

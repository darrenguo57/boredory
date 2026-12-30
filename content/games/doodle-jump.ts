import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'doodle-jump',
  title: 'Sky Hopper',
  category: 'classic',
  accent: '#30d158',
  glyph: 'arrow',
  tagline: 'Bounce ever higher, steer left and right, and never look down.',
  description:
    'Sky Hopper is a free browser arcade game: bounce your way up endless platforms, grab springs and dodge crumbles. No download, plays on phone.',
  controls: 'Arrow keys / A D or tap left-right half to steer',
  mode: 'score',
  inspiredBy: 'Doodle-jump style endless bouncers',
  howTo: [
    'Your hopper bounces on its own — it leaps higher every time it lands on a platform.',
    'Hold ArrowLeft / ArrowRight (or A / D) to move sideways; on a phone tap or drag the left or right half of the screen.',
    'Land on moving, crumbling and spring platforms to climb higher — springs launch you way above the rest.',
    'If you drop below the bottom of the screen the run ends. Press Space or tap to bounce back in.',
  ],
  tips: [
    'Steer lightly: short taps keep you lined up over the next platform instead of overshooting it.',
    'Springs are worth chasing — one spring bounce can skip several platform gaps at once.',
    'Crumbling platforms fall away after a single bounce, so land on them and steer off quickly.',
  ],
  faq: [
    {
      q: 'Is Sky Hopper free to play?',
      a: 'Yes. Sky Hopper is completely free, runs right in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'Can I play Sky Hopper on my phone?',
      a: 'Yes. Tap or hold the left or right half of the screen to steer your hopper. The platforms, sky and character all scale to fit your display.',
    },
    {
      q: 'How is my score counted in Sky Hopper?',
      a: 'Every metre you climb adds to your height score. Your best height is saved in your browser so you can chase it again later.',
    },
  ],
  products: ['bouncy-balls'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'keys', keys: ['ArrowRight'] },
  clip: {
    duration: 18,
    hook: 'Just keep bouncing…',
    steps: [
      { at: 1.4, type: 'key', key: 'ArrowRight', dur: 0.7 },
      { at: 2.5, type: 'key', key: 'ArrowLeft', dur: 0.6 },
      { at: 3.6, type: 'key', key: 'ArrowRight', dur: 0.6 },
      { at: 5.2, type: 'key', key: 'ArrowLeft', dur: 0.7 },
      { at: 6.6, type: 'key', key: 'ArrowRight', dur: 0.8 },
      { at: 8.6, type: 'key', key: 'ArrowLeft', dur: 0.6 },
      { at: 10.4, type: 'key', key: 'ArrowRight', dur: 0.7 },
      { at: 12.6, type: 'key', key: 'ArrowLeft', dur: 0.5 },
      { at: 14.5, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 2, text: 'Bounce to the sky' },
      { at: 9, text: "Don't look down" },
    ],
  },
  keywords: ['doodle jump style game', 'endless bouncing game', 'sky hopper arcade', 'free jumper game online'],
};

export default meta;

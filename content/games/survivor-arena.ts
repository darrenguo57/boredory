import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'survivor-arena',
  title: 'Survivor Arena',
  category: 'roguelite',
  accent: '#bf5af2',
  glyph: 'shield',
  tagline: 'Survive 3 minutes of slime hordes — auto-fire, grab gems, pick upgrades.',
  description: 'Survive three minutes of slime hordes in a free browser roguelite. Auto-fire, collect XP gems, pick upgrades and face the boss. No download, phone friendly.',
  controls: 'WASD / arrows or drag to move — you fire automatically',
  mode: 'challenge',
  inspiredBy: 'Vampire Survivors-style horde survival',
  howTo: [
    'Move with WASD, the arrow keys, or by dragging anywhere on screen (hold to walk toward your finger).',
    'Your wizard fires at the nearest slime automatically — focus on dodging the horde.',
    'Slain slimes drop glowing XP gems; walk near them to pull them in and fill the level bar.',
    'Each level-up pauses the action and offers three upgrades — click one or press 1, 2 or 3. Survive 3:00 to win.',
  ],
  tips: [
    'Kite the horde in wide circles instead of running straight — slimes bunch up and your shots line them up.',
    'Piercing Rune plus Split Shot melts tight packs of slimes far faster than Orbit Guard alone.',
    'The Arena King boss appears at 2:30. Keep a healthy heart count before then; you do not have to kill it, just survive.',
  ],
  faq: [
    { q: 'Is Survivor Arena free to play?', a: 'Yes. Survivor Arena is a completely free browser roguelite — no download, no account and no install. Open the page and the run starts instantly.' },
    { q: 'Can I play Survivor Arena on my phone?', a: 'Yes. Touch and drag anywhere on the canvas to move — drag from a point for a virtual joystick, or simply hold your thumb down to walk toward it. Your wizard fires on its own.' },
    { q: 'How long is one run of Survivor Arena?', a: 'A full run lasts three minutes, with a boss arriving at 2:30. If you fall early, tap anywhere on the summary to restart instantly with a fresh build.' },
  ],
  products: ['stress-ball-set', 'slime-kit', 'fidget-spinner'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'keys', keys: ['ArrowRight', 'ArrowDown'] },
  clip: {
    duration: 18,
    hook: 'One wizard blob vs. a slime army.',
    steps: [
      { at: 1.0, type: 'key', key: 'ArrowRight', dur: 0.7 },
      { at: 2.0, type: 'key', key: 'ArrowDown', dur: 0.7 },
      { at: 3.2, type: 'key', key: 'ArrowLeft', dur: 0.8 },
      { at: 4.6, type: 'key', key: 'ArrowUp', dur: 0.7 },
      { at: 6.2, type: 'drag', x: 0.3, y: 0.65, toX: 0.72, toY: 0.4, dur: 1.0 },
      { at: 8.4, type: 'click', x: 0.5, y: 0.5 },
      { at: 9.6, type: 'drag', x: 0.65, y: 0.55, toX: 0.28, toY: 0.68, dur: 1.1 },
      { at: 12.0, type: 'key', key: 'ArrowLeft', dur: 1.0 },
      { at: 14.0, type: 'drag', x: 0.4, y: 0.4, toX: 0.78, toY: 0.68, dur: 1.2 },
      { at: 16.4, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 2.4, text: 'Slimes incoming…' },
      { at: 7.6, text: 'Level up — pick an upgrade' },
      { at: 13, text: 'Just one more level…' },
    ],
  },
  keywords: ['survivor arena game', 'browser roguelite', 'vampire survivors style online', 'horde survival game'],
};

export default meta;

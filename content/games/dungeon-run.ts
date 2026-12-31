import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'dungeon-run',
  title: 'Dungeon Run',
  category: 'roguelite',
  accent: '#5e5ce6',
  glyph: 'cube',
  tagline: 'Slash through 15 torch-lit rooms, beat a boss every 5 floors, spend gold at the merchant.',
  description: 'Slash through 15 torch-lit dungeon rooms in a free browser roguelite. Boss floors every 5 rooms, relics and a merchant shop. No download, phone friendly.',
  controls: 'WASD / arrows or drag to move — auto-slash',
  mode: 'challenge',
  inspiredBy: 'Room-based dungeon roguelites',
  howTo: [
    'Move with WASD, the arrow keys, or by dragging anywhere on screen — your little knight swings at the nearest monster automatically.',
    'Clear every monster in a room to open all four doors and make a treasure chest appear.',
    'Walk over the chest for gold or a heart, then step up to the merchant to spend your gold before taking a door.',
    'Every third room offers a relic — bosses guard rooms 5, 10 and 15. Clear all 15 rooms to win.',
  ],
  tips: [
    'Circle away while your slash cools down: the swing hits everything in a wide arc, so bunch monsters together before letting it rip.',
    'Gold is banked even when you fall — every 100 banked gold gives a Legacy bonus of +1 starting heart on future runs.',
    'Vampiric Edge plus Battle Fury lets you stand in a crowd and out-heal the chip damage in the last rooms.',
  ],
  faq: [
    { q: 'Is Dungeon Run free to play?', a: 'Yes. Dungeon Run is a free browser roguelite with no download, no account and no ads to unlock rooms. Open the page and your run starts right away.' },
    { q: 'Can I play Dungeon Run on my phone?', a: 'Yes. Drag anywhere on the screen as a virtual joystick or hold your thumb down to walk toward it. Your knight swings its sword on its own, so one thumb is enough.' },
    { q: 'Does my gold carry over between runs?', a: 'Yes. Gold you collect is banked in your browser and every 100 banked gold unlocks a Legacy bonus of +1 starting heart on your next runs — even after you fall.' },
  ],
  products: ['fidget-cube', 'jigsaw-puzzle'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'keys', keys: ['ArrowRight'] },
  clip: {
    duration: 18,
    hook: 'One tiny knight. Fifteen torch-lit rooms — and three bosses.',
    steps: [
      { at: 1.0, type: 'key', key: 'ArrowRight', dur: 0.8 },
      { at: 2.4, type: 'drag', x: 0.3, y: 0.5, toX: 0.64, toY: 0.5, dur: 1.0 },
      { at: 3.9, type: 'key', key: 'ArrowRight', dur: 0.9 },
      { at: 5.4, type: 'key', key: 'ArrowLeft', dur: 0.7 },
      { at: 6.6, type: 'key', key: 'ArrowUp', dur: 0.6 },
      { at: 7.8, type: 'key', key: 'ArrowDown', dur: 0.6 },
      { at: 9.2, type: 'key', key: 'ArrowRight', dur: 0.9 },
      { at: 11.0, type: 'click', x: 0.5, y: 0.5 },
      { at: 13.0, type: 'key', key: 'ArrowDown', dur: 0.8 },
      { at: 15.0, type: 'key', key: 'ArrowRight', dur: 1.0 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 2.4, text: 'Auto-slash!' },
      { at: 8.6, text: 'Every 3 rooms: a relic' },
      { at: 13, text: 'Deeper…' },
    ],
  },
  keywords: ['dungeon run game', 'browser roguelite', 'dungeon crawler online', 'roguelike free no download'],
};

export default meta;

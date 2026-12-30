import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'put-out-the-sun',
  title: 'Put Out The Sun',
  category: 'roguelite',
  accent: '#ff9f0a',
  glyph: 'sun',
  tagline: 'Spray the sun with dark matter until it sputters out — then eclipse it.',
  description: 'Put Out The Sun is a free incremental clicker: spray dark matter, buy upgrades, extinguish the sun and pick eclipse boosts. Instant play on phone or desktop.',
  controls: 'Tap anywhere to spray, tap upgrades to buy',
  mode: 'challenge',
  inspiredBy: 'Put Out The Sun incremental games',
  howTo: [
    'Tap or click anywhere to spray a blast of dark matter at the sun — every tap drains its brightness and earns Coolant.',
    'Spend Coolant on the four upgrades along the bottom: Auto Sprayer, Ice Drill, Conveyor and Turret.',
    'When the sun hits 0% it is extinguished — pick one of three dark blessings to power up the next cycle.',
    'Each cycle raises your Eclipse multiplier, so the next sun goes out faster. Push for the highest stage.',
  ],
  tips: [
    'Ice Drill pays for itself: bigger sprays drain more sun and earn more Coolant at the same time.',
    'Balance clicks and passive DPS — Turrets keep draining the sun while you save Coolant for the next upgrade.',
    'Twin Suns doubles click power forever while Eclipse Surge lifts every source at once; mix them for runaway cycles.',
  ],
  faq: [
    { q: 'Is Put Out The Sun free to play?', a: 'Yes. Put Out The Sun is a free browser incremental game with no download, no ads inside the game and no account needed.' },
    { q: 'Can I play Put Out The Sun on my phone?', a: 'Yes. Tap anywhere on the sky to spray the sun and tap the upgrade cards along the bottom. The layout adapts to phones in portrait or landscape.' },
    { q: 'Does progress save between visits?', a: 'Your best stage is saved in your browser, so you can come back and try to beat it. Each run starts fresh from an eclipse multiplier of ×1.' },
  ],
  products: ['lava-lamp', 'fidget-cube'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 18,
    hook: 'What if you could just… turn it off?',
    steps: [
      { at: 1.2, type: 'click', x: 0.5, y: 0.45 },
      { at: 1.9, type: 'click', x: 0.48, y: 0.5 },
      { at: 2.6, type: 'click', x: 0.52, y: 0.44 },
      { at: 3.6, type: 'click', x: 0.5, y: 0.5 },
      { at: 5.0, type: 'click', x: 0.28, y: 0.86 },
      { at: 6.4, type: 'click', x: 0.5, y: 0.46 },
      { at: 7.2, type: 'click', x: 0.46, y: 0.52 },
      { at: 8.2, type: 'click', x: 0.52, y: 0.48 },
      { at: 10.5, type: 'click', x: 0.5, y: 0.5 },
      { at: 14.0, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Spray it dark…' },
      { at: 5, text: 'Buy Ice Drill ⚡' },
      { at: 10, text: 'Sun extinguished! 🌑' },
    ],
  },
  keywords: ['put out the sun game', 'incremental clicker online', 'idle sun clicker', 'free idle game browser'],
};

export default meta;

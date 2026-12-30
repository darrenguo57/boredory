import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'gold-miner',
  title: 'Gold Miner',
  category: 'classic',
  accent: '#ffd60a',
  glyph: 'star',
  tagline: 'Swing the claw, time your drop, and haul up gold before the clock runs out.',
  description: 'Swing the claw to grab gold, diamonds and mystery bags before time runs out. Play Gold Miner free in your browser, no download, on phone or desktop.',
  controls: 'Click, tap or press Space to drop the claw',
  mode: 'levels',
  inspiredBy: 'Classic gold-mining arcade games',
  howTo: [
    'Click, tap or press Space to fire the claw along the rope’s current swing angle.',
    'The claw grabs the first object it touches and reels back — heavy rocks crawl up slowly.',
    'Reach the gold quota before the timer hits zero to clear the level and move on.',
    'Grab diamonds for 600, open mystery bags for a surprise payout, and let TNT swing past.',
  ],
  tips: [
    'Diamonds are worth 600 — worth waiting a full swing for, since they reel in fast and light.',
    'Ignore heavy rocks unless you have spare time: they crawl back up and pay almost nothing.',
    'Tap anywhere on the screen to drop the claw, so the whole canvas is one big button on a phone.',
  ],
  faq: [
    {
      q: 'Is Gold Miner free to play?',
      a: 'Yes. Gold Miner is completely free, runs right in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'Can I play Gold Miner on my phone?',
      a: 'Yes. Tap anywhere on the canvas to launch the claw and play with one thumb. The mine, objects, timer and quota all resize to fit your screen.',
    },
    {
      q: 'What happens if I grab a TNT stick?',
      a: 'TNT explodes, destroys every object near it and costs you 100 gold, so time your drop and let the claw swing past it.',
    },
  ],
  products: ['bouncy-balls'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 2 },
  clip: {
    duration: 18,
    hook: 'Wait for the swing…',
    steps: [
      { at: 1.2, type: 'click', x: 0.5, y: 0.5 },
      { at: 4.2, type: 'click', x: 0.5, y: 0.5 },
      { at: 6.6, type: 'click', x: 0.5, y: 0.5 },
      { at: 9.0, type: 'click', x: 0.5, y: 0.5 },
      { at: 11.4, type: 'click', x: 0.5, y: 0.5 },
      { at: 13.8, type: 'click', x: 0.5, y: 0.5 },
      { at: 16.0, type: 'click', x: 0.5, y: 0.5 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 4.5, text: 'Grab the gold!' },
      { at: 11, text: 'Diamonds = 600 💎' },
    ],
  },
  keywords: ['gold miner game', 'gold miner online free', 'claw grabbing game', 'mining arcade game'],
};

export default meta;

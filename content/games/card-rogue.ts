import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'card-rogue',
  title: 'Card Rogue',
  category: 'roguelite',
  accent: '#ff9f0a',
  glyph: 'dice',
  tagline: 'Tap, strike, combo — a tiny deckbuilder crawl in five floors.',
  description: 'Play a free browser deckbuilder roguelite: tap cards to strike, guard and combo through 5 floors of monsters, then pick a relic. No download, works on phone.',
  controls: 'Tap a card, then tap the arena',
  mode: 'challenge',
  inspiredBy: 'Slay-the-Spire-style deckbuilders',
  howTo: [
    'Tap a card in your hand to select it, then tap the arena (or an enemy) to play it on the first living enemy.',
    'Or skip selecting: tap anywhere in the central arena to auto-play your first playable card.',
    'Spend up to 3 energy per turn, then hit End Turn (or press Space) to let the enemies act and draw a new hand.',
    'Clear all enemies to pick a relic, climb through 5 floors and beat the Colossus to win.',
  ],
  tips: [
    'Play a Strike before a Combo: Combo hits twice for 4 damage each only if a Strike landed this turn.',
    'Guard on the turn an enemy is about to attack — block soaks damage until your next turn starts.',
    'Charge costs no energy and gives +2 energy next turn, so it is almost always worth squeezing in.',
  ],
  faq: [
    { q: 'Is Card Rogue free to play?', a: 'Yes. Card Rogue is a free browser deckbuilder roguelite — no download, no account, no sign-up. Just tap and play.' },
    { q: 'Can I play Card Rogue on my phone?', a: 'Yes. Everything is drawn on one canvas and scales to your screen: tap a card, tap the arena, tap End Turn. It plays fine in portrait or landscape.' },
    { q: 'How long is one run of Card Rogue?', a: 'A full run is five floors and usually takes two to four minutes. Lose and you can restart instantly to try a different relic pick.' },
  ],
  products: ['fidget-cube', 'stress-ball-set'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 18,
    hook: 'One tap = one card. Let’s build a combo.',
    steps: [
      { at: 1.5, type: 'click', x: 0.5, y: 0.56 },
      { at: 3.2, type: 'click', x: 0.5, y: 0.56 },
      { at: 4.9, type: 'click', x: 0.5, y: 0.56 },
      { at: 6.6, type: 'click', x: 0.5, y: 0.56 },
      { at: 8.8, type: 'click', x: 0.9, y: 0.91 },
      { at: 11.2, type: 'click', x: 0.5, y: 0.56 },
      { at: 12.8, type: 'click', x: 0.5, y: 0.56 },
      { at: 14.4, type: 'click', x: 0.5, y: 0.56 },
      { at: 16.2, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Strike, Guard, Charge…' },
      { at: 6, text: 'Combo ×2! 💥' },
      { at: 9, text: 'End turn — brace!' },
    ],
  },
  keywords: ['deckbuilder roguelite', 'card rogue game', 'free deckbuilding game online', 'turn based card battle'],
};

export default meta;

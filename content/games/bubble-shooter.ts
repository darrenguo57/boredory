import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'bubble-shooter',
  title: 'Bubble Shooter',
  category: 'classic',
  accent: '#bf5af2',
  glyph: 'bubbles',
  tagline: 'Aim, bounce and pop three or more bubbles of the same colour to clear the board.',
  description:
    'Aim, bounce off the walls and match three bubbles of the same colour to pop them. Free Bubble Shooter in your browser — no download, desktop and phone.',
  controls: 'Move to aim, click, tap or Space to shoot',
  mode: 'levels',
  inspiredBy: 'Bubble Shooter (Puzzle Bobble)',
  howTo: [
    'Move your pointer or finger to aim the launcher — the dotted line previews the shot, including bounces off the side walls.',
    'Click, tap or press Space to fire the loaded bubble. It sticks to the ceiling or to the first bubble it touches.',
    'Match three or more bubbles of the same colour to pop them; any bubbles left hanging with no link to the ceiling drop for bonus points.',
    'Every few shots a new row pushes down from the top. Clear the board to beat the level and never let bubbles cross the danger line.',
  ],
  tips: [
    'Bank shots off the side walls to reach pockets that a straight shot can never get to.',
    'Pop the bubbles that hold a cluster up and the whole cluster falls for bonus points.',
    'Watch the charge bar under the score — it shows how many shots are left before the next row pushes down.',
  ],
  faq: [
    {
      q: 'Is Bubble Shooter free to play?',
      a: 'Yes. Bubble Shooter is completely free, runs right in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'Can I play Bubble Shooter on my phone?',
      a: 'Yes. Touch and drag to aim, then tap to shoot. The bubble grid and the launcher resize to fit your screen.',
    },
    {
      q: 'How do I clear a level in Bubble Shooter?',
      a: 'Pop every bubble on the board. Match three or more of the same colour to burst them, and any bubbles disconnected from the ceiling fall away by themselves.',
    },
  ],
  products: ['bouncy-balls', 'stress-ball-set'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 2 },
  clip: {
    duration: 18,
    hook: 'Aim, bounce, pop!',
    steps: [
      { at: 1.4, type: 'click', x: 0.5, y: 0.5 },
      { at: 2.4, type: 'click', x: 0.42, y: 0.4 },
      { at: 3.4, type: 'click', x: 0.58, y: 0.4 },
      { at: 4.6, type: 'click', x: 0.3, y: 0.45 },
      { at: 5.8, type: 'click', x: 0.7, y: 0.45 },
      { at: 7.0, type: 'click', x: 0.2, y: 0.35 },
      { at: 8.2, type: 'click', x: 0.8, y: 0.35 },
      { at: 9.6, type: 'click', x: 0.5, y: 0.5 },
      { at: 11.2, type: 'click', x: 0.36, y: 0.5 },
      { at: 13.0, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.2, text: 'Aim…' },
      { at: 4.5, text: 'Pop pop pop!' },
      { at: 11.0, text: 'Watch them fall' },
    ],
  },
  keywords: ['bubble shooter game', 'bubble shooter free online', 'match 3 bubble game', 'play bubble shooter on phone'],
};

export default meta;

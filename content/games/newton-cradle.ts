import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'newton-cradle',
  title: "Newton's Cradle",
  category: 'physics',
  accent: '#af52de',
  glyph: 'cradle',
  tagline: 'Pull back the end ball, let go, and watch momentum click through the row.',
  description: "Drag an end ball, release, and watch momentum click through five steel balls in a realistic Newton's cradle. Free browser physics toy, no download.",
  controls: 'Drag an end ball and release',
  mode: 'relax',
  inspiredBy: "Newton's cradle desk toy",
  howTo: [
    'Press and drag anywhere on the left half of the screen to pull the left end ball, or the right half to pull the right one.',
    'Release to let it swing — momentum clicks through the row and kicks the opposite ball out.',
    'Click without dragging to give an end ball a gentle nudge.',
    'Every collision counts as a click; keep swinging to beat your best click total.',
  ],
  tips: [
    'Pull the ball almost to the edge for a bigger swing and more clicks per release.',
    'Pull the right ball inward to push the whole row and pop the left ball out.',
    'Wait for the swing to slow, then grab the flying ball mid-air for a clean release.',
  ],
  faq: [
    { q: "Is Newton's Cradle free to play?", a: "Yes. Newton's Cradle is a free browser physics toy with no download, sign-up or account needed." },
    { q: "Can I play Newton's Cradle on my phone?", a: 'Yes. Drag anywhere on the left half of the screen to pull the left ball, or the right half for the right ball, then lift your finger to release.' },
    { q: "How does Newton's Cradle count clicks?", a: 'Every collision where one ball passes momentum to the next adds a click. Your best click total is saved in your browser.' },
  ],
  products: ['newton-cradle'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.4, y: 0.6, toX: 0.15, toY: 0.6 },
  clip: {
    duration: 18,
    hook: 'Pull. Release. Click.',
    steps: [
      { at: 1.2, type: 'drag', x: 0.4, y: 0.6, toX: 0.2, toY: 0.6, dur: 0.6 },
      { at: 4.2, type: 'drag', x: 0.6, y: 0.6, toX: 0.82, toY: 0.6, dur: 0.6 },
      { at: 7.2, type: 'drag', x: 0.4, y: 0.6, toX: 0.14, toY: 0.6, dur: 0.5 },
      { at: 10.0, type: 'drag', x: 0.6, y: 0.6, toX: 0.86, toY: 0.6, dur: 0.5 },
      { at: 12.5, type: 'click', x: 0.4, y: 0.6 },
      { at: 14.5, type: 'click', x: 0.6, y: 0.6 },
      { at: 16.2, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.2, text: 'Pull the end ball…' },
      { at: 2.4, text: 'Release!' },
      { at: 7, text: 'Momentum clicks through' },
      { at: 12.5, text: 'Tap to nudge' },
    ],
  },
  keywords: ['newtons cradle game', 'newton cradle online', 'physics toy game', 'momentum simulation'],
};

export default meta;

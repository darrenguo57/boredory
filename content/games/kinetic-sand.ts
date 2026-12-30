import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'kinetic-sand',
  title: 'Kinetic Sand',
  category: 'satisfying',
  accent: '#e0a458',
  glyph: 'sand',
  tagline: 'Carve soft grooves, bright ridges and clean stamps into a tray of kinetic sand with your fingertip.',
  description:
    'Drag through a tray of kinetic sand to carve grooves, smooth ridges and press stamps. Free browser sand toy, no download, works on phone and desktop.',
  controls: 'Drag to carve',
  mode: 'relax',
  howTo: [
    'Press and drag anywhere on the sand to carve a groove — drag slowly for a deep trench with bright ridges.',
    'Pick a tool chip along the top: Rake for deep grooves, Smoother to flatten ridges, Press to stamp flat patches.',
    'Tap Smooth to melt every groove away and hand you a fresh, gently rippled tray.',
    'There is no timer and nothing to lose — play with speed, direction and tool combinations for as long as you like.',
  ],
  tips: [
    'Drag slowly to pile sand into bright ridges, then switch to Smoother and lightly brush across them for soft waves.',
    'Cross two grooves: the sand piles up where they meet, catching the light like a real dune.',
    'Use Press to stamp a row of flat tiles first, then carve thin Rake lines between them for crisp contrast.',
  ],
  faq: [
    {
      q: 'Is Kinetic Sand free to play?',
      a: 'Yes. Kinetic Sand is a free browser toy — no download, no account and no sign-up required.',
    },
    {
      q: 'Does Kinetic Sand work on my phone?',
      a: 'Yes. Drag a fingertip across the tray to carve. The tray, the sand grain and the tool chips all resize to fit any screen.',
    },
    {
      q: 'How do I reset the sand tray?',
      a: 'Tap the Smooth chip at the top right of the tray. It melts every groove and ridge back into a fresh, gently rippled surface.',
    },
  ],
  products: ['kinetic-sand'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.25, y: 0.4, toX: 0.75, toY: 0.55 },
  clip: {
    duration: 18,
    hook: 'Sound on — feel the sand…',
    steps: [
      { at: 1.5, type: 'drag', x: 0.2, y: 0.35, toX: 0.8, toY: 0.4, dur: 1.4 },
      { at: 3.6, type: 'drag', x: 0.75, y: 0.5, toX: 0.25, toY: 0.56, dur: 1.2 },
      { at: 5.4, type: 'drag', x: 0.3, y: 0.68, toX: 0.7, toY: 0.72, dur: 1.0 },
      { at: 7.6, type: 'click', x: 0.42, y: 0.047 },
      { at: 8.4, type: 'drag', x: 0.28, y: 0.3, toX: 0.72, toY: 0.3, dur: 1.4 },
      { at: 10.6, type: 'click', x: 0.875, y: 0.047 },
      { at: 12.4, type: 'click', x: 0.11, y: 0.047 },
      { at: 13.2, type: 'drag', x: 0.25, y: 0.3, toX: 0.75, toY: 0.5, dur: 1.6 },
      { at: 15.6, type: 'drag', x: 0.75, y: 0.62, toX: 0.25, toY: 0.42, dur: 1.4 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.8, text: 'Drag to carve' },
      { at: 7.5, text: 'Try the Press tool' },
      { at: 10.5, text: 'Smooth reset' },
      { at: 13, text: 'Fresh grooves' },
    ],
  },
  keywords: ['kinetic sand game', 'virtual sand tray', 'sand drawing game online', 'kinetic sand simulator'],
};

export default meta;

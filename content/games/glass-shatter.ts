import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'glass-shatter',
  title: 'Smash Glass',
  category: 'satisfying',
  accent: '#64d2ff',
  glyph: 'target',
  tagline: 'Click the glass, spread the cracks and smash the whole pane to pieces — four hits and it blows.',
  description:
    'Click a glass pane to crack it, then smash it into falling shards in four hits. Free browser stress-relief game, no download, works on phone and desktop.',
  controls: 'Click to crack, 4 hits to smash',
  mode: 'score',
  howTo: [
    'Click or tap anywhere on the glass pane to land a hit — every hit sends a fresh web of cracks racing outward.',
    'Each spot you strike keeps its own spiderweb, so move your hits around the pane to weaken it everywhere.',
    'The fourth hit shatters the pane into shimmering polygon shards that tumble down the screen.',
    'A brand-new pane drops in a moment later — smash as many as you like and watch your Smashed counter climb.',
  ],
  tips: [
    'Hit four different corners first — when the pane finally goes, the shards fly outward in every direction.',
    'Listen for the crack pitch rising with each hit; the fourth one always lands with a full glass crash.',
    'Turn sound on and try slow, deliberate hits for the most satisfying crack-then-shatter rhythm.',
  ],
  faq: [
    {
      q: 'Is Smash Glass free to play?',
      a: 'Yes. Smash Glass is a free browser game that runs instantly — no download, no account and no sign-up.',
    },
    {
      q: 'How many clicks does it take to smash the glass?',
      a: 'Four hits anywhere on the pane. Each click adds a new set of cracks; the fourth hit shatters the whole pane into falling shards, and a fresh one drops in shortly after.',
    },
    {
      q: 'Can I smash glass on my phone?',
      a: 'Yes. Tap the pane with your finger — every tap leaves cracks and four taps smash it. The pane, frame and shards scale to fit your screen.',
    },
  ],
  products: ['stress-ball-set'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 4 },
  clip: {
    duration: 16,
    hook: 'Four clicks is all it takes…',
    steps: [
      { at: 1.2, type: 'click', x: 0.5, y: 0.5 },
      { at: 2.6, type: 'click', x: 0.3, y: 0.36 },
      { at: 4.0, type: 'click', x: 0.72, y: 0.42 },
      { at: 5.4, type: 'click', x: 0.52, y: 0.66 },
      { at: 6.2, type: 'wait' },
      { at: 8.6, type: 'click', x: 0.42, y: 0.55 },
      { at: 9.8, type: 'click', x: 0.62, y: 0.4 },
      { at: 11.0, type: 'click', x: 0.34, y: 0.62 },
      { at: 12.2, type: 'click', x: 0.6, y: 0.6 },
      { at: 12.8, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.1, text: 'Crack…' },
      { at: 5.2, text: 'One more!' },
      { at: 6.3, text: 'Shatter ✨' },
    ],
  },
  keywords: ['smash glass game', 'break glass online', 'glass cracking game', 'stress relief smash game'],
};

export default meta;

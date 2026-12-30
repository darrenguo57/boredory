import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'fidget-spinner',
  title: 'Fidget Spinner',
  category: 'fidget',
  accent: '#8b5cf6',
  glyph: 'spinner',
  tagline: 'Flick it, spin it, chase the RPM — a silky metal tri-spinner with ticking bearings.',
  description: 'Flick a virtual fidget spinner and watch the RPM climb. Drag to spin, hear the bearings tick faster and beat your best speed. Free browser game, no download.',
  controls: 'Drag anywhere to flick',
  mode: 'relax',
  inspiredBy: 'Metal bearing fidget spinners',
  howTo: [
    'Press and drag anywhere around the spinner to flick it into motion.',
    'Sweep fast around the centre — the quicker the drag, the more torque you transfer.',
    'Release to let it coast while the bearing ticks speed up and rise in pitch.',
    'Watch the RPM badge and keep flicking to beat your best speed.',
  ],
  tips: [
    'Long arcs near the outer blades transfer far more spin than short jabs.',
    'Flick straight across the centre for a slingshot-style spin.',
    'Turn sound on: the ticking turns into a whirr as the RPM climbs.',
  ],
  faq: [
    { q: 'Is Fidget Spinner free to play?', a: 'Yes. Fidget Spinner is completely free, runs right in your browser and needs no download, account or sign-up.' },
    { q: 'Can I play Fidget Spinner on my phone?', a: 'Yes. Drag a thumb around or across the spinner and it responds to your flick speed. The toy scales to fit any screen.' },
    { q: 'How do I get a higher RPM?', a: 'Drag faster and farther from the centre, then release while you are still moving. Faster flicks carry more angular momentum, so the spinner coasts longer.' },
  ],
  products: ['fidget-spinner', 'magnetic-rings'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'flick', x: 0.3, y: 0.35, toX: 0.7, toY: 0.65 },
  clip: {
    duration: 18,
    hook: 'Flick it and watch the RPM fly',
    steps: [
      { at: 1.2, type: 'drag', x: 0.32, y: 0.36, toX: 0.68, toY: 0.64, dur: 0.18 },
      { at: 3.2, type: 'drag', x: 0.7, y: 0.35, toX: 0.3, toY: 0.65, dur: 0.16 },
      { at: 4.8, type: 'drag', x: 0.5, y: 0.3, toX: 0.5, toY: 0.72, dur: 0.16 },
      { at: 6.6, type: 'drag', x: 0.78, y: 0.5, toX: 0.22, toY: 0.5, dur: 0.16 },
      { at: 9.0, type: 'drag', x: 0.3, y: 0.65, toX: 0.72, toY: 0.35, dur: 0.16 },
      { at: 12.0, type: 'click', x: 0.5, y: 0.5 },
      { at: 14.4, type: 'drag', x: 0.25, y: 0.4, toX: 0.75, toY: 0.6, dur: 0.18 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.2, text: 'Flick across the spinner' },
      { at: 6.4, text: 'Listen to the bearings ✨' },
      { at: 12, text: 'Beat your best RPM' },
    ],
  },
  keywords: ['fidget spinner game', 'virtual fidget spinner', 'spinner online', 'flick spinner'],
};

export default meta;

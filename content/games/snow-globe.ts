import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'snow-globe',
  title: 'Snow Globe',
  category: 'calm',
  accent: '#64d2ff',
  glyph: 'snow',
  tagline: 'Shake the glass globe and watch a miniature winter scene swirl and settle.',
  description: 'Shake a glass snow globe and watch snow swirl around a tiny winter village. Tap to switch dusk, night and pastel scenes. Free browser game, no download.',
  controls: 'Drag to shake · Tap to change scene',
  mode: 'relax',
  howTo: [
    'Drag or shake anywhere on the screen to swirl the snow inside the glass globe.',
    'Let go and watch gravity pull the flakes down until they settle on the snowdrifts.',
    'Tap or click anywhere to switch between the dusk, night and pastel scenes.',
    'Each strong shake counts as one shake — see how many you can rack up.',
  ],
  tips: [
    'Long, fast strokes across the globe stir up the biggest blizzard.',
    'Try short back-and-forth shakes to keep the snow spinning in circles.',
    'Wait for the chime after a shake to know every flake has settled.',
  ],
  faq: [
    { q: 'Is Snow Globe free to play?', a: 'Yes. Snow Globe is a free relaxing browser toy with no download, sign-up or account required.' },
    { q: 'Can I shake the snow globe on my phone?', a: 'Yes. Drag or shake your finger across the screen and the snow reacts at once. Tap once to change the scene.' },
    { q: 'How many scenes does Snow Globe have?', a: 'Three: Dusk, Night and Pastel. Each tap cycles to the next scene with its own sky, hills and colours.' },
  ],
  products: ['snow-globe', 'lava-lamp'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.3, y: 0.35, toX: 0.7, toY: 0.55 },
  clip: {
    duration: 18,
    hook: 'Shake it up…',
    steps: [
      { at: 1.5, type: 'drag', x: 0.32, y: 0.32, toX: 0.68, toY: 0.58, dur: 0.5 },
      { at: 3.2, type: 'drag', x: 0.66, y: 0.35, toX: 0.34, toY: 0.62, dur: 0.5 },
      { at: 5.0, type: 'drag', x: 0.35, y: 0.6, toX: 0.65, toY: 0.32, dur: 0.45 },
      { at: 8.0, type: 'wait' },
      { at: 9.5, type: 'click', x: 0.5, y: 0.42 },
      { at: 12.0, type: 'drag', x: 0.34, y: 0.38, toX: 0.66, toY: 0.55, dur: 0.5 },
      { at: 14.0, type: 'click', x: 0.5, y: 0.42 },
      { at: 15.5, type: 'click', x: 0.5, y: 0.42 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.5, text: 'Drag to shake the snow' },
      { at: 6, text: 'Let it settle…' },
      { at: 9.5, text: 'Tap to change the scene' },
      { at: 15, text: 'Dusk · Night · Pastel' },
    ],
  },
  keywords: ['snow globe game', 'virtual snow globe', 'shake snow globe online', 'relaxing snow game'],
};

export default meta;

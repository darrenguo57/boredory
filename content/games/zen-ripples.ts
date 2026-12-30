import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'zen-ripples',
  title: 'Zen Ripples',
  category: 'calm',
  accent: '#0a84ff',
  glyph: 'drop',
  tagline: 'Tap still dusk water and watch glowing ripples bloom, overlap and fade.',
  description:
    'Tap or drag across calm dusk water to send glowing ripples spreading and fading. Free browser zen toy, no download, works on phone and desktop.',
  controls: 'Tap or drag on the water',
  mode: 'relax',
  inspiredBy: 'Zen gardens & skipping-stone ponds',
  howTo: [
    'Tap or click anywhere on the water to drop a ripple that spreads into soft glowing rings.',
    'Press and drag across the surface to trail ripples behind your finger — each step plays a note.',
    'Move left or right to change pitch: low notes on the left, bright high notes on the right.',
    'Stop and watch — overlapping rings interfere, shimmer and fade back into the dusk reflection.',
  ],
  tips: [
    'Drag slowly in gentle curves to layer ripples that overlap into a bright, harp-like chord.',
    'Tap near the sun reflection to make the golden column wobble and dance.',
    'Use headphones and alternate left to right to play a slow pentatonic melody on the water.',
  ],
  faq: [
    {
      q: 'Is Zen Ripples free to play?',
      a: 'Yes. Zen Ripples is a free browser toy with no download, account or sign-up needed.',
    },
    {
      q: 'Does Zen Ripples work on a phone?',
      a: 'Yes. Tap to drop a ripple or drag a fingertip across the water. The pond, sun reflection and ripples resize to fit any screen.',
    },
    {
      q: 'Is there a score or timer in Zen Ripples?',
      a: 'No. There is no timer and nothing to lose — just water, light and soft pentatonic notes for as long as you want to unwind.',
    },
  ],
  products: ['lava-lamp', 'snow-globe'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.55, times: 3 },
  clip: {
    duration: 18,
    hook: 'Drop a stone in still water…',
    steps: [
      { at: 1.5, type: 'click', x: 0.5, y: 0.55 },
      { at: 3.4, type: 'click', x: 0.28, y: 0.62 },
      { at: 5.2, type: 'click', x: 0.72, y: 0.5 },
      { at: 7.2, type: 'drag', x: 0.2, y: 0.64, toX: 0.8, toY: 0.58, dur: 1.8 },
      { at: 10.4, type: 'click', x: 0.42, y: 0.42 },
      { at: 12.6, type: 'drag', x: 0.76, y: 0.46, toX: 0.3, toY: 0.7, dur: 1.5 },
      { at: 15.8, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 7, text: 'Drag across the water' },
      { at: 14, text: 'Let it settle…' },
    ],
  },
  keywords: ['zen ripples', 'water ripple game', 'calm water simulator', 'relaxing pond toy', 'stress relief water game'],
};

export default meta;

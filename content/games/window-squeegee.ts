import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'window-squeegee',
  title: 'Window Squeegee',
  category: 'satisfying',
  accent: '#ff9f43',
  glyph: 'drop',
  tagline: 'Squeegee the fog off a sunset window — squeaky, streaky and oddly satisfying.',
  description:
    'Wipe fog and soap off a sunset window with a squeegee. Drag to clear the glass and reveal the view. Free browser game, no download, phone-friendly.',
  controls: 'Drag to wipe',
  mode: 'relax',
  inspiredBy: 'Window-cleaning ASMR videos',
  howTo: [
    'Press and drag anywhere on the glass — the squeegee blade follows your pointer and wipes a clean swath.',
    'Long strokes clear the fog fastest; short scrubs work too, and faint streaks are part of the charm.',
    'Watch the Cleared % rise as the warm sunset, hills and lake come into focus behind the glass.',
    'Clear the whole window for a sparkle burst, your finish time, and a new best saved on this device.',
  ],
  tips: [
    'Hold the drag steady: the blade is as wide as the swath it wipes, so straight passes beat zig-zags.',
    'Start from the top edge and pull down — droplets fall away and never smear back over a clean row.',
    'On a phone, use your thumb and take full-width downward strokes; the blade stays level and spins with your motion.',
  ],
  faq: [
    {
      q: 'Is Window Squeegee free to play?',
      a: 'Yes. Window Squeegee is completely free, runs in your browser and needs no download, account or sign-up.',
    },
    {
      q: 'How do I clear the fog faster?',
      a: 'Drag in long, straight, overlapping strokes. Each squeeze wipes a swath as wide as the rubber blade, so full-width passes cover the glass with the fewest moves.',
    },
    {
      q: 'Can I play Window Squeegee on my phone?',
      a: 'Yes. Touch and drag across the glass — the window, sunset view and squeegee all scale to fit your screen in portrait or landscape.',
    },
  ],
  products: ['water-gun', 'car-cleaning-kit'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.25, y: 0.3, toX: 0.75, toY: 0.5 },
  clip: {
    duration: 18,
    hook: 'One squeak and the sunset appears…',
    steps: [
      { at: 1.4, type: 'drag', x: 0.74, y: 0.14, toX: 0.74, toY: 0.86, dur: 1.5 },
      { at: 3.4, type: 'drag', x: 0.5, y: 0.86, toX: 0.5, toY: 0.14, dur: 1.5 },
      { at: 5.4, type: 'drag', x: 0.26, y: 0.14, toX: 0.26, toY: 0.86, dur: 1.5 },
      { at: 7.4, type: 'drag', x: 0.11, y: 0.16, toX: 0.11, toY: 0.82, dur: 1.2 },
      { at: 9.0, type: 'drag', x: 0.89, y: 0.82, toX: 0.89, toY: 0.16, dur: 1.2 },
      { at: 10.6, type: 'drag', x: 0.14, y: 0.12, toX: 0.86, toY: 0.12, dur: 0.8 },
      { at: 11.8, type: 'drag', x: 0.86, y: 0.88, toX: 0.14, toY: 0.88, dur: 0.8 },
      { at: 13.6, type: 'drag', x: 0.62, y: 0.25, toX: 0.38, toY: 0.75, dur: 0.9 },
      { at: 15.0, type: 'drag', x: 0.38, y: 0.25, toX: 0.62, toY: 0.75, dur: 0.9 },
      { at: 16.8, type: 'click', x: 0.5, y: 0.5 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 5.5, text: 'Squeaky clean…' },
      { at: 12.6, text: 'Golden hour unlocked ✨' },
    ],
  },
  keywords: ['window squeegee game', 'window cleaning game', 'squeegee asmr', 'foggy window game online'],
};

export default meta;

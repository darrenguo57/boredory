import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'lava-lamp',
  title: 'Lava Lamp',
  category: 'calm',
  accent: '#ff453a',
  glyph: 'lamp',
  tagline: 'Tap to drop glowing wax blobs into a cozy lava lamp and watch them drift.',
  description:
    'Watch glowing wax blobs rise, merge and sink in a cozy lava lamp. Tap to add blobs and switch color moods. Free browser toy, no download, phone ready.',
  controls: 'Tap to add a wax blob',
  mode: 'relax',
  inspiredBy: 'The classic 1960s lava lamp',
  howTo: [
    'Tap or click anywhere to drop a fresh wax blob into the glowing glass vessel.',
    'Watch each blob heat up at the bottom, float to the top, cool down and sink back again.',
    'Tap the color swatch chip in the bottom corner to cycle warm, ocean and lagoon moods.',
    'Keep tapping to add blobs (up to 14) and grow a fuller, slower-moving lamp.',
  ],
  tips: [
    'Blobs drift faster when the lamp is full — add a few extra to see them squeeze, merge and split.',
    'Switching color moods is a quick way to refresh your desk lamp vibe without touching the blobs.',
    'Leave it running in a corner tab: the 14-blob lamp is a calm, endlessly looping screensaver.',
  ],
  faq: [
    {
      q: 'Is Lava Lamp free to play?',
      a: 'Yes. Lava Lamp is a free browser toy — no download, no account and no sign-up required.',
    },
    {
      q: 'How many blobs can I add?',
      a: 'You can grow the lamp to 14 wax blobs. Past that, each new tap replaces the oldest blob so the lamp keeps moving.',
    },
    {
      q: 'Does Lava Lamp work on my phone?',
      a: 'Yes. Tap anywhere on the screen to add a blob and tap the swatch chip at the bottom corner to change colors. The lamp resizes to fit any screen.',
    },
  ],
  products: ['lava-lamp', 'snow-globe'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 18,
    hook: 'Cozy wax, slow motion…',
    steps: [
      { at: 2, type: 'click', x: 0.5, y: 0.5 },
      { at: 3.6, type: 'click', x: 0.42, y: 0.58 },
      { at: 5.2, type: 'click', x: 0.58, y: 0.44 },
      { at: 7, type: 'click', x: 0.48, y: 0.4 },
      { at: 9, type: 'click', x: 0.84, y: 0.96 },
      { at: 11.2, type: 'click', x: 0.52, y: 0.62 },
      { at: 13.4, type: 'click', x: 0.84, y: 0.96 },
      { at: 16, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 2, text: 'Tap to add wax blobs' },
      { at: 9, text: 'Switch the mood' },
    ],
  },
  keywords: ['lava lamp game', 'virtual lava lamp', 'online lava lamp', 'calm lava lamp toy', 'relaxing lava lamp'],
};

export default meta;

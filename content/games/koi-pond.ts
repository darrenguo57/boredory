import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'koi-pond',
  title: 'Koi Pond',
  category: 'calm',
  accent: '#ff9f0a',
  glyph: 'leaf',
  tagline: 'Sprinkle food on still water and watch a hungry koi pond come alive.',
  description: 'Drop fish food on a tranquil koi pond and watch koi glide over to eat. Every few pellets a new koi appears. Free, no download, works on phone and desktop.',
  controls: 'Tap to drop food',
  mode: 'relax',
  howTo: [
    'Tap or click anywhere on the pond to sprinkle fish food pellets onto the water.',
    'Watch the koi turn and glide toward the nearest pellet — they eat it as soon as they reach it.',
    'Every 5 pellets eaten, a new koi is born and joins the pond, up to 12 koi.',
    'Keep feeding and enjoy the ripples, drifting petals and your growing school of koi.',
  ],
  tips: [
    'Scatter pellets across the pond so several koi can eat at the same time.',
    'Drop food near the middle — koi cruising nearby will smell it first.',
    'Koi speed up when food is in the water, so give them a few seconds to arrive.',
  ],
  faq: [
    { q: 'Is Koi Pond free to play?', a: 'Yes. Koi Pond is a free calming browser game with no download, sign-up or account needed.' },
    { q: 'Can I play Koi Pond on my phone?', a: 'Yes. Just tap anywhere on the water to drop food. The pond, koi and lily pads rescale to fit any screen.' },
    { q: 'How do I get more koi in Koi Pond?', a: 'Feed them. Every 5 pellets the koi eat, a new koi appears in the pond, up to 12 koi. Your best koi count is saved in your browser.' },
  ],
  products: ['lava-lamp', 'snow-globe'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 18,
    hook: 'Tap the water…',
    steps: [
      { at: 1.5, type: 'click', x: 0.5, y: 0.5 },
      { at: 3.0, type: 'click', x: 0.4, y: 0.42 },
      { at: 4.5, type: 'click', x: 0.6, y: 0.56 },
      { at: 6.8, type: 'click', x: 0.3, y: 0.6 },
      { at: 8.2, type: 'click', x: 0.7, y: 0.38 },
      { at: 10.0, type: 'click', x: 0.5, y: 0.5 },
      { at: 11.6, type: 'click', x: 0.42, y: 0.52 },
      { at: 14.5, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 2, text: 'Tap to sprinkle food' },
      { at: 9, text: 'Every 5 pellets = a new koi' },
      { at: 14, text: 'So calm' },
    ],
  },
  keywords: ['koi pond game', 'virtual koi pond', 'relaxing fish game', 'feed koi online'],
};

export default meta;

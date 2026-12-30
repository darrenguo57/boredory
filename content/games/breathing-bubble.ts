import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'breathing-bubble',
  title: 'Breathing Coach',
  category: 'calm',
  accent: '#30d158',
  glyph: 'leaf',
  tagline: 'A glowing bubble guides you through 4-7-8 breathing: in 4, hold 7, out 8.',
  description:
    'Follow a glowing bubble through 4-7-8 breathing: breathe in for 4s, hold for 7s, breathe out for 8s. Free browser calm coach, no download, phone friendly.',
  controls: 'Tap to start breathing',
  mode: 'relax',
  inspiredBy: '4-7-8 pranayama breathing',
  howTo: [
    'Tap anywhere on the canvas to begin a three-round 4-7-8 breathing session.',
    'Breathe in through your nose for 4 seconds as the bubble swells and the ring fills.',
    'Hold gently for 7 seconds, then breathe out slowly for 8 seconds as the bubble shrinks.',
    'Finish all three rounds and tap again to start a fresh session whenever you need a reset.',
  ],
  tips: [
    'Sit tall, rest your tongue behind your top teeth and let your shoulders drop on every exhale.',
    'Keep the exhale silky and longer than the inhale — follow the shrinking bubble instead of counting.',
    'Do one three-round session before bed or between tasks; the soft tone marks each phase change without a loud alarm.',
  ],
  faq: [
    {
      q: 'Is Breathing Coach free to play?',
      a: 'Yes. Breathing Coach is a free browser breathing guide — no download, no account and no sign-up needed.',
    },
    {
      q: 'How does the 4-7-8 breathing pattern work?',
      a: 'Inhale through your nose for 4 seconds, hold your breath for 7 seconds, then exhale slowly through your mouth for 8 seconds. The bubble and ring show each phase and how much time is left.',
    },
    {
      q: 'Can I use Breathing Coach on my phone?',
      a: 'Yes. The bubble, ring and timer resize to fit any screen — just tap the canvas to start and keep your phone within view while you breathe.',
    },
  ],
  products: ['lava-lamp', 'kinetic-sand'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 2 },
  clip: {
    duration: 20,
    hook: 'Four in… seven hold… eight out.',
    steps: [
      { at: 1.5, type: 'click', x: 0.5, y: 0.5 },
      { at: 5, type: 'wait' },
      { at: 8, type: 'wait' },
      { at: 12, type: 'wait' },
      { at: 16, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 1.5, text: 'Breathe in 4…' },
      { at: 6, text: 'Hold 7…' },
      { at: 13, text: 'Breathe out 8…' },
    ],
  },
  keywords: ['4-7-8 breathing', 'breathing exercise online', 'breathing bubble timer', 'calm breathing coach', 'stress relief breathing'],
};

export default meta;

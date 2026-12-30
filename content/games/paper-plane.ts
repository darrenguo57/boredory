import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'paper-plane',
  title: 'Paper Plane',
  category: 'physics',
  accent: '#5ac8fa',
  glyph: 'arrow',
  tagline: 'Drag to aim, let go and glide a folded paper plane through golden rings.',
  description: 'Drag to throw a folded paper plane, ride the wind and glide through golden rings for bonus points. Free browser gliding game, no download, phone friendly.',
  controls: 'Drag in the direction you want to throw',
  mode: 'score',
  howTo: [
    'Press anywhere and drag in the direction you want to throw — longer drags mean more power.',
    'Let go to launch: the plane climbs, glides and sinks as it loses speed in the breeze.',
    'Fly through the floating golden rings for +50 bonus on top of your distance in metres.',
    'When the plane lands, drag again to throw it, or tap once to set it back on the pad.',
  ],
  tips: [
    'A long, shallow drag up and to the right gives the smoothest glide.',
    'Dive slightly through a ring — a steep climb bleeds speed fast.',
    'Watch the drifting clouds and wind streaks: gusts push the plane left and right mid-flight.',
  ],
  faq: [
    { q: 'Is Paper Plane free to play?', a: 'Yes. Paper Plane is a free browser gliding game you can play instantly — no download, no sign-up, no install.' },
    { q: 'How is my score calculated?', a: 'Your score is the flight distance in metres plus 50 points for every golden ring you fly through. Your best score is saved on your device.' },
    { q: 'Can I play Paper Plane on my phone?', a: 'Yes. Touch anywhere and drag toward your target, then lift your finger to launch. The sky, rings and plane scale to your screen.' },
  ],
  products: ['bouncy-balls'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.25, y: 0.72, toX: 0.6, toY: 0.35 },
  clip: {
    duration: 18,
    hook: 'One drag, one long glide',
    steps: [
      { at: 1.2, type: 'drag', x: 0.25, y: 0.72, toX: 0.6, toY: 0.38, dur: 0.6 },
      { at: 6.5, type: 'drag', x: 0.25, y: 0.72, toX: 0.52, toY: 0.32, dur: 0.6 },
      { at: 12, type: 'drag', x: 0.25, y: 0.72, toX: 0.66, toY: 0.42, dur: 0.6 },
      { at: 16.5, type: 'wait' },
    ],
    captions: [
      { at: 0, text: 'Drag to aim' },
      { at: 2.5, text: 'Ride the breeze' },
      { at: 7.5, text: '+50 for the ring!' },
    ],
  },
  keywords: ['paper plane game', 'paper airplane flight', 'glide game online', 'free browser flying game'],
};

export default meta;

import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'bubble-wrap',
  title: 'Bubble Wrap Pop',
  category: 'fidget',
  accent: '#64d2ff',
  glyph: 'bubbles',
  tagline: 'Pop every bubble on the sheet — click or drag across, volume on.',
  description: 'Pop a sheet of 48 virtual bubbles with satisfying sounds. Click, tap or drag across the bubbles and race the clock. Free, no download, works on phone and desktop.',
  controls: 'Click or drag to pop',
  mode: 'relax',
  howTo: [
    'Click or tap any bubble to pop it with a satisfying pop sound.',
    'Drag your finger or mouse across the sheet to pop bubbles in one sweep.',
    'The timer starts on your first pop — clear all 48 bubbles as fast as you can.',
    'Press Restart to grab a fresh sheet and try to beat your best time.',
  ],
  tips: [
    'Drag in long rows from top to bottom — sweeping is faster than clicking.',
    'Use headphones: every bubble gets a slightly different pitch, which makes a full sweep oddly musical.',
    'On a phone, use two thumbs and clear both halves of the sheet at once.',
  ],
  faq: [
    { q: 'Is Bubble Wrap Pop free to play?', a: 'Yes. Bubble Wrap Pop is completely free, runs in your browser and needs no download, account or sign-up.' },
    { q: 'Can I play Bubble Wrap Pop on my phone?', a: 'Yes. Tap individual bubbles or drag across the sheet with one or two fingers. The bubble grid resizes to fit your screen.' },
    { q: 'Does Bubble Wrap Pop work without sound?', a: 'Yes. The game is fully playable with sound off — use the Sound button in the toolbar to mute or unmute the pop sounds.' },
  ],
  products: ['pop-it-board', 'bubble-wrap', 'fidget-cube'],
  featured: true,
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'drag', x: 0.25, y: 0.3, toX: 0.75, toY: 0.7 },
  clip: {
    duration: 18,
    hook: 'Wait for the sweep…',
    steps: [
      { at: 2, type: 'click', x: 0.2, y: 0.2 },
      { at: 3, type: 'click', x: 0.35, y: 0.25 },
      { at: 4.5, type: 'click', x: 0.5, y: 0.3 },
      { at: 6, type: 'drag', x: 0.15, y: 0.45, toX: 0.85, toY: 0.5, dur: 1.2 },
      { at: 8, type: 'drag', x: 0.15, y: 0.6, toX: 0.85, toY: 0.65, dur: 1.2 },
      { at: 10, type: 'drag', x: 0.15, y: 0.75, toX: 0.85, toY: 0.8, dur: 1.2 },
      { at: 12, type: 'drag', x: 0.85, y: 0.2, toX: 0.15, toY: 0.35, dur: 1.0 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 6, text: 'One sweep…' },
      { at: 13, text: 'So satisfying' },
    ],
  },
  keywords: ['bubble wrap game', 'pop bubbles online', 'stress relief bubble wrap'],
};

export default meta;

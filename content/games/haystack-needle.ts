import type { GameMeta } from '../types';

const meta: GameMeta = {
  slug: 'haystack-needle',
  title: 'Needle in the Haystack',
  category: 'puzzle',
  accent: '#ffd60a',
  glyph: 'search',
  tagline: 'Move the magnifier across a golden haystack and click the hidden needle.',
  description: 'Find the tiny needle buried in a golden haystack. Move the magnifier, zoom in and click it — free, no download, works in browser on phone and desktop.',
  controls: 'Move to scan, click the needle',
  mode: 'score',
  inspiredBy: 'Hidden-object seek-and-find games',
  howTo: [
    'Move your mouse or finger across the haystack — the magnifying glass follows and zooms in 1.6×.',
    'Scan the straw for a thin silver needle tipped with a tiny red bead, then click or tap it.',
    'Every find is timed and the next round hides the needle in a fresh pile with a smaller needle.',
    'Keep going for a streak of finds and try to set your fastest time.',
  ],
  tips: [
    'Look for a straight silver line cutting across the curved golden straw — the needle is the only rigid edge.',
    'The red bead is tiny but it is the strongest colour clue: scan for a speck of crimson, not for silver.',
    'Later rounds shrink the needle and bury it deeper, so sweep the lens in slow overlapping circles.',
  ],
  faq: [
    { q: 'Is Needle in the Haystack free to play?', a: 'Yes. Needle in the Haystack is completely free, runs in your browser and needs no download, account or sign-up.' },
    { q: 'Can I play Needle in the Haystack on my phone?', a: 'Yes. Drag your finger across the haystack and the magnifier follows your touch, then tap the needle when you spot it.' },
    { q: 'Does the haystack change every round?', a: 'Yes. Every find shuffles a brand-new procedural haystack and hides a slightly smaller needle in a new spot, so no two rounds are alike.' },
  ],
  products: ['jigsaw-puzzle'],
  added: '2026-12-26',
  status: 'shipped',
  qa: { action: 'click', x: 0.5, y: 0.5, times: 3 },
  clip: {
    duration: 14,
    hook: 'Can you spot the needle?',
    steps: [
      { at: 1.0, type: 'move', x: 0.32, y: 0.36 },
      { at: 2.0, type: 'move', x: 0.66, y: 0.32 },
      { at: 3.0, type: 'move', x: 0.5, y: 0.5 },
      { at: 3.8, type: 'click', x: 0.5, y: 0.5 },
      { at: 5.8, type: 'click', x: 0.5, y: 0.5 },
      { at: 7.0, type: 'move', x: 0.1564, y: 0.3363 },
      { at: 7.8, type: 'click', x: 0.1564, y: 0.3363 },
      { at: 10.0, type: 'click', x: 0.1564, y: 0.3363 },
      { at: 11.2, type: 'move', x: 0.2047, y: 0.6389 },
      { at: 12.0, type: 'click', x: 0.2047, y: 0.6389 },
    ],
    captions: [
      { at: 0, text: 'Sound on 🔊' },
      { at: 3.6, text: 'Found it!' },
      { at: 7.6, text: 'New pile, smaller needle…' },
      { at: 12, text: 'Third find!' },
    ],
  },
  keywords: ['needle in a haystack game', 'hidden object game', 'seek and find online', 'find the needle puzzle'],
};

export default meta;

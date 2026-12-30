import type { CategoryMeta, CategoryId } from './types';

export const categories: CategoryMeta[] = [
  {
    id: 'satisfying',
    name: 'Satisfying Sims',
    short: 'Satisfying',
    intro:
      'Clean it, slice it, smash it, squish it. These games recreate the oddly satisfying feeling of ASMR and power-washing videos — right in your browser.',
    accent: '#0a84ff',
    glyph: 'sparkle',
    faq: [
      { q: 'What are satisfying games?', a: 'Satisfying games are short browser toys that trigger the same calm, focused feeling as ASMR videos: power washing a muddy car, slicing soap, popping bubbles or carving kinetic sand. They have no fail state and give instant visual and audio feedback.' },
      { q: 'Are these satisfying games free?', a: 'Yes. Every game on Boredory is free to play in your browser. There is no download, no sign-up and no paywall.' },
      { q: 'Do satisfying games work on phones?', a: 'Yes. Every game is built for both mouse and touch, so you can play on a phone, tablet or desktop.' },
    ],
  },
  {
    id: 'fidget',
    name: 'Fidget & Tap',
    short: 'Fidget',
    intro:
      'Digital fidget toys: spinners, pop-it boards, stress balls, slime and bubble wrap. Something for your hands to do while your brain takes a break.',
    accent: '#bf5af2',
    glyph: 'hand',
    faq: [
      { q: 'What is a fidget game?', a: 'A fidget game turns a physical fidget toy — a spinner, pop-it board, stress ball or bubble wrap — into a browser toy you can play with your mouse, keyboard or finger for as long as you like.' },
      { q: 'Do fidget games help with stress?', a: 'Many people find repetitive, low-stakes hand movement calming. Fidget games give you that same outlet with zero mess and nothing to tidy up afterwards.' },
      { q: 'Are fidget games free?', a: 'Yes, every fidget game on Boredory is free, runs instantly in your browser and needs no account.' },
    ],
  },
  {
    id: 'calm',
    name: 'Calm & Zen',
    short: 'Calm',
    intro:
      'Slow, quiet and gentle: breathing timers, ripple ponds, lava lamps, koi ponds and zen tiles. Pick one when you need to unwind rather than to win.',
    accent: '#30d158',
    glyph: 'leaf',
    faq: [
      { q: 'What are calm games?', a: 'Calm games are low-pressure browser toys designed to help you slow down: guided breathing, gentle water ripples, koi ponds and lava lamps. Nothing to score, nothing to lose.' },
      { q: 'Can a calm game help me relax?', a: 'Calm games pair slow visuals with steady rhythm, which can make it easier to take a slow breath and step back from a stressful task. They are a small break, not medical treatment.' },
      { q: 'How long should a calm break be?', a: 'Two to five minutes is enough to reset. The breathing coach on Boredory guides you through a few 4-7-8 cycles in about the same time.' },
    ],
  },
  {
    id: 'physics',
    name: 'Physics Toys',
    short: 'Physics',
    intro:
      "Newton's cradles, bouncy balls, domino runs, falling sand and ragdolls. Play with gravity, momentum and collision — pure toy-box physics.",
    accent: '#ff9f0a',
    glyph: 'atom',
    faq: [
      { q: 'What are physics games?', a: 'Physics games let you play with simulated gravity, momentum and collisions: dropping bouncy balls, launching ragdolls, toppling dominoes or pouring falling sand.' },
      { q: 'Are physics games hard to run?', a: 'No. The physics toys on Boredory use lightweight 2D simulations built to run smoothly on phones and older laptops.' },
      { q: 'Are these physics games free?', a: 'Yes, all of them are free and playable instantly in the browser without installation.' },
    ],
  },
  {
    id: 'classic',
    name: 'Classic Remakes',
    short: 'Classic',
    intro:
      'The golden era of browser games, rebuilt for today: gold mining hooks, brick breakers, bubble shooters, bouncing towers, whack-a-mole and wobbling drunks.',
    accent: '#ff453a',
    glyph: 'trophy',
    faq: [
      { q: 'What are classic browser games?', a: 'Classic browser games are the quick, pick-up-and-play hits from the Flash era — gold miner, brick breaker, bubble shooter, doodle jump style hoppers and more. Boredory rebuilds the best of them from scratch in modern HTML5.' },
      { q: 'Are these remakes the original games?', a: 'No. They are original, from-scratch implementations inspired by classic mechanics, with new art, code and audio. No original assets or trademarks are used.' },
      { q: 'Can I play classic games without Flash?', a: 'Yes. Everything on Boredory runs on modern Canvas technology in any current browser — no Flash, no plugins, no downloads.' },
    ],
  },
  {
    id: 'roguelite',
    name: 'Roguelite & Idle',
    short: 'Roguelite',
    intro:
      'Short runs, random upgrades, one more try: survivor-style arena runs, card roguelites, dungeon dives and an incremental game about putting out the sun.',
    accent: '#64d2ff',
    glyph: 'dice',
    faq: [
      { q: 'What is a roguelite mini game?', a: 'A roguelite mini game is a short run-based game with random upgrades and permanent loss on death — like a bite-sized version of modern roguelike hits you can finish in a coffee break.' },
      { q: 'Do roguelite games on Boredory need an account?', a: 'No. Progress, best scores and unlocks are stored locally in your browser. No account or email is required.' },
      { q: 'What is an idle game?', a: 'An idle (incremental) game keeps producing resources while you tap and upgrade. Put Out The Sun, our idle game, lets you build an automated spray system to cool the sun down to zero.' },
    ],
  },
  {
    id: 'puzzle',
    name: 'Puzzle & Seek',
    short: 'Puzzle',
    intro:
      'Brain-tickling breaks: find the needle in the haystack, spot the odd one out, merge tiles to 2048, drag jigsaw pieces and flip memory cards.',
    accent: '#ffd60a',
    glyph: 'puzzle',
    faq: [
      { q: 'What are puzzle games on Boredory?', a: 'Puzzle and seek games are short brain teasers: hidden-object searches, spot-the-difference grids, number merging, jigsaw dragging and memory matching.' },
      { q: 'Are puzzle games good for a quick break?', a: 'Yes. Each puzzle on Boredory takes between 30 seconds and a few minutes, which makes them easy to fit between tasks.' },
      { q: 'Are the puzzle games free?', a: 'Every puzzle is free, runs in the browser and needs no download or sign-up.' },
    ],
  },
];

export const categoryById = (id: CategoryId): CategoryMeta => {
  const c = categories.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown category ${id}`);
  return c;
};

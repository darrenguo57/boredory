export type CategoryId = 'satisfying' | 'fidget' | 'calm' | 'physics' | 'classic' | 'roguelite' | 'puzzle';

export type GameMode = 'relax' | 'score' | 'levels' | 'challenge';

export interface QaAction {
  action: 'click' | 'drag' | 'flick' | 'press' | 'keys' | 'wheel';
  /** relative position 0..1 inside the canvas (default 0.5, 0.5) */
  x?: number;
  y?: number;
  /** optional end position for drag/flick, relative 0..1 */
  toX?: number;
  toY?: number;
  keys?: string[];
  /** number of clicks for click/keys actions */
  times?: number;
}

export interface ClipStep {
  /** seconds after clip start */
  at: number;
  type: 'click' | 'move' | 'drag' | 'key' | 'wait';
  x?: number;
  y?: number;
  toX?: number;
  toY?: number;
  key?: string;
  /** seconds the action takes (drag duration) */
  dur?: number;
}

export interface GameMeta {
  slug: string;
  title: string;
  category: CategoryId;
  /** brand color for this game (hex) */
  accent: string;
  /** icon key in src/lib/icons.ts */
  glyph: string;
  /** one-liner shown under the title */
  tagline: string;
  /** meta description, <= 160 chars */
  description: string;
  /** short human readable controls hint, e.g. "Drag to spray" */
  controls: string;
  mode: GameMode;
  inspiredBy?: string;
  howTo: string[];
  tips: string[];
  faq: { q: string; a: string }[];
  /** product ids from content/products.ts */
  products: string[];
  featured?: boolean;
  /** ISO date */
  added: string;
  status: 'shipped' | 'needs-polish' | 'user-approved';
  qa: QaAction;
  clip?: {
    duration: number;
    steps: ClipStep[];
    captions?: { at: number; text: string }[];
    hook?: string;
  };
  keywords?: string[];
}

export interface CategoryMeta {
  id: CategoryId;
  name: string;
  short: string;
  intro: string;
  accent: string;
  glyph: string;
  faq: { q: string; a: string }[];
}

export type NetworkId = 'amazon' | 'shopee' | 'aliexpress' | 'tiktok' | 'direct';

export interface Product {
  id: string;
  name: string;
  blurb: string;
  /** display price band, e.g. "~$7" */
  price: string;
  /** /products/<id>.svg or a real photo path */
  image: string;
  /** optional mp4/webm in /affiliate/ for the video card */
  video?: string;
  /** default / primary network */
  network: NetworkId;
  /** default outbound url (affiliate link when available) */
  url: string;
  /** optional per-network links for geo routing */
  links?: Partial<Record<NetworkId, string>>;
  /** related game slugs */
  games: string[];
  tags: string[];
  badge?: string;
  featured?: boolean;
  /** accent color for generated artwork */
  accent: string;
  glyph: string;
}

export interface PostFaq {
  q: string;
  a: string;
}

export interface Post {
  slug: string;
  title: string;
  description: string;
  /** ISO date */
  date: string;
  updated?: string;
  tags: string[];
  /** markdown-ish body; supports [[product:id]] and [[game:slug]] embeds */
  body: string;
  faq?: PostFaq[];
  featured?: boolean;
}

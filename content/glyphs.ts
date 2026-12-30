// Minimal original 24x24 stroke icons shared by server templates and browser code.
export const glyphs: Record<string, string> = {
  spinner:
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 9V3M12 21v-6M9.5 13.6 4.2 16.6M14.5 10.4l5.3-3M9.5 10.4 4.2 7.4M14.5 13.6l5.3 3"/>',
  grid:
    '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="8.5" cy="8.5" r="1"/><circle cx="12" cy="8.5" r="1"/><circle cx="15.5" cy="8.5" r="1"/><circle cx="8.5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="15.5" cy="12" r="1"/><circle cx="8.5" cy="15.5" r="1"/><circle cx="12" cy="15.5" r="1"/><circle cx="15.5" cy="15.5" r="1"/>',
  bubbles: '<circle cx="8" cy="9" r="4"/><circle cx="16" cy="8" r="2.5"/><circle cx="15" cy="15" r="4.5"/><circle cx="7.5" cy="16.5" r="2"/>',
  smile:
    '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2"/><circle cx="9" cy="10" r=".8"/><circle cx="15" cy="10" r=".8"/>',
  drop: '<path d="M12 3.5c3.2 4 5.5 6.8 5.5 10.2A5.5 5.5 0 0 1 12 19.2a5.5 5.5 0 0 1-5.5-5.5C6.5 10.3 8.8 7.5 12 3.5Z"/>',
  sand: '<path d="M3 17c3-2 6-2 9 0s6 2 9 0"/><path d="M3 12c3-2 6-2 9 0s6 2 9 0"/><path d="M3 7c3-2 6-2 9 0s6 2 9 0"/>',
  cube: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z"/><path d="M12 12 4 7.5M12 12l8-4.5M12 12v9"/>',
  ring: '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>',
  lamp: '<path d="M8 3h8l3 11H5L8 3Z"/><path d="M9 14v4a3 3 0 0 0 6 0v-4"/><path d="M7 21h10"/>',
  snow: '<circle cx="12" cy="12" r="9"/><path d="M12 5v14M5.8 8.5l12.4 7M18.2 8.5l-12.4 7"/>',
  cradle:
    '<path d="M3 5h18M6 5v7M9.5 5v7M12.5 5v7M15.5 5v7M19 5v6"/><circle cx="6" cy="14" r="2"/><circle cx="9.5" cy="14" r="2"/><circle cx="12.5" cy="14" r="2"/><circle cx="15.5" cy="14" r="2"/><circle cx="19" cy="13" r="2"/>',
  domino:
    '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M7 12h10"/><circle cx="12" cy="7.5" r="1"/><circle cx="12" cy="16.5" r="1"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M4 9c5 2 11 2 16 0M4 15c5-2 11-2 16 0"/>',
  spray:
    '<rect x="4" y="10" width="9" height="9" rx="1.5"/><path d="M7 10V7h4l3-3"/><path d="M17 6h2M17 10h3M17 14h2"/>',
  car: '<path d="M4 16v-3l2-5h12l2 5v3"/><path d="M2 16h20v3H2z"/><circle cx="7.5" cy="19" r="1.5"/><circle cx="16.5" cy="19" r="1.5"/>',
  pot: '<path d="M5 10h14l-2 9H7l-2-9Z"/><path d="M8 10c0-3 1.5-5 4-5s4 2 4 5"/>',
  palette:
    '<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2.5-1.5H18a3.5 3.5 0 0 0 3-3.5C21 6.5 17 3 12 3Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14" cy="7.5" r="1"/>',
  puzzle:
    '<path d="M10 4a2 2 0 1 1 4 0v1h3a1 1 0 0 1 1 1v3h1a2 2 0 1 1 0 4h-1v3a1 1 0 0 1-1 1h-3v1a2 2 0 1 1-4 0v-1H7a1 1 0 0 1-1-1v-3H5a2 2 0 1 1 0-4h1V6a1 1 0 0 1 1-1h3V4Z"/>',
  puck: '<ellipse cx="12" cy="15" rx="9" ry="4"/><circle cx="12" cy="8" r="3"/>',
  sparkle:
    '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z"/>',
  hand: '<path d="M8 12V5a1.5 1.5 0 0 1 3 0v6"/><path d="M11 11V4a1.5 1.5 0 0 1 3 0v7"/><path d="M14 11V6a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6.5 7S5 18.5 5 14.5V11a1.5 1.5 0 0 1 3 0"/>',
  leaf: '<path d="M5 19C5 10 11 5 20 4c0 9-5 15-13 15"/><path d="M5 19c3-5 7-8 11-10"/>',
  atom: '<circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="12" rx="9" ry="3.8"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(120 12 12)"/>',
  trophy:
    '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 5H5a3 3 0 0 0 3 4M16 5h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8 21h8M10 17h4v4"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1"/><circle cx="15" cy="15" r="1"/><circle cx="15" cy="9" r="1"/><circle cx="9" cy="15" r="1"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  play: '<path d="M7 4.5v15l12-7.5L7 4.5Z"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  mute: '<path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M17 9l5 6M22 9l-5 6"/>',
  fullscreen: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
  external:
    '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Z"/>',
  bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  heart: '<path d="M12 20s-7-4.4-7-9.5A4 4 0 0 1 12 7a4 4 0 0 1 7 3.5C19 15.6 12 20 12 20Z"/>',
  cart: '<path d="M3 4h2l2.5 11h10L20 7H6"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  star: '<path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.2L12 17.2 6.4 20.2l1.2-6.2L3 9.6l6.3-.8L12 3Z"/>',
};

export function glyphSvg(name: string, opts: { size?: number; cls?: string } = {}): string {
  const body = glyphs[name] ?? glyphs.sparkle;
  const size = opts.size ?? 24;
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${opts.cls ? ` class="${opts.cls}"` : ''}>${body}</svg>`;
}

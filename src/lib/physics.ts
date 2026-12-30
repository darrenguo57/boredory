export interface CircleBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  m?: number;
}

/** closest point on segment a-b to point p. t is the 0..1 parameter along the segment. */
export function closestOnSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  const x = ax + dx * t;
  const y = ay + dy * t;
  return { x, y, t, d: Math.hypot(px - x, py - y) };
}

/** do segments p1-p2 and p3-p4 intersect? */
export function segmentsIntersect(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** elastic collision between two circles; mutates velocities. returns true when they overlapped. */
export function collideCircles(a: CircleBody, b: CircleBody, restitution = 1): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (d === 0 || d >= min) return false;
  const nx = dx / d;
  const ny = dy / d;
  const ma = a.m ?? a.r * a.r;
  const mb = b.m ?? b.r * b.r;
  // positional correction
  const overlap = min - d;
  const total = ma + mb;
  a.x -= nx * overlap * (mb / total);
  a.y -= ny * overlap * (mb / total);
  b.x += nx * overlap * (ma / total);
  b.y += ny * overlap * (ma / total);
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn > 0) return true;
  const j = (-(1 + restitution) * vn) / (1 / ma + 1 / mb);
  a.vx -= (j * nx) / ma;
  a.vy -= (j * ny) / ma;
  b.vx += (j * nx) / mb;
  b.vy += (j * ny) / mb;
  return true;
}

export function pointInRect(px: number, py: number, x: number, y: number, w: number, h: number) {
  return px >= x && px <= x + w && py >= y && py <= y + h;
}

export function pointInCircle(px: number, py: number, cx: number, cy: number, r: number) {
  return (px - cx) * (px - cx) + (py - cy) * (py - cy) <= r * r;
}

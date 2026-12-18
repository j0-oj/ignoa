import type { Tile } from './maps';

/**
 * A* over a tile grid. `blocked(x, y)` says whether a tile can't be walked on.
 * 8 directions, no cutting corners past a blocked tile. Returns the tiles after `from`, ending at `to`,
 * or null if there's no way through.
 */
export function findPath(from: Tile, to: Tile, w: number, h: number, blocked: (x: number, y: number) => boolean): Tile[] | null {
  if (blocked(to.x, to.y)) return null;
  if (from.x === to.x && from.y === to.y) return [];
  const key = (x: number, y: number) => y * w + x;
  const g = new Map<number, number>([[key(from.x, from.y), 0]]);
  const came = new Map<number, number>();
  const open: Array<{ x: number; y: number; f: number }> = [{ ...from, f: 0 }];
  const hCost = (x: number, y: number) => Math.max(Math.abs(x - to.x), Math.abs(y - to.y));
  const closed = new Set<number>();
  while (open.length) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift()!;
    const ck = key(cur.x, cur.y);
    if (closed.has(ck)) continue;
    closed.add(ck);
    if (cur.x === to.x && cur.y === to.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || blocked(nx, ny)) continue;
      if (dx && dy && (blocked(cur.x + dx, cur.y) || blocked(cur.x, cur.y + dy))) continue;
      const cost = (g.get(ck) ?? 0) + (dx && dy ? 1.4 : 1);
      const nk = key(nx, ny);
      if (cost < (g.get(nk) ?? Infinity)) {
        g.set(nk, cost);
        came.set(nk, ck);
        open.push({ x: nx, y: ny, f: cost + hCost(nx, ny) });
      }
    }
  }
  const end = key(to.x, to.y);
  if (!came.has(end)) return null;
  const out: Tile[] = [];
  for (let k: number | undefined = end; k !== undefined && k !== key(from.x, from.y); k = came.get(k)) out.unshift({ x: k % w, y: Math.floor(k / w) });
  return out;
}

/** Every tile reachable from `from`. */
export function reachable(from: Tile, w: number, h: number, blocked: (x: number, y: number) => boolean): Set<number> {
  const seen = new Set<number>([from.y * w + from.x]);
  const q = [from];
  while (q.length) {
    const t = q.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = t.x + dx;
      const ny = t.y + dy;
      const k = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen.has(k) || blocked(nx, ny)) continue;
      seen.add(k);
      q.push({ x: nx, y: ny });
    }
  }
  return seen;
}

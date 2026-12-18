import { getDef, type MapId, type PlaceableDef } from './catalog';
import { MAPS, type MapDef, type Tile } from './maps';
import { reachable } from './path';

/** Crop growing in a garden plot. */
export interface PlotState {
  crop: CropId | null;
  /** 0 = seed … 3 = ripe */
  stage: number;
  /** Days of growth banked toward the next stage. */
  growth: number;
  watered: boolean;
}

export type CropId = 'carrot' | 'potato' | 'cabbage' | 'strawberry';

export interface Placed {
  uid: number;
  defId: string;
  x: number;
  y: number;
  /** Per-item state, e.g. a plot's crop. */
  plot?: PlotState;
}

export interface Layout {
  map: MapId;
  items: Placed[];
}

export type PlaceError =
  | 'out-of-bounds'
  | 'wrong-map'
  | 'wrong-area' // e.g. a bed on the wall rows, a picture on the floor
  | 'overlap'
  | 'blocked' // walls, the farmhouse
  | 'doorway'
  | 'blocks-path' // would cut off a door, the bed, the board…
  | 'plot-in-use'; // can't move or store a plot with a crop in it

export const PLACE_ERROR_TEXT: Record<PlaceError, string> = {
  'out-of-bounds': 'That’s outside the room.',
  'wrong-map': 'That doesn’t belong here.',
  'wrong-area': 'Floor things go on the floor, wall things on the wall.',
  overlap: 'Something is already there.',
  blocked: 'You can’t build there.',
  doorway: 'Keep the doorway clear.',
  'blocks-path': 'That would block the way to a door or something you use.',
  'plot-in-use': 'Harvest this plot first.',
};

export function tilesOf(p: { x: number; y: number }, def: PlaceableDef): Tile[] {
  const out: Tile[] = [];
  for (let j = 0; j < def.h; j++) for (let i = 0; i < def.w; i++) out.push({ x: p.x + i, y: p.y + j });
  return out;
}

/** Can the player stand on this tile? */
export function walkBlocker(layout: Layout, map: MapDef = MAPS[layout.map]): (x: number, y: number) => boolean {
  const solid = new Set<number>();
  for (const it of layout.items) {
    const d = getDef(it.defId);
    if (d.solid && d.layer === 'floor') for (const t of tilesOf(it, d)) solid.add(t.y * map.w + t.x);
  }
  return (x, y) => map.baseSolid(x, y) || solid.has(y * map.w + x);
}

/** Tiles from which an item can be used: any walkable tile touching its footprint (or on it, for walk-on items like plots). */
export function accessTiles(it: Placed, blocked: (x: number, y: number) => boolean): Tile[] {
  const d = getDef(it.defId);
  const fp = tilesOf(it, d);
  if (!d.solid) return fp.filter((t) => !blocked(t.x, t.y));
  const out: Tile[] = [];
  const seen = new Set<string>();
  for (const t of fp)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const n = { x: t.x + dx, y: t.y + dy };
      const k = `${n.x},${n.y}`;
      if (seen.has(k) || fp.some((f) => f.x === n.x && f.y === n.y) || blocked(n.x, n.y)) continue;
      seen.add(k);
      out.push(n);
    }
  return out;
}

/**
 * Would placing `defId` with its top-left at (x, y) be allowed?
 * `ignoreUid` is the item being moved (so it doesn't collide with itself).
 */
export function canPlace(layout: Layout, defId: string, x: number, y: number, ignoreUid?: number): PlaceError | null {
  const map = MAPS[layout.map];
  const def = getDef(defId);
  if (!def.maps.includes(layout.map)) return 'wrong-map';
  const fp = tilesOf({ x, y }, def);
  if (fp.some((t) => t.x < 0 || t.y < 0 || t.x >= map.w || t.y >= map.h)) return 'out-of-bounds';
  if (fp.some((t) => !map.allows(def.layer, t.x, t.y))) return 'wrong-area';
  if (def.layer !== 'wall' && fp.some((t) => map.baseSolid(t.x, t.y))) return 'blocked';
  if (fp.some((t) => map.reserved.some((r) => r.x === t.x && r.y === t.y))) return 'doorway';
  const others = layout.items.filter((it) => it.uid !== ignoreUid);
  for (const it of others) {
    const d = getDef(it.defId);
    if (d.layer !== def.layer) continue;
    const theirs = tilesOf(it, d);
    if (fp.some((t) => theirs.some((o) => o.x === t.x && o.y === t.y))) return 'overlap';
  }
  if (def.solid && def.layer === 'floor') {
    const candidate: Layout = { ...layout, items: [...others, { uid: -1, defId, x, y }] };
    if (!everythingReachable(candidate)) return 'blocks-path';
  }
  return null;
}

/** From the arrival spot, can the player reach every door and every usable item? */
export function everythingReachable(layout: Layout): boolean {
  const map = MAPS[layout.map];
  const blocked = walkBlocker(layout, map);
  const start = map.spawn;
  if (blocked(start.x, start.y)) return false;
  const seen = reachable(start, map.w, map.h, blocked);
  const ok = (t: Tile) => seen.has(t.y * map.w + t.x);
  if (!map.warps.every(ok)) return false;
  return layout.items.every((it) => {
    const d = getDef(it.defId);
    if (!d.interact) return true;
    return accessTiles(it, blocked).some(ok);
  });
}

export function itemAt(layout: Layout, x: number, y: number, layers: Array<PlaceableDef['layer']> = ['wall', 'floor', 'rug']): Placed | undefined {
  for (const layer of layers) {
    const hit = layout.items.find((it) => {
      const d = getDef(it.defId);
      return d.layer === layer && tilesOf(it, d).some((t) => t.x === x && t.y === y);
    });
    if (hit) return hit;
  }
  return undefined;
}

/** Items that can never be stored away (you always need a bed, a mirror, a bin and a board). */
export const ESSENTIAL = new Set(['bed', 'mirror', 'shipping-bin', 'notice-board']);

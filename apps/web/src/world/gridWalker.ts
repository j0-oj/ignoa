/**
 * Grid Step movement (chosen from the movement prototypes).
 * - The farmer always stands on a tile and steps one tile at a time, in 4 directions.
 * - Constant speed between tiles; only the last step of a tap-route eases out.
 * - A quick key press turns in place; holding walks. Held keys chain steps with no hitch.
 * - Walking into something gives a small bump.
 * - Tap: 4-way route with a corner marker on the target tile.
 */
import type { Tile } from '@ignoa/engine';
import { T } from './render';

export type Dir = 'up' | 'down' | 'left' | 'right';
export const STEP_MS = 190;
const TURN_MS = 80;
const BUMP_MS = 140;
const DIR_KEYS: Record<string, [number, number]> = {
  w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0],
};
export const isDirKey = (k: string) => k in DIR_KEYS;

const dirOf = (dx: number, dy: number): Dir => (dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'up' : 'down');
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
export const tileCenter = (t: Tile) => ({ x: t.x * T + 8, y: t.y * T + 10 });
export const DIR_VEC: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** 4-way BFS route (no diagonal corner-cutting on a grid). Returns the tiles after `from`, or null. */
export function route4(from: Tile, goal: Tile, blocked: (x: number, y: number) => boolean, w: number, h: number): Tile[] | null {
  if (from.x === goal.x && from.y === goal.y) return [];
  if (blocked(goal.x, goal.y)) return null;
  const key = (x: number, y: number) => y * w + x;
  const prev = new Map<number, number>([[key(from.x, from.y), -1]]);
  const q: Tile[] = [from];
  while (q.length) {
    const c = q.shift()!;
    if (c.x === goal.x && c.y === goal.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = c.x + dx, ny = c.y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || prev.has(key(nx, ny)) || blocked(nx, ny)) continue;
      prev.set(key(nx, ny), key(c.x, c.y));
      q.push({ x: nx, y: ny });
    }
  }
  if (!prev.has(key(goal.x, goal.y))) return null;
  const out: Tile[] = [];
  for (let k = key(goal.x, goal.y); k !== key(from.x, from.y); k = prev.get(k)!) out.unshift({ x: k % w, y: Math.floor(k / w) });
  return out;
}

export class GridWalker {
  tile: Tile;
  x: number;
  y: number;
  dir: Dir = 'down';
  moving = false;
  /** Distance walked: drives the footstep animation so steps match speed. */
  walked = 0;
  bumpX = 0;
  bumpY = 0;
  private step: { from: { x: number; y: number }; to: { x: number; y: number }; k: number; last: boolean } | null = null;
  private route: Tile[] = [];
  private onArrive: (() => void) | null = null;
  private bump: { dx: number; dy: number; t: number } | null = null;
  private pressedAt = new Map<string, number>();
  marker: { x: number; y: number; born: number; done: number } | null = null;

  constructor(start: Tile, dir: Dir = 'down') {
    this.tile = { ...start };
    const c = tileCenter(start);
    this.x = c.x;
    this.y = c.y;
    this.dir = dir;
  }

  /** The tile the farmer is facing (for E / Space). */
  facing(): Tile {
    const [dx, dy] = DIR_VEC[this.dir];
    return { x: this.tile.x + dx, y: this.tile.y + dy };
  }

  /** Walk a route to `goal`; `then` runs on arrival (e.g. use the item). Returns false if unreachable. */
  walkTo(goal: Tile, blocked: (x: number, y: number) => boolean, w: number, h: number, t: number, then?: () => void, face?: Tile): boolean {
    const r = route4(this.tile, goal, blocked, w, h);
    if (r === null) return false;
    this.route = r;
    this.marker = { ...goal, born: t, done: 0 };
    this.onArrive = () => {
      if (face) this.dir = dirOf(Math.sign(face.x - this.tile.x), face.x === this.tile.x ? Math.sign(face.y - this.tile.y) : 0);
      then?.();
    };
    if (!r.length && !this.step) this.arrive(t);
    return true;
  }

  stop() {
    this.route = [];
    this.onArrive = null;
    this.marker = null;
  }

  private arrive(t: number) {
    if (this.marker && !this.marker.done) this.marker.done = t;
    const cb = this.onArrive;
    this.onArrive = null;
    cb?.();
  }

  /**
   * Advance one frame. `keys` are held keys. Returns the tile just stepped onto (to check doors), or null.
   */
  update(dt: number, keys: ReadonlySet<string>, t: number, blocked: (x: number, y: number) => boolean): Tile | null {
    const now = t * 1000;
    for (const k of keys) if (isDirKey(k) && !this.pressedAt.has(k)) this.pressedAt.set(k, now);
    for (const k of [...this.pressedAt.keys()]) if (!keys.has(k)) this.pressedAt.delete(k);
    let entered: Tile | null = null;

    if (this.step) {
      this.step.k += (dt * 1000) / STEP_MS;
      const k = Math.min(1, this.step.k);
      const e = this.step.last ? easeOut(k) : k;
      const nx = this.step.from.x + (this.step.to.x - this.step.from.x) * e;
      const ny = this.step.from.y + (this.step.to.y - this.step.from.y) * e;
      this.walked += Math.hypot(nx - this.x, ny - this.y);
      this.x = nx;
      this.y = ny;
      this.moving = true;
      if (this.step.k >= 1) {
        this.step = null;
        entered = { ...this.tile };
        if (!this.route.length && this.onArrive) this.arrive(t);
      }
    }
    if (!this.step) {
      const held = [...this.pressedAt.entries()].sort((a, b) => b[1] - a[1])[0];
      if (held) {
        if (this.route.length || this.onArrive) this.stop();
        const [dx, dy] = DIR_KEYS[held[0]]!;
        if (this.moving || now - held[1] >= TURN_MS) this.tryStep(dx, dy, t, false, blocked);
        else this.dir = dirOf(dx, dy); // quick press: turn in place
      } else if (this.route.length) {
        const n = this.route.shift()!;
        if (!this.tryStep(n.x - this.tile.x, n.y - this.tile.y, t, this.route.length === 0, blocked)) this.stop(); // something moved into the way
      }
      if (!this.step) this.moving = false;
    }
    if (this.bump) {
      const k = ((t - this.bump.t) * 1000) / BUMP_MS;
      const o = k < 1 ? Math.sin(k * Math.PI) * 2 : 0;
      this.bumpX = this.bump.dx * o;
      this.bumpY = this.bump.dy * o;
      if (k >= 1) this.bump = null;
    }
    return entered;
  }

  private tryStep(dx: number, dy: number, t: number, last: boolean, blocked: (x: number, y: number) => boolean) {
    this.dir = dirOf(dx, dy);
    const n = { x: this.tile.x + dx, y: this.tile.y + dy };
    if (blocked(n.x, n.y)) {
      if (!this.bump) this.bump = { dx, dy, t };
      return false;
    }
    this.step = { from: tileCenter(this.tile), to: tileCenter(n), k: 0, last };
    this.tile = n;
    return true;
  }

  /** Target-tile corners: settle in on tap, fade out on arrival. */
  drawMarker(c: CanvasRenderingContext2D, t: number) {
    const m = this.marker;
    if (!m) return;
    const fade = m.done ? 1 - (t - m.done) / 0.2 : 1;
    if (fade <= 0) { this.marker = null; return; }
    const i = -Math.round(3 * (1 - easeOut(Math.min(1, (t - m.born) / 0.15))));
    const x = m.x * T, y = m.y * T;
    c.globalAlpha = Math.max(0, fade);
    c.fillStyle = '#f4ead5';
    const L = (hx: number, hy: number, vx: number, vy: number) => { c.fillRect(hx, hy, 4, 1); c.fillRect(vx, vy, 1, 4); };
    L(x + i, y + i, x + i, y + i);
    L(x + T - 4 - i, y + i, x + T - 1 - i, y + i);
    L(x + i, y + T - 1 - i, x + i, y + T - 4 - i);
    L(x + T - 4 - i, y + T - 1 - i, x + T - 1 - i, y + T - 4 - i);
    c.globalAlpha = 1;
  }
}

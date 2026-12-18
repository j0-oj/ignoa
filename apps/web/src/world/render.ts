import { CATALOG, FARMHOUSE, FARM_GATE, getDef, tilesOf, type Layout, type MapDef, type Placed } from '@ignoa/engine';
import { draw, type Atlas } from '../art/atlas';

export const T = 16; // tile size in art pixels

export const WORLD_SPRITES = [
  ...new Set(Object.values(CATALOG).map((d) => d.sprite)),
  'tile_grass', 'tile_grass_flowers', 'tile_path', 'tile_soil_dry', 'tile_soil_wet',
  'prop_shipping_bin_open', 'prop_farm_gate', 'prop_bed_decorated',
  ...['carrot', 'potato', 'cabbage', 'strawberry'].flatMap((c) => [0, 1, 2, 3].map((s) => `crop_${c}_${s}`)),
  ...['carrot', 'potato', 'cabbage', 'strawberry'].map((c) => `icon_crop_${c}`),
  'npc_chicken_idle_0', 'npc_chicken_idle_1', 'npc_chicken_brown_idle_0', 'npc_chicken_brown_idle_1', 'npc_cow_idle_0', 'npc_cow_idle_1',
  'farmer_standin', 'farmer_wake', 'prop_farmhouse_exterior',
  ...['wall_top_0', 'wall_top_1', 'wall_skirting', 'floor_0', 'floor_1', 'floor_2', 'door', 'wall_corner_l', 'wall_corner_r', 'wall_edge_l', 'wall_edge_r'].map((n) => `tile_room_${n}`),
  ...['h', 'v', 'corner_tl', 'corner_tr', 'corner_bl', 'corner_br', 'gate_l', 'gate_r', 'end'].map((n) => `tile_hedge_${n}`), 'ui_alert_exclaim_0', 'ui_alert_exclaim_1',
  ...(['n1', 'n2', 'n3'] as const).flatMap((p) => (['down', 'up', 'left', 'right'] as const).flatMap((d) => [`farmer_${p}_idle_${d}`, ...[0, 1, 2, 3].map((f) => `farmer_${p}_walk_${d}_${f}`)])), 'farmer_water_down', 'ogonek_float_0', 'ogonek_float_1', 'ogonek_float_2', 'ogonek_float_3', 'prop_nest_eggs',
];

const rect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string) => {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), w, h);
};

/* ---------------------------------------------------------- base maps (fixed parts) */

/** My Room shell: art-pack room tiles (2 wall rows, plank floor, door mat), with a code fallback. */
export function buildRoomBase(map: MapDef, atlas: Atlas): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = map.w * T;
  cv.height = map.h * T;
  const c = cv.getContext('2d')!;
  const door = map.warps[0]!;
  if (atlas.has('tile_room_floor_0') && atlas.has('tile_room_wall_top_0')) {
    const tile = (n: string, x: number, y: number) => c.drawImage(atlas.get(n).img, x * T, y * T);
    for (let y = 0; y < map.h; y++)
      for (let x = 0; x < map.w; x++) {
        const last = map.w - 1;
        if (y === 0) tile(x === 0 ? 'tile_room_wall_corner_l' : x === last ? 'tile_room_wall_corner_r' : `tile_room_wall_top_${(x * 5) % 3 === 0 ? 1 : 0}`, x, y);
        else if (y === 1) tile('tile_room_wall_skirting', x, y);
        else if (x === door.x && y === door.y) tile('tile_room_door', x, y);
        else if (x === 0) tile('tile_room_wall_edge_l', x, y);
        else if (x === last) tile('tile_room_wall_edge_r', x, y);
        else tile(`tile_room_floor_${(x * 7 + y * 3) % 5 === 0 ? 1 : (x + y * 11) % 13 === 0 ? 2 : 0}`, x, y);
      }
    return cv;
  }
  rect(c, 0, 0, cv.width, 2 * T, '#b58457'); // fallback wall
  for (let x = 0; x < cv.width; x += 8) rect(c, x, 0, 1, 2 * T - 4, '#9c6d45');
  rect(c, 0, 2 * T - 4, cv.width, 4, '#6e4529');
  for (let y = 2 * T; y < cv.height; y += 8) {
    rect(c, 0, y, cv.width, 8, (y / 8) % 2 ? '#c99a6a' : '#c4945f');
    rect(c, 0, y, cv.width, 1, '#ad7f52');
  }
  rect(c, door.x * T, door.y * T + 2, T, 8, '#a8744b');
  return cv;
}

/** Farm ground, hedge and farmhouse from the art pack (code-drawn fallbacks if a sprite is missing). */
export function buildFarmBase(map: MapDef, atlas: Atlas): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = map.w * T;
  cv.height = map.h * T;
  const c = cv.getContext('2d')!;
  const grass = atlas.get('tile_grass'), flowers = atlas.get('tile_grass_flowers'), path = atlas.get('tile_path');
  const isPath = (x: number, y: number) => (x === 4 && y >= 5 && y <= 8) || (y === 7 && x >= 4) || (y === 8 && x >= 4 && x <= 5);
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const img = isPath(x, y) ? path : (x * 7 + y * 13) % 11 === 0 ? flowers : grass;
      c.drawImage(img.img, x * T, y * T);
    }
  // hedge border (art tiles when present; the gap on the right is the gate to the village)
  const hasHedge = atlas.has('tile_hedge_h');
  const gate = (y: number) => FARM_GATE.some((g) => g.y === y);
  const R = map.w - 1, B = map.h - 1;
  const hedgeAt = (x: number, y: number) => {
    if (!hasHedge) return hedge(c, x * T, y * T);
    let n = 'tile_hedge_h';
    if (x === 0 && y === 0) n = 'tile_hedge_corner_tl';
    else if (x === R && y === 0) n = 'tile_hedge_corner_tr';
    else if (x === 0 && y === B) n = 'tile_hedge_corner_bl';
    else if (x === R && y === B) n = 'tile_hedge_corner_br';
    else if (x === R && (gate(y + 1) || gate(y - 1))) n = 'tile_hedge_end';
    else if (x === 0 || x === R) n = 'tile_hedge_v';
    c.drawImage(atlas.get(n).img, x * T, y * T);
  };
  for (let x = 0; x < map.w; x++) for (const y of [0, B]) hedgeAt(x, y);
  for (let y = 1; y < B; y++) {
    hedgeAt(0, y);
    if (!gate(y)) hedgeAt(R, y);
  }
  if (atlas.has('prop_farmhouse_exterior')) {
    // 6×4 tiles, door at column 3 of the bottom row = the FARMHOUSE door tile
    draw(c, atlas.get('prop_farmhouse_exterior'), (FARMHOUSE.x + FARMHOUSE.w / 2) * T, (FARMHOUSE.y + FARMHOUSE.h) * T);
    return cv;
  }
  // farmhouse (placeholder)
  const hx = FARMHOUSE.x * T, hy = FARMHOUSE.y * T, hw = FARMHOUSE.w * T, hh = FARMHOUSE.h * T;
  rect(c, hx + 4, hy + hh - 4, hw - 8, 6, 'rgba(43,29,42,.25)');
  rect(c, hx + 6, hy + 22, hw - 12, hh - 22, '#2b1d2a');
  rect(c, hx + 8, hy + 24, hw - 16, hh - 26, '#ede0c7');
  for (const px of [8, 40, 72]) rect(c, hx + px, hy + 24, 4, hh - 26, '#664331');
  for (let k = 0; k < 14; k++) rect(c, hx + k, hy + 22 - k, hw - k * 2, 2, k % 3 ? '#9a4a3a' : '#7a3428'); // roof
  rect(c, hx + 22, hy + 30, 12, 10, '#2b1d2a');
  rect(c, hx + 23, hy + 31, 10, 8, '#a9d8e6'); // window
  rect(c, hx + 64, hy + 30, 12, 10, '#2b1d2a');
  rect(c, hx + 65, hy + 31, 10, 8, '#a9d8e6');
  const dx = 4 * T - hx;
  rect(c, hx + dx, hy + hh - 20, T, 20, '#2b1d2a');
  rect(c, hx + dx + 2, hy + hh - 18, T - 4, 18, '#8a5a3b'); // door
  rect(c, hx + dx + 10, hy + hh - 10, 2, 2, '#f0c85a');
  return cv;
}

function hedge(c: CanvasRenderingContext2D, x: number, y: number) {
  rect(c, x, y, T, T, '#3f6e4a');
  rect(c, x + 2, y + 2, 6, 5, '#4f8a5a');
  rect(c, x + 9, y + 7, 5, 5, '#4f8a5a');
  rect(c, x + 3, y + 10, 4, 4, '#5f9a64');
}

/* ---------------------------------------------------------- placed items */

export interface Drawable {
  y: number;
  draw: (c: CanvasRenderingContext2D) => void;
}

/** Bottom-centre of an item's footprint, in pixels. */
export const itemAnchor = (it: { x: number; y: number }, w: number, h: number) => ({ x: (it.x + w / 2) * T, y: (it.y + h) * T - 1 });

export interface DrawState {
  eggsReady: boolean;
  hidden?: number;
  /** Plots past the current unlock: drawn greyed with a lock. */
  lockedPlots?: Set<number>;
  /** Items whose use is still locked (coop before 20 words, barn before 30). */
  lockedItems?: Set<string>;
  /** The notice board has something new: yellow "!". */
  boardNews?: boolean;
}

export function itemDrawables(layout: Layout, atlas: Atlas, t: number, opts: DrawState): { under: Drawable[]; sorted: Drawable[] } {
  const under: Drawable[] = [];
  const sorted: Drawable[] = [];
  for (const it of layout.items) {
    if (it.uid === opts.hidden) continue;
    const d = getDef(it.defId);
    const draws = (c: CanvasRenderingContext2D) => {
      drawItem(c, atlas, it, t, opts.eggsReady && !opts.lockedItems?.has(it.defId));
      const a = itemAnchor(it, d.w, d.h);
      if (it.defId === 'plot' && opts.lockedPlots?.has(it.uid)) {
        c.fillStyle = 'rgba(58,42,60,.55)';
        c.fillRect(it.x * T, it.y * T, T, T);
        drawLock(c, it.x * T + 5, it.y * T + 5);
      }
      if (opts.lockedItems?.has(it.defId)) drawLock(c, Math.round(a.x) - 3, Math.round(a.y) - d.h * T - 14);
      if (it.defId === 'notice-board' && opts.boardNews) drawExclaim(c, atlas, Math.round(a.x), Math.round(a.y) - 36, t);
    };
    if (d.layer === 'rug' || d.layer === 'wall') under.push({ y: it.y, draw: draws });
    else sorted.push({ y: (it.y + d.h) * T, draw: draws });
  }
  return { under, sorted };
}

export function drawItem(c: CanvasRenderingContext2D, atlas: Atlas, it: Pick<Placed, 'x' | 'y' | 'defId' | 'plot'>, t: number, eggsReady = false, alpha?: number) {
  const d = getDef(it.defId);
  if (it.defId === 'plot') {
    const soil = atlas.get(it.plot?.watered ? 'tile_soil_wet' : 'tile_soil_dry');
    c.save();
    if (alpha !== undefined) c.globalAlpha = alpha;
    c.drawImage(soil.img, it.x * T, it.y * T);
    c.restore();
    if (it.plot?.crop) {
      const sway = it.plot.stage >= 2 && Math.sin(t * 2 + it.x) > 0.6 ? 1 : 0;
      draw(c, atlas.get(`crop_${it.plot.crop}_${it.plot.stage}`), it.x * T + 8 + sway, it.y * T + 14, { alpha });
    }
    return;
  }
  const s = atlas.get(d.sprite);
  if (s.ax === 0 && s.ay === 0) {
    for (const tile of tilesOf(it, d)) draw(c, s, tile.x * T, tile.y * T, { alpha });
    return;
  }
  const a = itemAnchor(it, d.w, d.h);
  draw(c, s, a.x, a.y, { alpha });
  if (it.defId === 'coop' && eggsReady) draw(c, atlas.get('prop_nest_eggs'), a.x + 14, a.y);
}

/** Green/red footprint while decorating. */
export function drawGhostTiles(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, valid: boolean) {
  c.fillStyle = valid ? 'rgba(124,200,110,.35)' : 'rgba(216,88,78,.4)';
  c.fillRect(x * T, y * T, w * T, h * T);
  c.strokeStyle = valid ? '#7cc86e' : '#d8584e';
  c.lineWidth = 1;
  c.strokeRect(x * T + 0.5, y * T + 0.5, w * T - 1, h * T - 1);
}

/** Tiny pixel padlock. */
export function drawLock(c: CanvasRenderingContext2D, x: number, y: number) {
  c.fillStyle = '#2b1d2a';
  c.fillRect(x, y + 2, 6, 5);
  c.fillRect(x + 1, y, 4, 1);
  c.fillRect(x + 1, y, 1, 3);
  c.fillRect(x + 4, y, 1, 3);
  c.fillStyle = '#c9b8d8';
  c.fillRect(x + 1, y + 3, 4, 3);
  c.fillStyle = '#2b1d2a';
  c.fillRect(x + 2, y + 4, 2, 1);
}

/** Yellow "!" over the notice board (uses the art pack's sprite once it exists). */
export function drawExclaim(c: CanvasRenderingContext2D, atlas: Atlas, x: number, y: number, t: number) {
  const bob = Math.floor(t * 2.5) % 2;
  const name = `ui_alert_exclaim_${bob}`;
  if (atlas.has(name)) return draw(c, atlas.get(name), x, y);
  const yy = y - bob;
  // outline, then yellow body with a light highlight
  c.fillStyle = '#2b1d2a';
  c.fillRect(x - 3, yy - 13, 7, 10);
  c.fillRect(x - 3, yy - 2, 7, 5);
  c.fillStyle = '#f6d04d';
  c.fillRect(x - 2, yy - 12, 5, 8);
  c.fillRect(x - 2, yy - 1, 5, 3);
  c.fillStyle = '#fff3b0';
  c.fillRect(x - 2, yy - 12, 2, 3);
  c.fillStyle = '#c99a3a';
  c.fillRect(x + 1, yy - 7, 2, 3);
}

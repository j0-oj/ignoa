import type { Layer, MapId } from './catalog';

export interface Tile {
  x: number;
  y: number;
}

export interface Warp extends Tile {
  /** Where stepping onto this tile takes you. 'village' leaves the farm for the map/lessons. */
  to: MapId | 'village';
  /** Arrival tile on the destination map. */
  arrive?: Tile;
}

/** The fixed shape of a map: size, walls, buildings, doors. Players decorate on top of it. */
export interface MapDef {
  id: MapId;
  w: number;
  h: number;
  /** Tiles that are part of the map itself and can't be walked through (walls, the farmhouse). */
  baseSolid(x: number, y: number): boolean;
  /** Which layer an item may use on this tile. */
  allows(layer: Layer, x: number, y: number): boolean;
  warps: Warp[];
  /** Tiles nothing may be placed on (doorways and the tile in front of them). */
  reserved: Tile[];
  /** Where the player first appears (inside the main door). Everything must stay reachable from here. */
  spawn: Tile;
}

/* My Room: 12×8 tiles. Rows 0–1 are wall (pictures, shelves, windows). Floor is rows 2–7. Door at the bottom. */
const ROOM_W = 12;
const ROOM_H = 8;
const ROOM_DOOR: Tile = { x: 6, y: 7 };

export const ROOM: MapDef = {
  id: 'room',
  w: ROOM_W,
  h: ROOM_H,
  baseSolid: (x, y) => y < 2 || x < 0 || y < 0 || x >= ROOM_W || y >= ROOM_H,
  allows: (layer, x, y) => {
    if (x < 0 || y < 0 || x >= ROOM_W || y >= ROOM_H) return false;
    return layer === 'wall' ? y < 2 : y >= 2;
  },
  warps: [{ ...ROOM_DOOR, to: 'farm', arrive: { x: 4, y: 6 } }],
  reserved: [ROOM_DOOR, { x: ROOM_DOOR.x, y: ROOM_DOOR.y - 1 }],
  spawn: { x: 6, y: 6 },
};

/* The farm: 28×16 tiles. Farmhouse fixed top-left (door at 4,5). The east gate leads to the village. */
const FARM_W = 28;
const FARM_H = 16;
export const FARMHOUSE = { x: 1, y: 1, w: 6, h: 4 };
const HOUSE_DOOR: Tile = { x: 4, y: 5 };
export const FARM_GATE: Tile[] = [{ x: FARM_W - 1, y: 7 }, { x: FARM_W - 1, y: 8 }];

const inHouse = (x: number, y: number) => x >= FARMHOUSE.x && x < FARMHOUSE.x + FARMHOUSE.w && y >= FARMHOUSE.y && y < FARMHOUSE.y + FARMHOUSE.h;

export const FARM: MapDef = {
  id: 'farm',
  w: FARM_W,
  h: FARM_H,
  baseSolid: (x, y) => x < 0 || y < 0 || x >= FARM_W || y >= FARM_H || inHouse(x, y) || y === 0 || x === 0 || y === FARM_H - 1 || (x === FARM_W - 1 && !FARM_GATE.some((g) => g.y === y)),
  allows: (layer, x, y) => layer !== 'wall' && x >= 0 && y >= 0 && x < FARM_W && y < FARM_H,
  warps: [
    { ...HOUSE_DOOR, to: 'room', arrive: { x: 6, y: 6 } },
    ...FARM_GATE.map((g) => ({ ...g, to: 'village' as const })),
  ],
  reserved: [HOUSE_DOOR, { x: HOUSE_DOOR.x, y: HOUSE_DOOR.y + 1 }, ...FARM_GATE, ...FARM_GATE.map((g) => ({ x: g.x - 1, y: g.y }))],
  spawn: { x: 4, y: 6 },
};

export const MAPS: Record<MapId, MapDef> = { room: ROOM, farm: FARM };

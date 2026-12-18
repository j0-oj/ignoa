/**
 * Everything the player can place on a map: furniture in My Room, structures and decorations on the farm.
 * Core (shared by every language). Russian names are the `locale-ru` skin and live alongside for now.
 */

export type MapId = 'room' | 'farm';

/**
 * Which part of a map an item sits in.
 * - floor: blocks walking if `solid`
 * - rug: under furniture, never blocks walking
 * - wall: the room's wall rows only
 */
export type Layer = 'floor' | 'rug' | 'wall';

/** What happens when the player uses the item. */
export type Interaction = 'sleep' | 'mirror' | 'board' | 'ship' | 'nest' | 'cow' | 'plot' | 'well';

export interface PlaceableDef {
  id: string;
  name: string;
  ru: string;
  /** Footprint in tiles. (x, y) of a placed item is its top-left tile. */
  w: number;
  h: number;
  layer: Layer;
  maps: MapId[];
  solid: boolean;
  interact?: Interaction;
  /** Sprite name in the art pack, drawn bottom-centre on the footprint. */
  sprite: string;
  /** Shop price in coins (furniture shop); undefined = not sold. */
  price?: number;
}

const def = (d: PlaceableDef) => d;

export const CATALOG: Record<string, PlaceableDef> = Object.fromEntries(
  [
    // ---- My Room
    def({ id: 'bed', name: 'Bed', ru: 'Крова́ть', w: 3, h: 2, layer: 'floor', maps: ['room'], solid: true, interact: 'sleep', sprite: 'prop_bed' }),
    def({ id: 'mirror', name: 'Wardrobe mirror', ru: 'Зе́ркало', w: 1, h: 1, layer: 'floor', maps: ['room'], solid: true, interact: 'mirror', sprite: 'prop_mirror' }),
    def({ id: 'wardrobe', name: 'Wardrobe', ru: 'Шкаф', w: 2, h: 1, layer: 'floor', maps: ['room'], solid: true, sprite: 'prop_wardrobe', price: 120 }),
    def({ id: 'armchair', name: 'Armchair', ru: 'Кре́сло', w: 2, h: 1, layer: 'floor', maps: ['room'], solid: true, sprite: 'prop_armchair', price: 90 }),
    def({ id: 'desk', name: 'Desk', ru: 'Стол', w: 2, h: 1, layer: 'floor', maps: ['room'], solid: true, sprite: 'prop_desk', price: 80 }),
    def({ id: 'tea-table', name: 'Tea table', ru: 'Ча́йный сто́лик', w: 2, h: 1, layer: 'floor', maps: ['room'], solid: true, sprite: 'prop_tea_table', price: 70 }),
    def({ id: 'lamp-table', name: 'Table lamp', ru: 'Ла́мпа', w: 1, h: 1, layer: 'floor', maps: ['room'], solid: true, sprite: 'prop_lamp_table', price: 40 }),
    def({ id: 'reading-lamp', name: 'Reading lamp', ru: 'Торше́р', w: 1, h: 1, layer: 'floor', maps: ['room'], solid: true, sprite: 'prop_reading_lamp', price: 55 }),
    def({ id: 'radio', name: 'Radio', ru: 'Ра́дио', w: 1, h: 1, layer: 'floor', maps: ['room'], solid: true, sprite: 'prop_radio', price: 60 }),
    def({ id: 'rug', name: 'Rug', ru: 'Ковёр', w: 4, h: 1, layer: 'rug', maps: ['room'], solid: false, sprite: 'prop_rug', price: 50 }),
    def({ id: 'potted-plant', name: 'Potted plant', ru: 'Цвето́к в горшке́', w: 1, h: 1, layer: 'floor', maps: ['room', 'farm'], solid: true, sprite: 'prop_potted_plant', price: 25 }),
    def({ id: 'shelf', name: 'Wall shelf', ru: 'По́лка', w: 2, h: 1, layer: 'wall', maps: ['room'], solid: false, sprite: 'prop_shelf_deco', price: 45 }),
    def({ id: 'picture', name: 'Picture', ru: 'Карти́на', w: 1, h: 1, layer: 'wall', maps: ['room'], solid: false, sprite: 'prop_wall_picture', price: 35 }),
    def({ id: 'picture-2', name: 'Small picture', ru: 'Карти́нка', w: 1, h: 1, layer: 'wall', maps: ['room'], solid: false, sprite: 'prop_wall_picture_2', price: 30 }),
    def({ id: 'clock', name: 'Wall clock', ru: 'Часы́', w: 1, h: 1, layer: 'wall', maps: ['room'], solid: false, sprite: 'prop_clock', price: 40 }),
    def({ id: 'window', name: 'Window', ru: 'Окно́', w: 2, h: 2, layer: 'wall', maps: ['room'], solid: false, sprite: 'prop_window_farmhouse' }),
    def({ id: 'hanging-plant', name: 'Hanging plant', ru: 'Подвесно́й цвето́к', w: 1, h: 1, layer: 'wall', maps: ['room'], solid: false, sprite: 'prop_hanging_plant', price: 30 }),
    // ---- Farm
    def({ id: 'plot', name: 'Garden plot', ru: 'Гря́дка', w: 1, h: 1, layer: 'rug', maps: ['farm'], solid: false, interact: 'plot', sprite: 'tile_soil_dry', price: 5 }),
    def({ id: 'shipping-bin', name: 'Shipping bin', ru: 'Я́щик для прода́жи', w: 1, h: 1, layer: 'floor', maps: ['farm'], solid: true, interact: 'ship', sprite: 'prop_shipping_bin_closed' }),
    def({ id: 'notice-board', name: 'Notice board', ru: 'Доска́ объявле́ний', w: 2, h: 1, layer: 'floor', maps: ['farm'], solid: true, interact: 'board', sprite: 'prop_notice_board_world' }),
    def({ id: 'coop', name: 'Chicken coop', ru: 'Куря́тник', w: 2, h: 2, layer: 'floor', maps: ['farm'], solid: true, interact: 'nest', sprite: 'prop_coop' }),
    def({ id: 'barn', name: 'Barn', ru: 'Хлев', w: 3, h: 2, layer: 'floor', maps: ['farm'], solid: true, interact: 'cow', sprite: 'prop_barn' }),
    def({ id: 'well', name: 'Well', ru: 'Коло́дец', w: 1, h: 1, layer: 'floor', maps: ['farm'], solid: true, interact: 'well', sprite: 'prop_well' }),
    def({ id: 'fence', name: 'Fence', ru: 'Забо́р', w: 1, h: 1, layer: 'floor', maps: ['farm'], solid: true, sprite: 'tile_fence_h', price: 4 }),
    def({ id: 'fence-post', name: 'Fence post', ru: 'Столб', w: 1, h: 1, layer: 'floor', maps: ['farm'], solid: true, sprite: 'tile_fence_post', price: 3 }),
  ].map((d) => [d.id, d]),
);

export function getDef(id: string): PlaceableDef {
  const d = CATALOG[id];
  if (!d) throw new Error(`Unknown placeable “${id}”`);
  return d;
}

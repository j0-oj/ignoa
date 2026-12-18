import { getDef, type MapId } from './catalog';
import { canPlace, ESSENTIAL, type CropId, type Layout, type PlaceError, type Placed, type PlotState } from './layout';

/* ------------------------------------------------------------------ crops */

export interface CropDef {
  id: CropId;
  name: string;
  ru: string;
  /** Watered days needed per growth stage (stage 0 → 3). */
  daysPerStage: number;
  seedPrice: number;
  sellPrice: number;
}

export const CROPS: Record<CropId, CropDef> = {
  carrot: { id: 'carrot', name: 'Carrot', ru: 'морко́вь', daysPerStage: 1, seedPrice: 10, sellPrice: 35 },
  potato: { id: 'potato', name: 'Potato', ru: 'карто́шка', daysPerStage: 1, seedPrice: 8, sellPrice: 28 },
  cabbage: { id: 'cabbage', name: 'Cabbage', ru: 'капу́ста', daysPerStage: 2, seedPrice: 15, sellPrice: 70 },
  strawberry: { id: 'strawberry', name: 'Strawberry', ru: 'клубни́ка', daysPerStage: 1, seedPrice: 20, sellPrice: 60 },
};
export const RIPE = 3;

/** Item ids in the inventory: `seed:carrot`, `crop:carrot`, `egg`, `furniture:armchair`. */
export type ItemId = `seed:${CropId}` | `crop:${CropId}` | 'egg' | `furniture:${string}`;

export const EGG_PRICE = 15;
export const priceOf = (item: string): number =>
  item === 'egg' ? EGG_PRICE : item.startsWith('crop:') ? CROPS[item.slice(5) as CropId]?.sellPrice ?? 0 : 0;

/* ------------------------------------------------------------------ world */

export interface Quest {
  id: string;
  title: string;
  detail: string;
  /** Counter in `today` this quest watches. */
  counter: keyof DayStats | 'lessonCleared' | 'words';
  goal: number;
  reward: number;
  claimed: boolean;
}

export interface DayStats {
  watered: number;
  shipped: number;
  eggs: number;
}

export interface DaySummary {
  day: number;
  sold: Array<{ item: string; qty: number; coins: number }>;
  coins: number;
  grew: number;
  ripe: number;
  /** Watering not unlocked yet: rain watered every crop. */
  rained: boolean;
}

export interface World {
  version: 1;
  day: number;
  coins: number;
  inventory: Record<string, number>;
  maps: Record<MapId, Layout>;
  /** In the shipping bin, sold overnight. */
  shipping: Record<string, number>;
  today: DayStats;
  eggsReady: boolean;
  /** What sold last night: shown on the notice board. */
  summary: DaySummary | null;
  quests: Quest[];
  /** Set by the lesson flow when today's cave floor is cleared. */
  lessonCleared: boolean;
  /** Your personal dictionary (word book): item ids of words from lessons you've cleared. Watering reviews only these. */
  dictionary: string[];
  /** Lesson progress: how many times each lesson's cave floor was cleared (first clear pays more). */
  progress: Record<string, { clears: number }>;
  /** Farm unlocks already granted (so seed gifts are given once). */
  unlocked: string[];
  /** What the player last saw on the notice board; anything newer shows a yellow "!". */
  boardSeen: string;
  nextUid: number;
}

const emptyPlot = (): PlotState => ({ crop: null, stage: 0, growth: 0, watered: false });

export function newWorld(): World {
  let uid = 1;
  const p = (defId: string, x: number, y: number, extra: Partial<Placed> = {}): Placed => ({ uid: uid++, defId, x, y, ...extra });
  const room: Layout = {
    map: 'room',
    items: [
      p('bed', 1, 2),
      p('mirror', 10, 2),
      p('rug', 4, 4),
      p('lamp-table', 4, 2),
      p('window', 5, 0),
      p('clock', 2, 0),
    ],
  };
  const plots: Placed[] = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) plots.push(p('plot', 10 + i, 9 + j, { plot: emptyPlot() }));
  // A few things already growing on day 1, so the first watering matters.
  plots[0]!.plot = { crop: 'carrot', stage: 1, growth: 0, watered: false };
  plots[1]!.plot = { crop: 'potato', stage: 2, growth: 0, watered: false };
  plots[2]!.plot = { crop: 'strawberry', stage: 3, growth: 0, watered: false };
  const farm: Layout = {
    map: 'farm',
    items: [
      p('notice-board', 5, 5), // beside the farmhouse door
      p('shipping-bin', 8, 9),
      p('coop', 19, 3),
      p('barn', 22, 10),
      p('well', 16, 5),
      ...plots,
      ...[8, 9, 10, 11].map((x) => p('fence', x, 13)),
    ],
  };
  const w: World = {
    version: 1,
    day: 1,
    coins: 100,
    inventory: { 'seed:carrot': 3, 'furniture:armchair': 1, 'furniture:potted-plant': 2, 'furniture:picture': 1 },
    maps: { room, farm },
    shipping: {},
    today: { watered: 0, shipped: 0, eggs: 0 },
    eggsReady: true,
    summary: null,
    quests: [],
    lessonCleared: false,
    dictionary: [],
    progress: {},
    unlocked: ['start'],
    boardSeen: '',
    nextUid: uid,
  };
  w.quests = dailyQuests(w);
  return w;
}

const clone = (w: World): World => structuredClone(w);
const add = (inv: Record<string, number>, item: string, n: number) => {
  inv[item] = (inv[item] ?? 0) + n;
  if (inv[item]! <= 0) delete inv[item];
};
const find = (w: World, map: MapId, uid: number) => w.maps[map].items.find((i) => i.uid === uid);

export type Result = { ok: true; world: World } | { ok: false; error: PlaceError | 'no-seed' | 'not-ripe' | 'already-watered' | 'nothing' | 'not-enough-coins' | 'essential' | 'watering-locked' | 'locked' };

/* ------------------------------------------------------------------ word book & the farm unlock ladder */

/**
 * The farm opens up as your word book grows: every chore is a way of reviewing your own words,
 * so each one waits until you have enough words for it. Numbers live here, in one place.
 */
export interface Unlock {
  id: 'start' | 'water' | 'coop' | 'cow' | 'field';
  words: number;
  title: string;
  detail: string;
  /** Usable garden plots from this unlock on. */
  plots?: number;
  /** Seed packets given once, when it unlocks. */
  seeds?: Partial<Record<CropId, number>>;
}

export const UNLOCKS: Unlock[] = [
  { id: 'start', words: 0, title: 'Your farm', detail: '5 plots, carrots, the shipping bin and the notice board. Rain waters the crops.', plots: 5 },
  { id: 'water', words: 10, title: 'Watering by review', detail: 'Water crops by answering a word from your word book. +5 plots and potato seeds.', plots: 10, seeds: { potato: 3 } },
  { id: 'coop', words: 20, title: 'The chicken coop', detail: 'Collect eggs from the coop.', seeds: {} },
  { id: 'cow', words: 30, title: 'The cow', detail: 'Visit the barn. Cabbage seeds.', seeds: { cabbage: 2 } },
  { id: 'field', words: 45, title: 'A bigger field', detail: '+5 plots and strawberry seeds.', plots: 15, seeds: { strawberry: 2 } },
];

export const isUnlocked = (w: World, id: Unlock['id']) => w.dictionary.length >= UNLOCKS.find((u) => u.id === id)!.words;
export const nextUnlock = (w: World): Unlock | null => UNLOCKS.find((u) => w.dictionary.length < u.words) ?? null;
export const plotLimit = (w: World) => Math.max(...UNLOCKS.filter((u) => w.dictionary.length >= u.words && u.plots).map((u) => u.plots!));

/** Plots are usable in the order they were made; the rest stay locked until the field grows. */
export function plotLocked(w: World, uid: number): boolean {
  const order = w.maps.farm.items.filter((i) => i.defId === 'plot').map((i) => i.uid).sort((a, b) => a - b);
  return order.indexOf(uid) >= plotLimit(w);
}

/** Watering is a review of your own words, so it opens once the word book has this many. */
export const WATERING_UNLOCK_WORDS = UNLOCKS.find((u) => u.id === 'water')!.words;
export const wateringUnlocked = (w: World) => isUnlocked(w, 'water');

/** Add words to the word book (e.g. every word of a lesson whose cave floor you cleared). Grants new unlocks. */
export function learnWords(w: World, ids: string[]): World {
  const n = clone(w);
  for (const id of ids) if (!n.dictionary.includes(id)) n.dictionary.push(id);
  let changed = false;
  for (const u of UNLOCKS) {
    if (n.dictionary.length >= u.words && !n.unlocked.includes(u.id)) {
      n.unlocked.push(u.id);
      for (const [crop, qty] of Object.entries(u.seeds ?? {})) add(n.inventory, `seed:${crop}`, qty!);
      changed = true;
    }
  }
  if (changed) n.quests = mergeQuests(n.quests, dailyQuests(n));
  return n;
}

/** Keep progress on quests that still exist; add the new ones. */
function mergeQuests(old: Quest[], fresh: Quest[]): Quest[] {
  return fresh.map((q) => old.find((o) => o.id === q.id) ?? q);
}

/* ------------------------------------------------------------------ lesson progress */

/** Record a cleared cave floor. Returns the coins it paid: first clear 60, replays 15 (+ combo bonus). */
export function clearLesson(w: World, lessonId: string, bonusCoins = 0): { world: World; coins: number; firstClear: boolean } {
  const n = clone(w);
  const prev = n.progress[lessonId]?.clears ?? 0;
  const coins = (prev === 0 ? 60 : 15) + bonusCoins;
  n.progress[lessonId] = { clears: prev + 1 };
  n.coins += coins;
  n.lessonCleared = true;
  return { world: n, coins, firstClear: prev === 0 };
}

/* ------------------------------------------------------------------ notice board "!" */

const boardKey = (w: World) => `${w.day}|${w.quests.map((q) => q.id).join(',')}`;
/** Something new on the board: a new day's summary, or new quests (for example after an unlock). */
export const boardHasNews = (w: World) => w.boardSeen !== boardKey(w);
export function markBoardSeen(w: World): World {
  return { ...w, boardSeen: boardKey(w) };
}

/** Bring an older save up to date (fields added after it was written). */
export function migrateWorld(w: World): World {
  const n = clone(w);
  n.dictionary ??= [];
  n.progress ??= {};
  n.boardSeen ??= '';
  n.unlocked ??= UNLOCKS.filter((u) => n.dictionary.length >= u.words).map((u) => u.id);
  return n;
}

/* ------------------------------------------------------------------ decorating */

/** Move an item already on the map. */
export function moveItem(w: World, map: MapId, uid: number, x: number, y: number): Result {
  const it = find(w, map, uid);
  if (!it) return { ok: false, error: 'nothing' };
  if (it.plot?.crop) return { ok: false, error: 'plot-in-use' };
  const err = canPlace(w.maps[map], it.defId, x, y, uid);
  if (err) return { ok: false, error: err };
  const n = clone(w);
  const m = find(n, map, uid)!;
  m.x = x;
  m.y = y;
  return { ok: true, world: n };
}

/** Put an item from the map into the bag. */
export function storeItem(w: World, map: MapId, uid: number): Result {
  const it = find(w, map, uid);
  if (!it) return { ok: false, error: 'nothing' };
  if (ESSENTIAL.has(it.defId)) return { ok: false, error: 'essential' };
  if (it.plot?.crop) return { ok: false, error: 'plot-in-use' };
  const n = clone(w);
  n.maps[map].items = n.maps[map].items.filter((i) => i.uid !== uid);
  add(n.inventory, `furniture:${it.defId}`, 1);
  return { ok: true, world: n };
}

/** Place an item from the bag. */
export function placeFromBag(w: World, map: MapId, defId: string, x: number, y: number): Result {
  if ((w.inventory[`furniture:${defId}`] ?? 0) < 1) return { ok: false, error: 'nothing' };
  const err = canPlace(w.maps[map], defId, x, y);
  if (err) return { ok: false, error: err };
  const n = clone(w);
  add(n.inventory, `furniture:${defId}`, -1);
  n.maps[map].items.push({ uid: n.nextUid++, defId, x, y, ...(defId === 'plot' ? { plot: emptyPlot() } : {}) });
  return { ok: true, world: n };
}

export function buy(w: World, item: string, price: number, qty = 1): Result {
  if (w.coins < price * qty) return { ok: false, error: 'not-enough-coins' };
  const n = clone(w);
  n.coins -= price * qty;
  add(n.inventory, item, qty);
  return { ok: true, world: n };
}

/** Put things in the bag (e.g. monster drops after a cave floor). */
export function addItems(w: World, items: Record<string, number>): World {
  const n = clone(w);
  for (const [k, q] of Object.entries(items)) add(n.inventory, k, q);
  return n;
}

/* ------------------------------------------------------------------ farming */

export function plant(w: World, uid: number, crop: CropId): Result {
  const it = find(w, 'farm', uid);
  if (!it?.plot) return { ok: false, error: 'nothing' };
  if (it.plot.crop) return { ok: false, error: 'plot-in-use' };
  if (plotLocked(w, uid)) return { ok: false, error: 'locked' };
  if ((w.inventory[`seed:${crop}`] ?? 0) < 1) return { ok: false, error: 'no-seed' };
  const n = clone(w);
  add(n.inventory, `seed:${crop}`, -1);
  find(n, 'farm', uid)!.plot = { crop, stage: 0, growth: 0, watered: false };
  return { ok: true, world: n };
}

/** Call only after the player answered the review card correctly. */
export function water(w: World, uid: number): Result {
  const it = find(w, 'farm', uid);
  if (!it?.plot?.crop) return { ok: false, error: 'nothing' };
  if (!wateringUnlocked(w)) return { ok: false, error: 'watering-locked' };
  if (it.plot.watered) return { ok: false, error: 'already-watered' };
  if (it.plot.stage >= RIPE) return { ok: false, error: 'nothing' };
  const n = clone(w);
  find(n, 'farm', uid)!.plot!.watered = true;
  n.today.watered += 1;
  return { ok: true, world: n };
}

export function harvest(w: World, uid: number): Result {
  const it = find(w, 'farm', uid);
  if (!it?.plot?.crop) return { ok: false, error: 'nothing' };
  if (it.plot.stage < RIPE) return { ok: false, error: 'not-ripe' };
  const n = clone(w);
  add(n.inventory, `crop:${it.plot.crop}`, 1);
  find(n, 'farm', uid)!.plot = emptyPlot();
  return { ok: true, world: n };
}

export function collectEggs(w: World): Result {
  if (!isUnlocked(w, 'coop')) return { ok: false, error: 'locked' };
  if (!w.eggsReady) return { ok: false, error: 'nothing' };
  const n = clone(w);
  n.eggsReady = false;
  add(n.inventory, 'egg', 2);
  n.today.eggs += 2;
  return { ok: true, world: n };
}

/** Put everything sellable of one kind into the shipping bin. */
export function ship(w: World, item: string, qty: number): Result {
  if ((w.inventory[item] ?? 0) < qty || qty < 1 || priceOf(item) === 0) return { ok: false, error: 'nothing' };
  const n = clone(w);
  add(n.inventory, item, -qty);
  n.shipping[item] = (n.shipping[item] ?? 0) + qty;
  n.today.shipped += qty;
  return { ok: true, world: n };
}

/* ------------------------------------------------------------------ quests */

export function questProgress(w: World, q: Quest): number {
  if (q.counter === 'lessonCleared') return w.lessonCleared ? 1 : 0;
  if (q.counter === 'words') return Math.min(q.goal, w.dictionary.length);
  return Math.min(q.goal, w.today[q.counter]);
}

export function dailyQuests(w: World): Quest[] {
  const growing = w.maps.farm.items.filter((i) => i.plot?.crop && i.plot.stage < RIPE).length;
  const qs: Quest[] = [
    { id: `d${w.day}-lesson`, title: 'Clear today’s cave floor', detail: 'Learn the lesson at the Schoolhouse, then calm every monster on its floor.', counter: 'lessonCleared', goal: 1, reward: 40, claimed: false },
    wateringUnlocked(w)
      ? { id: `d${w.day}-water`, title: `Water ${Math.max(1, Math.min(3, growing))} crops`, detail: 'Each watering asks one word from your word book. Answer it to water.', counter: 'watered', goal: Math.max(1, Math.min(3, growing)), reward: 20, claimed: false }
      : { id: `d${w.day}-words`, title: `Learn ${WATERING_UNLOCK_WORDS} words`, detail: `Clear lessons to fill your word book. At ${WATERING_UNLOCK_WORDS} words you can water crops by reviewing them. Until then, rain waters the farm at night.`, counter: 'words', goal: WATERING_UNLOCK_WORDS, reward: 30, claimed: false },
    { id: `d${w.day}-ship`, title: 'Ship something', detail: 'Put a crop or an egg in the shipping bin. It sells overnight.', counter: 'shipped', goal: 1, reward: 10, claimed: false },
  ];
  if (w.eggsReady && isUnlocked(w, 'coop')) qs.push({ id: `d${w.day}-eggs`, title: 'Collect eggs', detail: 'The hens have laid. Check the coop.', counter: 'eggs', goal: 1, reward: 10, claimed: false });
  return qs;
}

export function claimQuest(w: World, id: string): Result {
  const q = w.quests.find((x) => x.id === id);
  if (!q || q.claimed || questProgress(w, q) < q.goal) return { ok: false, error: 'nothing' };
  const n = clone(w);
  n.quests.find((x) => x.id === id)!.claimed = true;
  n.coins += q.reward;
  return { ok: true, world: n };
}

/* ------------------------------------------------------------------ sleeping: the day ends */

export function sleep(w: World): World {
  const n = clone(w);
  // 1. Shipping bin sells.
  const sold = Object.entries(n.shipping).map(([item, qty]) => ({ item, qty, coins: priceOf(item) * qty }));
  const coins = sold.reduce((s, x) => s + x.coins, 0);
  n.coins += coins;
  n.shipping = {};
  // 2. Watered crops grow; dry ones wait. Before watering unlocks, rain waters everything.
  const rained = !wateringUnlocked(n);
  let grew = 0;
  for (const it of n.maps.farm.items) {
    const p = it.plot;
    if (!p?.crop) continue;
    if ((p.watered || rained) && p.stage < RIPE) {
      p.growth += 1;
      if (p.growth >= CROPS[p.crop].daysPerStage) {
        p.stage += 1;
        p.growth = 0;
        grew += 1;
      }
    }
    p.watered = false;
  }
  const ripe = n.maps.farm.items.filter((i) => i.plot?.crop && i.plot.stage >= RIPE).length;
  n.summary = { day: n.day, sold, coins, grew, ripe, rained };
  // 3. New day.
  n.day += 1;
  n.today = { watered: 0, shipped: 0, eggs: 0 };
  n.eggsReady = true;
  n.lessonCleared = false;
  n.quests = dailyQuests(n);
  return n;
}

export function placedDef(it: Placed) {
  return getDef(it.defId);
}

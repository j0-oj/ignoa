import { create } from 'zustand';
import { PLACE_ERROR_TEXT, WATERING_UNLOCK_WORDS, migrateWorld, newWorld, type MapId, type PlaceError, type Result, type World } from '@ignoa/engine';
import { loadWorld, resetSave, saveWorld } from '../save/db';

/** Overlays opened from the top-down maps (front-facing close-ups and small panels). */
export type Overlay =
  | { kind: 'board' }
  | { kind: 'water'; uid: number }
  | { kind: 'plant'; uid: number }
  | { kind: 'ship' }
  | { kind: 'sleep' }
  | { kind: 'morning' }
  | null;

export interface Decor {
  /** What's being moved: an item on the map, or one from the bag. */
  sel: { from: 'map'; uid: number; defId: string } | { from: 'bag'; defId: string } | null;
  ghost: { x: number; y: number } | null;
}

interface WorldState {
  world: World | null;
  map: MapId;
  /** Where the farmer should appear next time a map mounts. */
  arrive: { x: number; y: number } | null;
  decorating: boolean;
  decor: Decor;
  overlay: Overlay;
  toast: string | null;
  menuOpen: boolean;
  /** When the world was last saved (ms). */
  savedAt: number | null;

  boot(): Promise<void>;
  apply(r: Result, success?: string): boolean;
  set(world: World): void;
  goTo(map: MapId, arrive?: { x: number; y: number }): void;
  setDecorating(on: boolean): void;
  setDecor(d: Partial<Decor>): void;
  open(o: Overlay): void;
  say(text: string): void;
  setMenu(open: boolean): void;
  /** Save right now (menu Save, and every time you sleep). */
  saveNow(): Promise<void>;
  /** Wipe the save and start again in bed on Day 1. */
  newGame(): Promise<void>;
}

const ERROR_TEXT: Record<string, string> = {
  ...PLACE_ERROR_TEXT,
  'no-seed': 'You don’t have those seeds.',
  'not-ripe': 'Not ripe yet.',
  'already-watered': 'Already watered today. It’ll grow overnight.',
  nothing: 'Nothing to do here.',
  'not-enough-coins': 'Not enough coins.',
  essential: 'You need this one. It can be moved, but not put away.',
} satisfies Record<PlaceError | string, string>;

export const lockedText = (have: number) =>
  `🔒 Watering opens when your word book has ${WATERING_UNLOCK_WORDS} words (you have ${have}). Clear lessons to learn words. Until then, rain waters the farm at night.`;

let saveTimer: ReturnType<typeof setTimeout> | undefined;

export const useWorld = create<WorldState>((set, get) => ({
  world: null,
  map: 'room',
  arrive: null,
  decorating: false,
  decor: { sel: null, ghost: null },
  overlay: null,
  toast: null,
  menuOpen: false,
  savedAt: null,

  async boot() {
    const saved = await loadWorld().catch(() => null);
    set({ world: saved ? migrateWorld(saved) : newWorld() });
    if (!saved) await saveWorld(get().world!);
  },

  /** Apply an engine result; on error, show the reason. Returns success. */
  apply(r, success) {
    if (!r.ok) {
      if (r.error === 'watering-locked') get().say(lockedText(get().world!.dictionary.length));
      else get().say(ERROR_TEXT[r.error] ?? 'You can’t do that.');
      return false;
    }
    get().set(r.world);
    if (success) get().say(success);
    return true;
  },

  set(world) {
    set({ world });
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void saveWorld(world).then(() => set({ savedAt: Date.now() })), 300);
  },

  setMenu(open) {
    set({ menuOpen: open });
  },
  async saveNow() {
    clearTimeout(saveTimer);
    const w = get().world;
    if (!w) return;
    await saveWorld(w);
    set({ savedAt: Date.now() });
  },
  async newGame() {
    clearTimeout(saveTimer);
    await resetSave();
    const w = newWorld();
    await saveWorld(w);
    set({ world: w, map: 'room', arrive: null, decorating: false, overlay: null, menuOpen: false, savedAt: Date.now() });
  },

  goTo(map, arrive) {
    set({ map, arrive: arrive ?? null, decorating: false, decor: { sel: null, ghost: null }, overlay: null });
  },
  setDecorating(on) {
    set({ decorating: on, decor: { sel: null, ghost: null } });
  },
  setDecor(d) {
    set({ decor: { ...get().decor, ...d } });
  },
  open(o) {
    set({ overlay: o });
  },
  say(text) {
    set({ toast: text });
    setTimeout(() => get().toast === text && set({ toast: null }), 2200);
  },
}));

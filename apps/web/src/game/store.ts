import { create } from 'zustand';
import { addItems, clearLesson, learnWords, type BattleState, type DropId, type Lesson, type Player } from '@ignoa/engine';
import content from '@ignoa/content/build/lessons.json';
import { useWorld } from '../world/store';

export type Screen = 'world' | 'map' | 'travel' | 'levels' | 'place' | 'school' | 'ready' | 'cave' | 'battle' | 'won' | 'lost';
/** Screens inside a lesson: no save point, and the menu offers "Leave". */
export const IN_LESSON: Screen[] = ['school', 'ready', 'cave', 'battle', 'won', 'lost'];
export type PlaceId = 'farmhouse' | 'farm' | 'school' | 'museum' | 'market' | 'library' | 'post' | 'station' | 'beacon' | 'cave';

export const CAVE = {
  /** World x of each monster on this floor, in art pixels. */
  monsterX: [130, 230, 330, 450],
  exitX: 540,
  worldWidth: 780,
  walkSpeed: 66, // art px per second
  stopGap: 30,
};

export interface CaveMonster {
  index: number;
  x: number;
  state: 'alive' | 'dead';
}

const lesson = (content.lessons as unknown as Lesson[])[0]!;

const freshPlayer = (): Player => ({
  hp: 20,
  maxHp: 20,
  sparks: 2,
  maxSparks: 3,
  hasCompanion: true, // Lesson 3: Огонёк was earned at the end of Lesson 1
  bag: { bandage: 1, tea: 1 },
});

interface CaveState {
  x: number;
  walking: boolean;
  encounter: number | null;
  monsters: CaveMonster[];
}

const freshCave = (): CaveState => ({
  x: 30,
  walking: false,
  encounter: null,
  monsters: lesson.battle.monsters.map((_, i): CaveMonster => ({ index: i, x: CAVE.monsterX[i] ?? 130 + i * 100, state: 'alive' })),
});

interface GameState {
  lesson: Lesson;
  screen: Screen;
  teachStep: number;
  /** Came to the Schoolhouse from the cave to review; offer "Back to the cave". */
  reviewing: boolean;
  player: Player;
  cave: CaveState;
  battleIndex: number | null;
  drops: DropId[];
  bonusCoins: number;
  lastReward: number;
  /** Where the travel card is heading. */
  destination: PlaceId | null;
  /** Screen to return to from the map's Back button. */
  mapFrom: Screen;
  wasReplay: boolean;
  wiping: boolean;
  toast: string | null;

  go(fn: () => void): void;
  say(text: string): void;
  nextTeachStep(): void;
  skipToReady(): void;
  restartLesson(): void;
  /** Open the world map (from the menu, or the farm gate). */
  openMap(): void;
  closeMap(): void;
  /** Tap a pin: show the travel card for it. */
  travelTo(place: PlaceId): void;
  /** "Set off" on the travel card. */
  arrive(): void;
  /** The Schoolhouse level board. */
  toLevels(): void;
  /** Start a level's lesson from the top, or (replays) go straight to its cave floor. */
  startLevel(skipTeaching?: boolean): void;
  /** Leave class or the cave: back to the level board. Floor progress resets; coins, items and words are kept. */
  leaveLesson(): void;
  /** Back home (My Room or the farm). */
  goHome(where?: 'room' | 'farm'): void;
  enterCave(): void;
  reviewInClass(): void;
  backToCave(): void;
  walk(): void;
  tick(dt: number): void;
  fight(): void;
  runAway(): void;
  finishBattle(result: BattleState): void;
}

export const useGame = create<GameState>((set, get) => ({
  lesson,
  screen: 'world',
  teachStep: 0,
  reviewing: false,
  player: freshPlayer(),
  cave: freshCave(),
  battleIndex: null,
  drops: [],
  bonusCoins: 0,
  lastReward: 0,
  destination: null,
  mapFrom: 'world',
  wasReplay: false,
  wiping: false,
  toast: null,

  /** Screen change behind a short pixel wipe. */
  go(fn) {
    if (get().wiping) return;
    const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return fn();
    set({ wiping: true });
    setTimeout(() => {
      fn();
      setTimeout(() => set({ wiping: false }), 30);
    }, 280);
  },

  say(text) {
    set({ toast: text });
    setTimeout(() => get().toast === text && set({ toast: null }), 2000);
  },

  nextTeachStep() {
    const { teachStep, lesson } = get();
    if (teachStep < lesson.teach.length - 1) set({ teachStep: teachStep + 1 });
    else set({ screen: 'ready' });
  },
  skipToReady: () => set({ screen: 'ready' }),

  restartLesson() {
    get().go(() => set({ screen: 'school', teachStep: 0, reviewing: false, player: freshPlayer(), cave: freshCave(), drops: [], bonusCoins: 0, battleIndex: null }));
  },

  openMap() {
    const from = get().screen;
    get().go(() => set({ screen: 'map', mapFrom: from === 'map' || from === 'travel' ? get().mapFrom : from }));
  },
  closeMap() {
    get().go(() => set({ screen: get().mapFrom === 'map' ? 'world' : get().mapFrom }));
  },
  travelTo(place) {
    set({ screen: 'travel', destination: place });
  },
  arrive() {
    const d = get().destination;
    get().go(() => {
      if (d === 'school') set({ screen: 'levels' });
      else if (d && ['museum', 'market', 'library', 'post', 'station', 'beacon'].includes(d)) set({ screen: 'place' });
      else if (d === 'farmhouse' || d === 'farm') {
        set({ screen: 'world' });
        useWorld.getState().goTo(d === 'farmhouse' ? 'room' : 'farm', d === 'farm' ? { x: 26, y: 7 } : undefined);
      }
    });
  },
  toLevels() {
    get().go(() => set({ screen: 'levels', reviewing: false, battleIndex: null }));
  },
  startLevel(skipTeaching = false) {
    get().go(() => set({ screen: skipTeaching ? 'ready' : 'school', teachStep: 0, reviewing: false, player: freshPlayer(), cave: freshCave(), drops: [], bonusCoins: 0, battleIndex: null }));
  },
  leaveLesson() {
    get().go(() => set({ screen: 'levels', reviewing: false, battleIndex: null, cave: freshCave(), player: freshPlayer(), drops: [], bonusCoins: 0 }));
  },
  goHome(where = 'room') {
    get().go(() => {
      set({ screen: 'world', battleIndex: null, reviewing: false });
      useWorld.getState().goTo(where, where === 'farm' ? { x: 4, y: 6 } : undefined);
    });
  },

  enterCave() {
    if (get().reviewing) return get().backToCave();
    get().go(() => set({ screen: 'cave', player: freshPlayer(), cave: freshCave(), drops: [], bonusCoins: 0 }));
  },
  reviewInClass() {
    const explain = get().lesson.teach.findIndex((s) => s.phase === 'explain');
    get().go(() => set({ screen: 'school', teachStep: Math.max(0, explain), reviewing: true }));
  },
  backToCave() {
    get().go(() => set({ screen: 'cave', reviewing: false }));
  },

  walk() {
    const { cave } = get();
    if (cave.encounter !== null || cave.walking) return;
    set({ cave: { ...cave, walking: true } });
  },

  tick(dt) {
    const { cave, screen } = get();
    if (screen !== 'cave' || !cave.walking) return;
    let x = cave.x + CAVE.walkSpeed * dt;
    const next = cave.monsters.find((m) => m.state === 'alive' && x >= m.x - CAVE.stopGap);
    if (next) {
      set({ cave: { ...cave, x: next.x - CAVE.stopGap, walking: false, encounter: next.index } });
      return;
    }
    if (x >= CAVE.exitX - 20) x = CAVE.exitX - 20;
    set({ cave: { ...cave, x, walking: x < CAVE.exitX - 20 } });
  },

  fight() {
    const i = get().cave.encounter;
    if (i === null) return;
    get().go(() => set({ screen: 'battle', battleIndex: i }));
  },

  runAway() {
    const { cave } = get();
    if (cave.encounter === null) return;
    const m = cave.monsters[cave.encounter]!;
    set({ cave: { ...cave, encounter: null, x: Math.max(20, m.x - 80) } });
    get().say(`You back away. It will wait for you.`);
  },

  finishBattle(result) {
    const { cave, battleIndex, drops, bonusCoins } = get();
    if (battleIndex === null) return;
    const player: Player = { ...result.player, bag: { ...result.player.bag } };
    if (result.outcome === 'fainted') {
      get().go(() => set({ screen: 'lost', battleIndex: null }));
      return;
    }
    if (result.outcome === 'fled') {
      const m = cave.monsters[battleIndex]!;
      get().go(() => set({ screen: 'cave', battleIndex: null, player, cave: { ...cave, encounter: null, x: Math.max(20, m.x - 80) } }));
      return;
    }
    // won
    const bandages = result.drops.filter((d) => d === 'bandage').length;
    player.bag.bandage += bandages;
    const loot = [...drops, ...result.drops.filter((d) => d !== 'bandage')];
    const monsters = cave.monsters.map((m) => (m.index === battleIndex ? { ...m, state: 'dead' as const } : m));
    const bonus = bonusCoins + result.bonusCoins;
    if (result.boss) {
      const ws = useWorld.getState();
      let reward = 0;
      let replay = false;
      if (ws.world) {
        // Coins (60 first clear / 15 replay), the drops into your bag, and every word of the lesson into your word book.
        const cleared = clearLesson(ws.world, get().lesson.id, bonus);
        reward = cleared.coins;
        replay = !cleared.firstClear;
        const items: Record<string, number> = {};
        for (const d of loot) items[`drop:${d}`] = (items[`drop:${d}`] ?? 0) + 1;
        const learned = learnWords(addItems(cleared.world, items), get().lesson.items.filter((i) => i.set !== 'trap').map((i) => i.id));
        ws.set(learned);
        void ws.saveNow();
      }
      get().go(() => set({ screen: 'won', battleIndex: null, player, drops: loot, bonusCoins: bonus, lastReward: reward, wasReplay: replay, cave: { ...cave, monsters, encounter: null } }));
    } else {
      get().go(() => set({ screen: 'cave', battleIndex: null, player, drops: loot, bonusCoins: bonus, cave: { ...cave, monsters, encounter: null } }));
    }
  },
}));

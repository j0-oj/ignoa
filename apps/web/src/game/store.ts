import { create } from 'zustand';
import { learnWords, lessonReward, type BattleState, type DropId, type Lesson, type Player } from '@ignoa/engine';
import content from '@ignoa/content/build/lessons.json';
import { useWorld } from '../world/store';

export type Screen = 'world' | 'school' | 'ready' | 'cave' | 'battle' | 'won' | 'lost';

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
  clears: number;
  lastReward: number;
  wasReplay: boolean;
  wiping: boolean;
  toast: string | null;

  go(fn: () => void): void;
  say(text: string): void;
  nextTeachStep(): void;
  skipToReady(): void;
  restartLesson(): void;
  /** Leave the farm through the gate: for now the village is the Schoolhouse. */
  fromFarm(): void;
  /** Back home through the farm gate. */
  backToFarm(): void;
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
  clears: 0,
  lastReward: 0,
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

  fromFarm() {
    get().go(() => set({ screen: 'school', teachStep: 0, reviewing: false, player: freshPlayer(), cave: freshCave(), drops: [], bonusCoins: 0, battleIndex: null }));
  },
  backToFarm() {
    get().go(() => {
      set({ screen: 'world' });
      useWorld.getState().goTo('farm', { x: 26, y: 7 });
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
    const { cave, battleIndex, drops, bonusCoins, clears } = get();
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
      const reward = lessonReward(clears, bonus);
      const ws = useWorld.getState();
      if (ws.world) {
        // Every word of a cleared lesson goes into the word book (watering reviews only these).
        const learned = learnWords(ws.world, get().lesson.items.filter((i) => i.set !== 'trap').map((i) => i.id));
        ws.set({ ...learned, lessonCleared: true, coins: learned.coins + reward });
      }
      get().go(() => set({ screen: 'won', battleIndex: null, player, drops: loot, bonusCoins: bonus, lastReward: reward, wasReplay: clears > 0, clears: clears + 1, cave: { ...cave, monsters, encounter: null } }));
    } else {
      get().go(() => set({ screen: 'cave', battleIndex: null, player, drops: loot, bonusCoins: bonus, cave: { ...cave, monsters, encounter: null } }));
    }
  },
}));

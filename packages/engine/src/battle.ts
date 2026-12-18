import type { Lesson, MonsterId, MonsterSpec, Question } from './types';
import { isCorrect, questionForTier, responseText } from './questions';
import { pick, type Rng } from './rng';

/* ------------------------------------------------------------------ catalogue */

export type DropId = 'slime-crystal' | 'wolf-pelt' | 'fang' | 'leather-pants' | 'honey-jar' | 'bear-claw' | 'bandage';

export interface Monster {
  id: MonsterId;
  ru: string;
  en: string;
  /** HP the player loses on a wrong answer. */
  attack: number;
  drops: Array<{ item: DropId; chance: number }>;
}

export const MONSTERS: Record<MonsterId, Monster> = {
  slime: { id: 'slime', ru: 'Слайм', en: 'Slime', attack: 3, drops: [{ item: 'slime-crystal', chance: 1 }] },
  wolf: { id: 'wolf', ru: 'Волк', en: 'Wolf', attack: 4, drops: [{ item: 'wolf-pelt', chance: 1 }, { item: 'fang', chance: 0.6 }] },
  goblin: { id: 'goblin', ru: 'Гобли́н', en: 'Goblin', attack: 5, drops: [{ item: 'leather-pants', chance: 1 }] },
  bear: { id: 'bear', ru: 'Медве́дь', en: 'Bear', attack: 6, drops: [{ item: 'honey-jar', chance: 1 }, { item: 'bear-claw', chance: 1 }] },
};

/** Chance any monster also drops a bandage. */
export const BANDAGE_DROP_CHANCE = 0.4;

export const ITEM_EFFECTS = {
  bandage: { heal: 8 },
  tea: { shield: true },
} as const;

export type BagItem = keyof typeof ITEM_EFFECTS;

/* ------------------------------------------------------------------ state */

export interface Player {
  hp: number;
  maxHp: number;
  sparks: number;
  maxSparks: number;
  /** Whether Огонёк has joined (earned at the end of Lesson 1). */
  hasCompanion: boolean;
  bag: Record<BagItem, number>;
}

export type Outcome = 'fighting' | 'won' | 'fainted' | 'fled';

export interface BattleState {
  monster: Monster;
  boss: boolean;
  queue: Question[];
  total: number;
  left: number;
  player: Player;
  combo: number;
  /** Next wrong answer costs no HP (chamomile tea). */
  shield: boolean;
  /** A hint was used on the current question. */
  hinted: boolean;
  /** Option indices Огонёк crossed out on the current question. */
  removed: number[];
  bonusCoins: number;
  outcome: Outcome;
  drops: DropId[];
}

export type Response = { choice: number } | { tiles: number[] };

export type BattleAction =
  | { type: 'answer'; response: Response }
  | { type: 'hint' }
  | { type: 'use'; item: BagItem }
  | { type: 'run' };

export type BattleEvent =
  /** Feed this to the learner model (spaced repetition). */
  | { type: 'attempt'; itemId: string; template: Question['template']; correct: boolean; hinted: boolean }
  | { type: 'cast'; text: string; left: number }
  | { type: 'combo'; count: number; reward: 'spark' | 'coins' }
  | { type: 'fizzle'; said: string; damage: number; shielded: boolean; explain: string }
  /** Mercy: monsters are calmed and set free, never killed. */
  | { type: 'calmed'; drops: DropId[] }
  | { type: 'fainted' }
  | { type: 'hint'; text: string; crossedOut: number | null }
  | { type: 'healed'; amount: number }
  | { type: 'calm' }
  | { type: 'fled' }
  | { type: 'rejected'; reason: 'no-companion' | 'no-sparks' | 'already-hinted' | 'empty-bag' | 'hp-full' | 'already-calm' | 'not-fighting' };

const COMBO_SIZE = 3;
const COMBO_COINS = 2;

/* ------------------------------------------------------------------ start */

export function startBattle(lesson: Lesson, spec: MonsterSpec, player: Player, rng: Rng): BattleState {
  const used = new Set<string>();
  const queue = spec.tiers.map((tier) => questionForTier(lesson, tier, rng, used));
  return {
    monster: MONSTERS[spec.id],
    boss: !!spec.boss,
    queue,
    total: queue.length,
    left: queue.length,
    player: { ...player, bag: { ...player.bag } },
    combo: 0,
    shield: false,
    hinted: false,
    removed: [],
    bonusCoins: 0,
    outcome: 'fighting',
    drops: [],
  };
}

export const currentQuestion = (s: BattleState): Question | undefined => s.queue[0];

/* ------------------------------------------------------------------ step */

export function step(state: BattleState, action: BattleAction, rng: Rng): { state: BattleState; events: BattleEvent[] } {
  if (state.outcome !== 'fighting') return { state, events: [{ type: 'rejected', reason: 'not-fighting' }] };
  const s: BattleState = { ...state, queue: state.queue.slice(), player: { ...state.player, bag: { ...state.player.bag } }, removed: state.removed.slice(), drops: state.drops.slice() };
  const events: BattleEvent[] = [];
  const q = s.queue[0];
  if (!q) return { state, events: [{ type: 'rejected', reason: 'not-fighting' }] };

  switch (action.type) {
    case 'answer': {
      const correct = isCorrect(q, action.response);
      events.push({ type: 'attempt', itemId: q.itemId, template: q.template, correct, hinted: s.hinted });
      if (correct) {
        s.queue.shift();
        s.left -= 1;
        s.combo = s.hinted ? 0 : s.combo + 1;
        events.push({ type: 'cast', text: q.cast, left: s.left });
        if (s.combo > 0 && s.combo % COMBO_SIZE === 0) {
          if (s.player.hasCompanion && s.player.sparks < s.player.maxSparks) {
            s.player.sparks += 1;
            events.push({ type: 'combo', count: s.combo, reward: 'spark' });
          } else {
            s.bonusCoins += COMBO_COINS;
            events.push({ type: 'combo', count: s.combo, reward: 'coins' });
          }
        }
        if (s.left === 0) {
          s.outcome = 'won';
          s.drops = rollDrops(s.monster, rng);
          events.push({ type: 'calmed', drops: s.drops });
        }
      } else {
        // The missed question goes to the back of the queue: it must be answered correctly to win.
        s.queue.push(s.queue.shift() as Question);
        s.combo = 0;
        const shielded = s.shield;
        s.shield = false;
        const damage = shielded ? 0 : s.monster.attack;
        s.player.hp = Math.max(0, s.player.hp - damage);
        events.push({ type: 'fizzle', said: responseText(q, action.response), damage, shielded, explain: q.explain });
        if (s.player.hp === 0) {
          s.outcome = 'fainted';
          events.push({ type: 'fainted' });
        }
      }
      s.hinted = false;
      s.removed = [];
      break;
    }
    case 'hint': {
      if (!s.player.hasCompanion) return reject(state, 'no-companion');
      if (s.hinted) return reject(state, 'already-hinted');
      if (s.player.sparks < 1) return reject(state, 'no-sparks');
      s.player.sparks -= 1;
      s.hinted = true;
      let crossedOut: number | null = null;
      if (q.kind === 'choice') {
        crossedOut = pick(rng, q.options.map((_, i) => i).filter((i) => i !== q.answer));
        s.removed = [crossedOut];
      }
      events.push({ type: 'hint', text: q.hint, crossedOut });
      break;
    }
    case 'use': {
      if (s.player.bag[action.item] < 1) return reject(state, 'empty-bag');
      if (action.item === 'bandage') {
        if (s.player.hp >= s.player.maxHp) return reject(state, 'hp-full');
        const before = s.player.hp;
        s.player.hp = Math.min(s.player.maxHp, s.player.hp + ITEM_EFFECTS.bandage.heal);
        events.push({ type: 'healed', amount: s.player.hp - before });
      } else {
        if (s.shield) return reject(state, 'already-calm');
        s.shield = true;
        events.push({ type: 'calm' });
      }
      s.player.bag[action.item] -= 1;
      break;
    }
    case 'run': {
      // "Not ready yet": the monster waits and resets; HP and earlier wins are kept by the caller.
      s.outcome = 'fled';
      events.push({ type: 'fled' });
      break;
    }
  }
  return { state: s, events };
}

function reject(state: BattleState, reason: Extract<BattleEvent, { type: 'rejected' }>['reason']) {
  return { state, events: [{ type: 'rejected', reason } as BattleEvent] };
}

function rollDrops(monster: Monster, rng: Rng): DropId[] {
  const out: DropId[] = [];
  for (const d of monster.drops) if (rng.next() < d.chance) out.push(d.item);
  if (rng.next() < BANDAGE_DROP_CHANCE) out.push('bandage');
  return out;
}

/* ------------------------------------------------------------------ rewards */

export const FIRST_CLEAR_COINS = 60;
export const REPLAY_COINS = 15;

/** Coins for clearing a lesson's final boss. `previousClears` = times cleared before this run. */
export function lessonReward(previousClears: number, bonusCoins = 0): number {
  return (previousClears === 0 ? FIRST_CLEAR_COINS : REPLAY_COINS) + bonusCoins;
}

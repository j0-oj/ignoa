import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs';

/**
 * The "report card": one memory record per item × skill, scheduled with FSRS.
 * Real-time based — sleeping in-game never makes reviews due sooner.
 */
export type Skill = 'read' | 'listen' | 'write' | 'speak';

export interface Memory {
  itemId: string;
  skill: Skill;
  card: Card;
}

const scheduler = fsrs(generatorParameters({ enable_fuzz: false }));

/** Wrong → Again. Right with a hint → Hard. Right on your own → Good. */
export function gradeFor(correct: boolean, hinted: boolean): Grade {
  if (!correct) return Rating.Again;
  return hinted ? Rating.Hard : Rating.Good;
}

export function newMemory(itemId: string, skill: Skill, now: Date): Memory {
  return { itemId, skill, card: createEmptyCard(now) };
}

export function review(memory: Memory, correct: boolean, hinted: boolean, now: Date): Memory {
  const { card } = scheduler.next(memory.card, now, gradeFor(correct, hinted));
  return { ...memory, card };
}

export function isDue(memory: Memory, now: Date): boolean {
  return memory.card.due.getTime() <= now.getTime();
}

/** Items to ask about first: overdue ones, most overdue first. */
export function dueQueue(memories: Memory[], now: Date): Memory[] {
  return memories.filter((m) => isDue(m, now)).sort((a, b) => a.card.due.getTime() - b.card.due.getTime());
}

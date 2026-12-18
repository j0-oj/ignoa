import Dexie, { type Table } from 'dexie';
import { newMemory, type Memory, type World } from '@ignoa/engine';

/**
 * On-device save (IndexedDB). Local-first: the game never waits for a network.
 * Later, a sync step sends `answers` and the world snapshot to Supabase.
 */
interface SaveRow {
  key: 'world';
  world: World;
  savedAt: number;
}
interface MemoryRow extends Memory {
  id: string; // `${itemId}:${skill}`
}
export interface AnswerRow {
  id?: number;
  itemId: string;
  skill: Memory['skill'];
  correct: boolean;
  hinted: boolean;
  surface: 'battle' | 'water' | 'shop' | 'museum';
  at: number;
}

class IgnoaDB extends Dexie {
  saves!: Table<SaveRow, string>;
  memories!: Table<MemoryRow, string>;
  answers!: Table<AnswerRow, number>;
  constructor() {
    super('ignoa');
    this.version(1).stores({
      saves: 'key',
      memories: 'id, itemId, skill',
      answers: '++id, itemId, at',
    });
  }
}

export const db = new IgnoaDB();

export async function loadWorld(): Promise<World | null> {
  const row = await db.saves.get('world');
  return row?.world ?? null;
}

export async function saveWorld(world: World): Promise<void> {
  await db.saves.put({ key: 'world', world, savedAt: Date.now() });
}

export async function getMemory(itemId: string, skill: Memory['skill'], now: Date): Promise<Memory> {
  const row = await db.memories.get(`${itemId}:${skill}`);
  return row ?? newMemory(itemId, skill, now);
}

export async function putMemory(m: Memory): Promise<void> {
  await db.memories.put({ ...m, id: `${m.itemId}:${m.skill}` });
}

export async function allMemories(): Promise<Memory[]> {
  return db.memories.toArray();
}

export async function logAnswer(a: Omit<AnswerRow, 'id'>): Promise<void> {
  await db.answers.add(a);
}

/** Wipe the save (used by "New game" in settings / tests). */
export async function resetSave(): Promise<void> {
  await Promise.all([db.saves.clear(), db.memories.clear(), db.answers.clear()]);
}

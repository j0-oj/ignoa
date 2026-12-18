import { describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import { dueQueue, gradeFor, isDue, newMemory, review } from '../src/srs';

const day = 24 * 60 * 60 * 1000;

describe('report card (FSRS)', () => {
  it('maps answers to grades', () => {
    expect(gradeFor(false, false)).toBe(Rating.Again);
    expect(gradeFor(true, true)).toBe(Rating.Hard);
    expect(gradeFor(true, false)).toBe(Rating.Good);
  });

  it('a new word is due immediately; a right answer pushes it into the future', () => {
    const now = new Date('2026-12-19T09:00:00Z');
    const m = newMemory('kniga', 'read', now);
    expect(isDue(m, now)).toBe(true);
    const after = review(m, true, false, now);
    expect(after.card.due.getTime()).toBeGreaterThan(now.getTime());
  });

  it('a wrong answer brings it back sooner than a right one', () => {
    const now = new Date('2026-12-19T09:00:00Z');
    let m = newMemory('kniga', 'read', now);
    for (let d = 0; d < 3; d++) m = review(m, true, false, new Date(now.getTime() + d * 3 * day));
    const later = new Date(now.getTime() + 20 * day);
    const good = review(m, true, false, later);
    const again = review(m, false, false, later);
    expect(again.card.due.getTime()).toBeLessThan(good.card.due.getTime());
  });

  it('orders the due queue most-overdue first', () => {
    const now = new Date('2026-12-19T09:00:00Z');
    const a = newMemory('a', 'read', new Date(now.getTime() - 2 * day));
    const b = newMemory('b', 'read', new Date(now.getTime() - 5 * day));
    const c = review(newMemory('c', 'read', now), true, false, now);
    expect(dueQueue([a, b, c], now).map((m) => m.itemId)).toEqual(['b', 'a']);
  });
});

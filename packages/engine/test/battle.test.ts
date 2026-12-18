import { describe, expect, it } from 'vitest';
import { lesson } from './fixture';
import { currentQuestion, lessonReward, startBattle, step, type BattleState, type Player, type Response } from '../src/battle';
import { seeded } from '../src/rng';
import type { MonsterSpec, Question } from '../src/types';

const player = (over: Partial<Player> = {}): Player => ({
  hp: 20, maxHp: 20, sparks: 2, maxSparks: 3, hasCompanion: true, bag: { bandage: 1, tea: 1 }, ...over,
});
const spec = (id: MonsterSpec['id']) => lesson.battle.monsters.find((m) => m.id === id) as MonsterSpec;
const right = (q: Question): Response => (q.kind === 'choice' ? { choice: q.answer } : { tiles: q.answer });
const wrong = (q: Question): Response => (q.kind === 'choice' ? { choice: (q.answer + 1) % q.options.length } : { tiles: [...q.answer].reverse() });

function answer(s: BattleState, ok: boolean, seed = 1) {
  const q = currentQuestion(s)!;
  return step(s, { type: 'answer', response: ok ? right(q) : wrong(q) }, seeded(seed));
}

describe('battle', () => {
  it('lineup sizes match the design: slime 1, wolf 3, goblin 3, bear 5', () => {
    const sizes = lesson.battle.monsters.map((m) => startBattle(lesson, m, player(), seeded(1)).total);
    expect(sizes).toEqual([1, 3, 3, 5]);
    expect(startBattle(lesson, spec('bear'), player(), seeded(1)).boss).toBe(true);
  });

  it('a right answer removes one pip; clearing all wins and drops loot', () => {
    let s = startBattle(lesson, spec('wolf'), player(), seeded(2));
    for (let i = 0; i < 3; i++) s = answer(s, true).state;
    expect(s.outcome).toBe('won');
    expect(s.drops).toContain('wolf-pelt');
  });

  it('a wrong answer costs HP, explains for free, and requeues the question', () => {
    const s0 = startBattle(lesson, spec('wolf'), player(), seeded(3));
    const missed = currentQuestion(s0)!;
    const { state, events } = answer(s0, false);
    expect(state.player.hp).toBe(20 - 4);
    expect(state.left).toBe(3);
    expect(state.queue.at(-1)).toBe(missed);
    expect(events.find((e) => e.type === 'fizzle')).toMatchObject({ damage: 4, explain: missed.explain });
    expect(events[0]).toMatchObject({ type: 'attempt', correct: false, itemId: missed.itemId });
  });

  it('fainting at 0 HP ends the fight', () => {
    let s = startBattle(lesson, spec('bear'), player({ hp: 6 }), seeded(4));
    const r = answer(s, false);
    s = r.state;
    expect(s.outcome).toBe('fainted');
    expect(r.events.some((e) => e.type === 'fainted')).toBe(true);
  });

  it('chamomile tea absorbs exactly one wrong answer', () => {
    let s = startBattle(lesson, spec('goblin'), player(), seeded(5));
    s = step(s, { type: 'use', item: 'tea' }, seeded(5)).state;
    expect(s.player.bag.tea).toBe(0);
    s = answer(s, false).state;
    expect(s.player.hp).toBe(20);
    s = answer(s, false).state;
    expect(s.player.hp).toBe(15);
  });

  it('bandage heals 8 but not past max, and is refused at full HP', () => {
    let s = startBattle(lesson, spec('goblin'), player({ hp: 15 }), seeded(6));
    const full = step(startBattle(lesson, spec('goblin'), player(), seeded(6)), { type: 'use', item: 'bandage' }, seeded(6));
    expect(full.events[0]).toMatchObject({ type: 'rejected', reason: 'hp-full' });
    s = step(s, { type: 'use', item: 'bandage' }, seeded(6)).state;
    expect(s.player.hp).toBe(20);
  });

  it('hints cost a spark, cross out a wrong option, and need Огонёк', () => {
    const noFriend = step(startBattle(lesson, spec('slime'), player({ hasCompanion: false }), seeded(7)), { type: 'hint' }, seeded(7));
    expect(noFriend.events[0]).toMatchObject({ type: 'rejected', reason: 'no-companion' });

    const s0 = startBattle(lesson, spec('slime'), player({ sparks: 1 }), seeded(7));
    const { state, events } = step(s0, { type: 'hint' }, seeded(7));
    expect(state.player.sparks).toBe(0);
    const q = currentQuestion(state)!;
    if (q.kind === 'choice') expect(state.removed[0]).not.toBe(q.answer);
    expect(events[0]).toMatchObject({ type: 'hint', text: q.hint });

    const again = step(state, { type: 'hint' }, seeded(7));
    expect(again.events[0]).toMatchObject({ type: 'rejected', reason: 'already-hinted' });
  });

  it('three clean answers in a row refill a spark; when full, give coins instead', () => {
    let s = startBattle(lesson, spec('bear'), player({ sparks: 2 }), seeded(8));
    for (let i = 0; i < 3; i++) s = answer(s, true).state;
    expect(s.player.sparks).toBe(3);
    s = { ...s, combo: 2 };
    const r = answer(s, true);
    expect(r.state.bonusCoins).toBe(2);
    expect(r.events.some((e) => e.type === 'combo' && e.reward === 'coins')).toBe(true);
  });

  it('a hinted answer does not count toward the combo', () => {
    let s = startBattle(lesson, spec('bear'), player(), seeded(9));
    s = answer(s, true).state;
    s = step(s, { type: 'hint' }, seeded(9)).state;
    s = answer(s, true).state;
    expect(s.combo).toBe(0);
  });

  it('running away ends the fight as "fled" without damage', () => {
    const { state } = step(startBattle(lesson, spec('bear'), player(), seeded(10)), { type: 'run' }, seeded(10));
    expect(state.outcome).toBe('fled');
    expect(state.player.hp).toBe(20);
  });

  it('first clear pays 60, replays pay 15 (+ combo coins)', () => {
    expect(lessonReward(0)).toBe(60);
    expect(lessonReward(3, 4)).toBe(19);
  });
});

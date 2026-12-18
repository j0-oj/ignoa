import { describe, expect, it } from 'vitest';
import { lesson } from './fixture';
import { buildPhrase, isCorrect, pickForm, pickSentence, questionForTier, reverseNoun } from '../src/questions';
import { seeded } from '../src/rng';
import { genderFromEnding, missingStress, sameAnswer, splitEnding } from '../src/russian';
import type { NounItem } from '../src/types';

const item = (id: string) => lesson.items.find((i) => i.id === id) as NounItem;

describe('russian helpers', () => {
  it('predicts gender from the ending', () => {
    expect(genderFromEnding('кни́га')).toBe('f');
    expect(genderFromEnding('окно́')).toBe('n');
    expect(genderFromEnding('чай')).toBe('m');
    expect(genderFromEnding('дверь')).toBeNull();
  });
  it('keeps the stress mark with the ending', () => {
    expect(splitEnding('сестра́')).toEqual(['сестр', 'а́']);
  });
  it('flags multi-syllable words without stress', () => {
    expect(missingStress('Это моя книга')).toEqual(['Это', 'моя', 'книга']);
    expect(missingStress('Э́то моя́ кни́га, моё окно́, дом')).toEqual([]);
  });
  it('compares typed answers loosely', () => {
    expect(sameAnswer('Э́то моё окно́.', 'это мое окно')).toBe(true);
    expect(sameAnswer('мой', 'моя')).toBe(false);
  });
});

describe('question templates', () => {
  it('pick-form: answer is the matching form', () => {
    const q = pickForm(lesson, item('kniga'), 'easy');
    expect(q.options[q.answer]).toBe('моя́');
    expect(q.cast).toBe('моя́ кни́га');
    expect(q.explain).toContain('она́');
  });

  it('pick-form on a trap uses the hand-written note', () => {
    const q = pickForm(lesson, item('papa'), 'hard');
    expect(q.options[q.answer]).toBe('мой');
    expect(q.explain).toBe('Trap! мой па́па.');
  });

  it('reverse-noun offers one noun per gender and the right one is correct', () => {
    for (let s = 1; s < 30; s++) {
      const q = reverseNoun(lesson, 'n', seeded(s));
      expect(q.options).toHaveLength(3);
      const chosen = lesson.items.find((i) => i.ru === q.options[q.answer]);
      expect(chosen?.gender).toBe('n');
    }
  });

  it('build-phrase: correct tiles spell the cast', () => {
    for (let s = 1; s < 30; s++) {
      const q = buildPhrase(lesson, item('sestra'), seeded(s));
      expect(q.tiles).toHaveLength(4);
      expect(q.answer.map((i) => q.tiles[i]).join(' ')).toBe('моя́ сестра́');
      expect(isCorrect(q, { tiles: q.answer })).toBe(true);
      expect(isCorrect(q, { tiles: [...q.answer].reverse() })).toBe(false);
    }
  });

  it('pick-sentence: exactly one sentence is right', () => {
    const q = pickSentence(lesson, item('more'), lesson.sentences[0]!, seeded(3));
    expect(q.options[q.answer]).toBe('Э́то моё мо́ре.');
    expect(new Set(q.options).size).toBe(3);
  });

  it('every tier always produces a valid question', () => {
    for (let s = 1; s < 200; s++) {
      const rng = seeded(s);
      for (const tier of ['easy', 'medium', 'hard'] as const) {
        const q = questionForTier(lesson, tier, rng);
        expect(q.tier).toBe(tier);
        if (q.kind === 'choice') expect(q.options[q.answer]).toBeDefined();
        else expect(q.answer.every((i) => q.tiles[i] !== undefined)).toBe(true);
        expect(q.explain.length).toBeGreaterThan(5);
        expect(missingStress(q.cast)).toEqual([]);
      }
    }
  });

  it('easy questions only use words taught in the lesson', () => {
    const taught = new Set(lesson.items.filter((i) => i.set === 'taught').map((i) => i.id));
    for (let s = 1; s < 50; s++) expect(taught.has(questionForTier(lesson, 'easy', seeded(s)).itemId)).toBe(true);
  });

  it('avoids repeating a question inside one fight', () => {
    const used = new Set<string>();
    const rng = seeded(9);
    const casts = Array.from({ length: 3 }, () => questionForTier(lesson, 'easy', rng, used).cast);
    expect(new Set(casts).size).toBe(3);
  });
});

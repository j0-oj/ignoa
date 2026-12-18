import type { Gender } from './types';

const STRESS = '́';
const VOWELS = 'аеёиоуыэюяАЕЁИОУЫЭЮЯ';

/** Remove stress marks: "кни́га" → "книга". */
export function stripStress(s: string): string {
  return s.replaceAll(STRESS, '');
}

/** Last letter without the stress mark: "сестра́" → "а". */
export function lastLetter(word: string): string {
  return stripStress(word).slice(-1).toLowerCase();
}

/** Split a word into [stem, ending] keeping the stress mark with the ending. */
export function splitEnding(word: string): [string, string] {
  const m = word.match(/^(.*?)(.́?)$/u);
  return m ? [m[1] ?? '', m[2] ?? ''] : [word, ''];
}

/**
 * Gender predicted by the spelling shortcut taught in Lesson 3.
 * Returns null when the ending is ambiguous (-ь).
 */
export function genderFromEnding(word: string): Gender | null {
  const last = lastLetter(word);
  if (last === 'ь') return null;
  if ('ая'.includes(last)) return 'f';
  if ('оеё'.includes(last)) return 'n';
  return 'm';
}

/**
 * Words of 2+ syllables must show where the stress falls (´ or ё).
 * Returns the offending words in a piece of text.
 */
export function missingStress(text: string): string[] {
  const words = text.match(/[\p{Script=Cyrillic}́]+/gu) ?? [];
  return words.filter((w) => {
    const vowels = [...w].filter((ch) => VOWELS.includes(ch)).length;
    return vowels >= 2 && !w.includes(STRESS) && !/[ёЁ]/.test(w);
  });
}

/** Loose comparison for typed answers: ignores stress marks, case, ё/е and extra spaces. */
export function sameAnswer(a: string, b: string): boolean {
  const norm = (s: string) =>
    stripStress(s).toLowerCase().replaceAll('ё', 'е').replace(/[.!?,]/g, '').replace(/\s+/g, ' ').trim();
  return norm(a) === norm(b);
}

import type { Lesson } from '../src/types';

/** A trimmed copy of Lesson 3, so engine tests don't depend on the content package. */
export const lesson: Lesson = {
  id: 'L03',
  unit: 'U01',
  floor: 3,
  title: 'Мой · моя́ · моё',
  titleEn: 'Saying “my”',
  rule: {
    id: 'poss-my',
    en: 'my',
    forms: { m: 'мой', f: 'моя́', n: 'моё' },
    pronouns: { m: 'он', f: 'она́', n: 'оно́' },
    endings: { m: 'a consonant', f: '-а / -я', n: '-о / -е' },
  },
  items: [
    { id: 'dom', ru: 'дом', en: 'house', gender: 'm', set: 'taught' },
    { id: 'kniga', ru: 'кни́га', en: 'book', gender: 'f', set: 'taught' },
    { id: 'okno', ru: 'окно́', en: 'window', gender: 'n', set: 'taught' },
    { id: 'stol', ru: 'стол', en: 'table', gender: 'm', set: 'new' },
    { id: 'sestra', ru: 'сестра́', en: 'sister', gender: 'f', set: 'new' },
    { id: 'more', ru: 'мо́ре', en: 'sea', gender: 'n', set: 'new' },
    { id: 'papa', ru: 'па́па', en: 'dad', gender: 'm', set: 'trap', note: 'Trap! мой па́па.' },
  ],
  sentences: [{ id: 'eto', ru: 'Э́то {form} {noun}.', en: 'This is my {noun}.' }],
  teach: [{ phase: 'solo', item: 'dom' }],
  battle: {
    monsters: [
      { id: 'slime', tiers: ['easy'] },
      { id: 'wolf', tiers: ['medium', 'medium', 'medium'] },
      { id: 'goblin', tiers: ['hard', 'hard', 'hard'] },
      { id: 'bear', boss: true, tiers: ['easy', 'medium', 'medium', 'hard', 'hard'] },
    ],
  },
};

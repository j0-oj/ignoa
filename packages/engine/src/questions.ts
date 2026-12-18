import type { BuildQuestion, ChoiceQuestion, Gender, Lesson, NounItem, Question, SentenceFrame, Tier } from './types';
import { lastLetter } from './russian';
import { pick, shuffle, type Rng } from './rng';

const GENDERS: Gender[] = ['m', 'f', 'n'];
let counter = 0;
const qid = (prefix: string) => `${prefix}-${(++counter).toString(36)}`;

/** "кни́га ends in -а → она́ → моя́ кни́га." (or the item's own note for traps) */
export function explainItem(lesson: Lesson, item: NounItem): string {
  if (item.note) return item.note;
  const { forms, pronouns } = lesson.rule;
  return `${item.ru} ends in -${lastLetter(item.ru)} → ${pronouns[item.gender]} → ${forms[item.gender]} ${item.ru}.`;
}

const fill = (frame: string, form: string, noun: string) => frame.replace('{form}', form).replace('{noun}', noun);

/** ___ кни́га → pick мой / моя́ / моё */
export function pickForm(lesson: Lesson, item: NounItem, tier: Tier): ChoiceQuestion {
  const { forms } = lesson.rule;
  return {
    kind: 'choice',
    id: qid('pf'),
    template: 'pick-form',
    tier,
    itemId: item.id,
    prompt: `___ ${item.ru}`,
    gloss: `${lesson.rule.en} ${item.en}`,
    options: GENDERS.map((g) => forms[g]),
    answer: GENDERS.indexOf(item.gender),
    cast: `${forms[item.gender]} ${item.ru}`,
    explain: explainItem(lesson, item),
    hint: item.set === 'trap' ? `Think about what ${item.ru} means, not only how it’s spelled.` : `Look at the last letter of ${item.ru}.`,
  };
}

/** моё ___ → pick the noun that fits (one noun of each gender offered) */
export function reverseNoun(lesson: Lesson, gender: Gender, rng: Rng): ChoiceQuestion {
  const pool = lesson.items.filter((i) => i.set !== 'trap');
  const nouns = GENDERS.map((g) => pick(rng, pool.filter((i) => i.gender === g)));
  const order = shuffle(rng, [0, 1, 2]);
  const target = nouns[GENDERS.indexOf(gender)] as NounItem;
  const form = lesson.rule.forms[gender];
  return {
    kind: 'choice',
    id: qid('rn'),
    template: 'reverse-noun',
    tier: 'medium',
    itemId: target.id,
    prompt: `${form} ___`,
    gloss: `${lesson.rule.en} ${target.en}`,
    options: order.map((k) => (nouns[k] as NounItem).ru),
    answer: order.indexOf(GENDERS.indexOf(gender)),
    cast: `${form} ${target.ru}`,
    explain: `${form} goes with nouns ending in ${lesson.rule.endings[gender]} → ${form} ${target.ru}.`,
    hint: `${form} needs a noun ending in ${lesson.rule.endings[gender]}.`,
  };
}

/** Build "my sister" from four tiles: the right form + noun, a wrong form, a distractor noun. */
export function buildPhrase(lesson: Lesson, item: NounItem, rng: Rng): BuildQuestion {
  const { forms } = lesson.rule;
  const wrongGender = pick(rng, GENDERS.filter((g) => g !== item.gender));
  const distractor = pick(rng, lesson.items.filter((i) => i.gender !== item.gender && i.set !== 'trap'));
  const raw = [forms[item.gender], item.ru, forms[wrongGender], distractor.ru];
  const order = shuffle(rng, [0, 1, 2, 3]);
  return {
    kind: 'build',
    id: qid('bp'),
    template: 'build-phrase',
    tier: 'hard',
    itemId: item.id,
    gloss: `${lesson.rule.en} ${item.en}`,
    tiles: order.map((k) => raw[k] as string),
    answer: [order.indexOf(0), order.indexOf(1)],
    cast: `${forms[item.gender]} ${item.ru}`,
    explain: `${explainItem(lesson, item)} The word for “${lesson.rule.en}” comes first.`,
    hint: `“${lesson.rule.en}” goes first, then the noun. Which form matches ${item.ru}?`,
  };
}

/** Which sentence is right? Э́то моя́ ко́мната. / Э́то мой ко́мната. / Э́то моё ко́мната. */
export function pickSentence(lesson: Lesson, item: NounItem, frame: SentenceFrame, rng: Rng): ChoiceQuestion {
  const { forms } = lesson.rule;
  const order = shuffle(rng, [0, 1, 2]);
  const sentences = GENDERS.map((g) => fill(frame.ru, forms[g], item.ru));
  return {
    kind: 'choice',
    id: qid('ps'),
    template: 'pick-sentence',
    tier: 'hard',
    itemId: item.id,
    prompt: 'Which sentence is right?',
    gloss: frame.en.replace('{noun}', item.en),
    options: order.map((k) => sentences[k] as string),
    answer: order.indexOf(GENDERS.indexOf(item.gender)),
    cast: fill(frame.ru, forms[item.gender], item.ru),
    explain: explainItem(lesson, item),
    hint: `Find the noun at the end. What letter does ${item.ru} end with?`,
  };
}

const bySet = (lesson: Lesson, set: NounItem['set']) => lesson.items.filter((i) => i.set === set);

/** One question at a tier. `used` holds cast strings already asked in this fight, to avoid repeats. */
export function questionForTier(lesson: Lesson, tier: Tier, rng: Rng, used: Set<string> = new Set()): Question {
  for (let attempt = 0; attempt < 40; attempt++) {
    const q = draft(lesson, tier, rng);
    if (!used.has(q.cast)) {
      used.add(q.cast);
      return q;
    }
  }
  return draft(lesson, tier, rng);
}

function draft(lesson: Lesson, tier: Tier, rng: Rng): Question {
  if (tier === 'easy') return pickForm(lesson, pick(rng, bySet(lesson, 'taught')), 'easy');
  if (tier === 'medium') {
    const fresh = bySet(lesson, 'new');
    if (fresh.length && rng.next() < 0.6) return pickForm(lesson, pick(rng, fresh), 'medium');
    return reverseNoun(lesson, pick(rng, GENDERS), rng);
  }
  const traps = bySet(lesson, 'trap');
  const plain = lesson.items.filter((i) => i.set !== 'trap');
  const options: Array<() => Question> = [() => buildPhrase(lesson, pick(rng, plain), rng)];
  if (traps.length) options.push(() => pickForm(lesson, pick(rng, traps), 'hard'));
  if (lesson.sentences.length) options.push(() => pickSentence(lesson, pick(rng, plain), pick(rng, lesson.sentences), rng));
  return pick(rng, options)();
}

/** Is this response correct? `choice` for choice questions, `tiles` for build questions. */
export function isCorrect(q: Question, response: { choice?: number; tiles?: number[] }): boolean {
  if (q.kind === 'choice') return response.choice === q.answer;
  const t = response.tiles ?? [];
  return t.length === q.answer.length && t.every((v, i) => v === q.answer[i]);
}

/** Text of what the player said, for "You cast … it fizzles." */
export function responseText(q: Question, response: { choice?: number; tiles?: number[] }): string {
  if (q.kind === 'choice') return q.options[response.choice ?? -1] ?? '';
  return (response.tiles ?? []).map((i) => q.tiles[i]).join(' ');
}

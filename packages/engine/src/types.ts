/** Grammatical gender of a Russian noun. */
export type Gender = 'm' | 'f' | 'n';

/**
 * Which pool a noun belongs to inside a lesson.
 * - taught: shown during the Schoolhouse lesson
 * - new: not shown, but follows the rule (tests transfer)
 * - trap: breaks the spelling shortcut (e.g. па́па ends in -а but is masculine)
 */
export type ItemSet = 'taught' | 'new' | 'trap';

export interface NounItem {
  id: string;
  ru: string;
  en: string;
  gender: Gender;
  set: ItemSet;
  /** Hand-written explanation, required for traps. */
  note?: string;
}

/** A rule where one word changes shape to agree with the noun's gender (мой / моя́ / моё). */
export interface AgreementRule {
  id: string;
  /** English meaning of the agreeing word, e.g. "my". */
  en: string;
  forms: Record<Gender, string>;
  pronouns: Record<Gender, string>;
  /** Human description of the endings, e.g. "-а / -я". */
  endings: Record<Gender, string>;
}

/** Sentence frame such as "Э́то {form} {noun}." / "This is my {noun}." */
export interface SentenceFrame {
  id: string;
  ru: string;
  en: string;
}

export type Tier = 'easy' | 'medium' | 'hard';

export interface MonsterSpec {
  id: MonsterId;
  tiers: Tier[];
  boss?: boolean;
}

export type MonsterId = 'slime' | 'wolf' | 'goblin' | 'bear';

/** Teaching script for the Schoolhouse (six phases). Screens render it; the engine only validates shape. */
export interface TeachStep {
  phase: 'warmup' | 'notice' | 'explain' | 'guided' | 'solo' | 'check';
  [key: string]: unknown;
}

export interface Lesson {
  id: string;
  unit: string;
  floor: number;
  title: string;
  titleEn: string;
  rule: AgreementRule;
  items: NounItem[];
  sentences: SentenceFrame[];
  teach: TeachStep[];
  battle: { monsters: MonsterSpec[]; spiralFrom?: string[] };
}

export type TemplateId = 'pick-form' | 'reverse-noun' | 'build-phrase' | 'pick-sentence';

interface QuestionBase {
  id: string;
  template: TemplateId;
  tier: Tier;
  /** The item this question practises; answers are recorded against it. */
  itemId: string;
  /** English meaning shown to the player, e.g. "my book". */
  gloss: string;
  /** What the farmer "casts" when correct, e.g. "моя́ кни́га". */
  cast: string;
  /** Why the right answer is right. Shown free after a mistake. */
  explain: string;
  /** A clue Огонёк can give for one spark. */
  hint: string;
}

export interface ChoiceQuestion extends QuestionBase {
  kind: 'choice';
  prompt: string;
  options: string[];
  answer: number;
}

export interface BuildQuestion extends QuestionBase {
  kind: 'build';
  tiles: string[];
  /** Indices into tiles, in order. */
  answer: number[];
}

export type Question = ChoiceQuestion | BuildQuestion;

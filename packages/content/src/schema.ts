import { z } from 'zod';
import { genderFromEnding, missingStress, type Lesson } from '@ignoa/engine';

const gender = z.enum(['m', 'f', 'n']);
const perGender = <T extends z.ZodTypeAny>(t: T) => z.object({ m: t, f: t, n: t });

const item = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, 'ids are lowercase latin, e.g. "kniga"'),
  ru: z.string().min(1),
  en: z.string().min(1),
  gender,
  set: z.enum(['taught', 'new', 'trap']),
  note: z.string().optional(),
});

const teachStep = z
  .object({ phase: z.enum(['warmup', 'notice', 'explain', 'guided', 'solo', 'check']) })
  .passthrough();

const monster = z.object({
  id: z.enum(['slime', 'wolf', 'goblin', 'bear']),
  tiers: z.array(z.enum(['easy', 'medium', 'hard'])).min(1),
  boss: z.boolean().optional(),
});

export const lessonSchema = z
  .object({
    id: z.string().regex(/^L\d{2,}$/),
    unit: z.string().regex(/^U\d{2,}$/),
    floor: z.number().int().positive(),
    title: z.string(),
    titleEn: z.string(),
    rule: z.object({ id: z.string(), en: z.string(), forms: perGender(z.string()), pronouns: perGender(z.string()), endings: perGender(z.string()) }),
    items: z.array(item).min(3),
    sentences: z.array(z.object({ id: z.string(), ru: z.string().includes('{form}').includes('{noun}'), en: z.string().includes('{noun}') })),
    teach: z.array(teachStep).min(1),
    battle: z.object({ monsters: z.array(monster).min(1), spiralFrom: z.array(z.string()).optional() }),
  })
  .superRefine((lesson, ctx) => {
    // 1. Every Russian word of 2+ syllables shows its stress.
    walkStrings(lesson, (text, path) => {
      for (const word of missingStress(text)) {
        ctx.addIssue({ code: 'custom', path, message: `“${word}” needs a stress mark (´) or ё` });
      }
    });

    // 2. Unique item ids.
    const seen = new Set<string>();
    lesson.items.forEach((it, i) => {
      if (seen.has(it.id)) ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: `duplicate id “${it.id}”` });
      seen.add(it.id);
    });

    // 3. Non-trap words must follow the spelling shortcut; traps must break it and explain why.
    lesson.items.forEach((it, i) => {
      const predicted = genderFromEnding(it.ru);
      if (it.set === 'trap') {
        if (predicted === it.gender) ctx.addIssue({ code: 'custom', path: ['items', i], message: `“${it.ru}” is marked as a trap but follows the rule` });
        if (!it.note) ctx.addIssue({ code: 'custom', path: ['items', i, 'note'], message: `trap “${it.ru}” needs a note explaining it` });
      } else if (predicted !== null && predicted !== it.gender) {
        ctx.addIssue({ code: 'custom', path: ['items', i, 'gender'], message: `“${it.ru}” ends like a ${predicted} noun but is marked ${it.gender}. Mark it as a trap with a note, or fix the gender.` });
      }
    });

    // 4. Enough words to build questions: every tier needs taught words; reverse questions need every gender.
    for (const g of ['m', 'f', 'n'] as const) {
      if (!lesson.items.some((it) => it.gender === g && it.set !== 'trap')) {
        ctx.addIssue({ code: 'custom', path: ['items'], message: `needs at least one non-trap ${g} noun` });
      }
    }
    if (!lesson.items.some((it) => it.set === 'taught')) ctx.addIssue({ code: 'custom', path: ['items'], message: 'needs taught words for easy questions' });

    // 5. Teach steps that point at an item must point at a real one.
    lesson.teach.forEach((step, i) => {
      const ref = (step as Record<string, unknown>).item;
      if (typeof ref === 'string' && !seen.has(ref)) ctx.addIssue({ code: 'custom', path: ['teach', i, 'item'], message: `unknown item “${ref}”` });
    });

    // 6. Exactly one boss, and it comes last.
    const bosses = lesson.battle.monsters.filter((m) => m.boss);
    if (bosses.length !== 1 || !lesson.battle.monsters.at(-1)?.boss) {
      ctx.addIssue({ code: 'custom', path: ['battle', 'monsters'], message: 'needs exactly one boss, as the last monster' });
    }
  });

function walkStrings(value: unknown, visit: (text: string, path: (string | number)[]) => void, path: (string | number)[] = []): void {
  if (typeof value === 'string') visit(value, path);
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, visit, [...path, i]));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      walkStrings(k, visit, [...path, k]);
      walkStrings(v, visit, [...path, k]);
    }
  }
}

/** Compile-time check that validated content fits the engine's Lesson type. */
export type ValidLesson = z.infer<typeof lessonSchema>;
const _fits = (l: ValidLesson): Lesson => l;
void _fits;

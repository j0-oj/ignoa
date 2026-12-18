import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { lessonSchema, type ValidLesson } from './schema';

export { lessonSchema, type ValidLesson } from './schema';

export const LESSONS_DIR = fileURLToPath(new URL('../lessons', import.meta.url));

export interface LoadResult {
  file: string;
  lesson?: ValidLesson;
  errors: string[];
}

export function listLessonFiles(dir = LESSONS_DIR): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listLessonFiles(p));
    else if (/\.ya?ml$/.test(entry.name)) out.push(p);
  }
  return out.sort();
}

export function loadLessonText(text: string, file = '<inline>'): LoadResult {
  let raw: unknown;
  try {
    raw = parse(text);
  } catch (e) {
    return { file, errors: [`YAML: ${(e as Error).message}`] };
  }
  const result = lessonSchema.safeParse(raw);
  if (result.success) return { file, lesson: result.data, errors: [] };
  return { file, errors: result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`) };
}

export function loadLessonFile(file: string): LoadResult {
  return loadLessonText(readFileSync(file, 'utf8'), relative(process.cwd(), file));
}

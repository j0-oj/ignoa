import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { listLessonFiles, loadLessonFile, type ValidLesson } from '../src/index';

/** Validates every lesson, then writes build/lessons.json with a content version hash. */
const outDir = fileURLToPath(new URL('../build', import.meta.url));
const lessons: ValidLesson[] = [];
for (const file of listLessonFiles()) {
  const r = loadLessonFile(file);
  if (!r.lesson) {
    console.error(`✗ ${r.file}\n    ${r.errors.join('\n    ')}`);
    process.exit(1);
  }
  lessons.push(r.lesson);
}
const body = JSON.stringify(lessons);
const version = createHash('sha256').update(body).digest('hex').slice(0, 10);
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/lessons.json`, JSON.stringify({ version, lessons }, null, 2));
console.log(`Built ${lessons.length} lesson(s), content version ${version}`);

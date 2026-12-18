import { listLessonFiles, loadLessonFile } from '../src/index';

let failed = 0;
for (const file of listLessonFiles()) {
  const r = loadLessonFile(file);
  if (r.errors.length) {
    failed++;
    console.error(`✗ ${r.file}`);
    for (const e of r.errors) console.error(`    ${e}`);
  } else {
    console.log(`✓ ${r.file} (${r.lesson?.items.length} words)`);
  }
}
if (failed) {
  console.error(`\n${failed} lesson file(s) need fixing.`);
  process.exit(1);
}

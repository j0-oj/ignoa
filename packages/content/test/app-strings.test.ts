import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { missingStress } from '@ignoa/engine';

/** Every Russian word the app shows (not just lesson YAML) must show its stress. Abbreviations (ТЭУ) are exempt. */
const APP = fileURLToPath(new URL('../../../apps/web/src', import.meta.url));
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|css)$/.test(f) ? [p] : [];
  });

describe('Russian in the app', () => {
  it('has stress marks on every word of 2+ syllables', () => {
    const problems: string[] = [];
    for (const f of files(APP)) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return; // comments
        for (const w of missingStress(line).filter((x) => x !== x.toUpperCase())) problems.push(`${f.slice(APP.length + 1)}:${i + 1} ${w}`);
      });
    }
    expect(problems).toEqual([]);
  });
});

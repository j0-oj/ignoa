import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import { questionForTier, seeded, startBattle, type Player } from '@ignoa/engine';
import { listLessonFiles, loadLessonFile, loadLessonText } from '../src/index';

const files = listLessonFiles();
const l03 = files.find((f) => f.endsWith('l03.yaml'))!;
const raw = () => parse(readFileSync(l03, 'utf8'));

describe('real lessons', () => {
  it.each(files)('%s passes every check', (file) => {
    expect(loadLessonFile(file).errors).toEqual([]);
  });

  it('Lesson 3 can generate a full trail of battles', () => {
    const lesson = loadLessonFile(l03).lesson!;
    const player: Player = { hp: 20, maxHp: 20, sparks: 2, maxSparks: 3, hasCompanion: true, bag: { bandage: 1, tea: 1 } };
    for (let s = 1; s < 50; s++) {
      for (const m of lesson.battle.monsters) expect(startBattle(lesson, m, player, seeded(s)).total).toBe(m.tiers.length);
      expect(questionForTier(lesson, 'hard', seeded(s)).explain).toBeTruthy();
    }
  });
});

describe('the checks catch content mistakes', () => {
  const errorsFor = (mutate: (l: any) => void) => {
    const l = raw();
    mutate(l);
    return loadLessonText(stringify(l)).errors.join('\n');
  };

  it('missing stress mark', () => {
    expect(errorsFor((l) => (l.items[2].ru = 'мама'))).toContain('“мама” needs a stress mark');
  });
  it('wrong gender for the ending', () => {
    expect(errorsFor((l) => (l.items[3].gender = 'm'))).toContain('ends like a f noun but is marked m');
  });
  it('trap without a note', () => {
    expect(errorsFor((l) => delete l.items.find((i: any) => i.id === 'papa').note)).toContain('needs a note');
  });
  it('duplicate ids', () => {
    expect(errorsFor((l) => (l.items[1].id = 'dom'))).toContain('duplicate id');
  });
  it('teach step pointing at a missing word', () => {
    expect(errorsFor((l) => l.teach.push({ phase: 'solo', item: 'nope' }))).toContain('unknown item “nope”');
  });
  it('boss not last', () => {
    expect(errorsFor((l) => l.battle.monsters.reverse())).toContain('exactly one boss');
  });
});

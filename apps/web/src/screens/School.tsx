import { useEffect, useState } from 'react';
import { lastLetter, type Gender, type Lesson, type NounItem } from '@ignoa/engine';
import { draw, type Atlas } from '../art/atlas';
import { Stage } from '../stage/Stage';
import { useGame } from '../game/store';
import { Ending } from '../ui/bits';

const PHASES = ['warmup', 'notice', 'explain', 'guided', 'solo', 'check'] as const;
const PHASE_LABEL: Record<string, string> = { warmup: 'Warm-up', notice: 'Notice', explain: 'Explain', guided: 'Guided', solo: 'Solo', check: 'Check' };
const GENDERS: Gender[] = ['m', 'f', 'n'];

/* Shapes of the teach steps in the lesson YAML. */
type Warmup = { phase: 'warmup'; say: string; ask: { en: string; options: string[]; answer: number }; note: string };
type Notice = { phase: 'notice'; say: string; groups: Record<string, string[]>; options: string[]; answer: number; note: string };
type Explain = { phase: 'explain'; pages: Array<{ board: 'rule' | 'worked' | 'trap'; say: string; item?: string }> };
type Practice = { phase: 'guided' | 'solo'; item: string; hint?: number };
type Check = { phase: 'check'; build: { en: string; tiles: string[]; answer: number[] } };
type Step = Warmup | Notice | Explain | Practice | Check;

interface Progress {
  done: boolean;
  wrong: number[];
  page: number;
  built: number[];
  bad: boolean;
}
const fresh = (): Progress => ({ done: false, wrong: [], page: 0, built: [], bad: false });

export const SCHOOL_SPRITES = ['bg_school', 'npc_irina_idle_0', 'npc_irina_idle_1', 'farmer_standin'];

export function School({ atlas }: { atlas: Atlas }) {
  const { lesson, teachStep, screen, reviewing, nextTeachStep, skipToReady, enterCave, restartLesson, backToCave, leaveLesson } = useGame();
  const ready = screen === 'ready';
  const step = lesson.teach[teachStep] as unknown as Step;
  const [p, setP] = useState<Progress>(fresh);
  useEffect(() => setP(fresh()), [teachStep, screen]);

  const item = (id?: string) => lesson.items.find((i) => i.id === id) as NounItem;
  const forms = lesson.rule.forms;

  const pick = (i: number, answer: number) => {
    if (p.done) return;
    setP(i === answer ? { ...p, done: true } : { ...p, wrong: [...p.wrong, i] });
  };
  const next = () => {
    if (step.phase === 'explain' && p.page < step.pages.length - 1) setP({ ...p, page: p.page + 1 });
    else nextTeachStep();
  };
  const tile = (i: number) => {
    if (step.phase !== 'check' || p.done || p.built.includes(i)) return;
    const built = [...p.built, i];
    if (built.length < step.build.answer.length) return setP({ ...p, built, bad: false });
    const ok = built.every((v, k) => v === step.build.answer[k]);
    setP({ ...p, built, done: ok, bad: !ok });
    if (!ok) setTimeout(() => setP((q) => ({ ...q, built: [] })), 700);
  };

  const phaseIndex = ready ? PHASES.length : PHASES.indexOf(step.phase);

  return (
    <Stage
      draw={(ctx, t) => {
        draw(ctx, atlas.get('bg_school'), 0, 0);
        const talking = !ready && Math.floor(t * 3) % 2 === 0;
        draw(ctx, atlas.get(talking ? 'npc_irina_idle_1' : 'npc_irina_idle_0'), 55, 70);
        draw(ctx, atlas.get('farmer_standin'), 105, 70 + (Math.sin(t * 2) > 0 ? 0 : 1));
      }}
    >
      <div className="track px-dark">
        {PHASES.map((ph, i) => (
          <span key={ph} className={`pip ${i < phaseIndex ? 'done' : i === phaseIndex ? 'on' : ''}`} title={PHASE_LABEL[ph]} />
        ))}
        <b>{ready ? 'Ready' : PHASE_LABEL[step.phase]}</b>
      </div>
      <div className="plaque px-wood">
        <span className="ru">Уро́к 3 · {lesson.title}</span>
        {lesson.titleEn}{' '}
        {!ready && <button className="btn small" onClick={skipToReady}>skip ›</button>}{' '}
        <button className="btn small" onClick={leaveLesson} aria-label="Leave class">✕ Leave class</button>
      </div>

      <div className="board pop" key={`${teachStep}-${p.page}-${ready}`}>
        {ready ? (
          <>
            <div className="big">Гото́вы к бо́ю?</div>
            <div className="sm">Go down into the cave on your own. Three monsters and a final boss,<br />each one harder. No timers: take as long as you need.</div>
          </>
        ) : (
          <Board lesson={lesson} step={step} p={p} item={item} />
        )}
      </div>

      <div className="dlg px pop" key={`d-${teachStep}-${p.page}-${p.done}-${p.wrong.length}-${p.bad}-${ready}`}>
        <span className="name px-wood">Ири́на Петро́вна</span>
        {ready ? 'Молоде́ц! You’ve learned мой / моя́ / моё. Now go down into the cave and use it. If you faint, we redo the lesson together.' : teacherLine(lesson, step, p, item)}
      </div>

      <div className="cmd px-dark rise">
        {ready ? (
          <>
            <div className="lbl">Command</div>
            <button className="btn gold" onClick={enterCave}>Enter the cave ▶</button>
            <button className="btn small" onClick={restartLesson}>↺ Review lesson</button>
          </>
        ) : step.phase === 'explain' ? (
          <>
            <div className="lbl">Teacher</div>
            <button className="btn gold" onClick={next}>{p.page < step.pages.length - 1 ? 'Next ▶' : 'I get it ▶'}</button>
            {reviewing && <button className="btn small" onClick={backToCave}>Back to the cave ▶</button>}
          </>
        ) : step.phase === 'check' ? (
          <>
            <div className="lbl">Word tiles</div>
            {step.build.tiles.map((t, i) => (
              <button key={t} className={`btn ${p.done && p.built.includes(i) ? 'right' : ''}`} disabled={p.built.includes(i)} onClick={() => tile(i)}>{t}</button>
            ))}
            {p.done && <button className="btn gold small" onClick={next}>Finish ▶</button>}
          </>
        ) : (
          <>
            <div className="lbl">{step.phase === 'warmup' ? 'Recall' : 'Pick “my”'}</div>
            {choiceOptions(step, forms).options.map((o, i) => {
              const answer = choiceOptions(step, forms).answer;
              return (
                <button key={o} className={`btn ${p.done && i === answer ? 'right' : ''} ${p.wrong.includes(i) ? 'wrong' : ''}`} disabled={p.done} onClick={() => pick(i, answer)}>
                  {o}
                </button>
              );
            })}
            {p.done && <button className="btn gold small" onClick={next}>Да́льше ▶</button>}
          </>
        )}
      </div>
    </Stage>
  );

  function choiceOptions(s: Step, f: Record<Gender, string>): { options: string[]; answer: number } {
    if (s.phase === 'warmup') return { options: s.ask.options, answer: s.ask.answer };
    if (s.phase === 'notice') return { options: s.options, answer: s.answer };
    const it = item((s as Practice).item);
    return { options: GENDERS.map((g) => f[g]), answer: GENDERS.indexOf(it.gender) };
  }
}

function Board({ lesson, step, p, item }: { lesson: Lesson; step: Step; p: Progress; item: (id?: string) => NounItem }) {
  const { forms, pronouns } = lesson.rule;
  if (step.phase === 'warmup')
    return (
      <>
        <div className="big">{p.done ? step.ask.options[step.ask.answer] : `“${step.ask.en}”`}</div>
        <div className="sm">Как по-ру́сски? · How do you say it in Russian?</div>
      </>
    );
  if (step.phase === 'notice')
    return (
      <>
        <div className="cols">
          {Object.entries(step.groups).map(([form, words]) => (
            <div className="col" key={form}>
              <div className="h">{form}</div>
              {words.map((w) => <div key={w}>{p.done ? <Ending word={w} /> : w}</div>)}
            </div>
          ))}
        </div>
        <div className="sm">Э́то мой… · This is my…</div>
      </>
    );
  if (step.phase === 'explain') {
    const page = step.pages[p.page]!;
    if (page.board === 'rule') {
      const sample = (g: Gender) => lesson.items.find((i) => i.gender === g && i.set === 'taught')?.ru;
      return (
        <table>
          <tbody>
            {GENDERS.map((g) => (
              <tr key={g}>
                <td>{lesson.rule.endings[g]}</td>
                <td>→ {pronouns[g]}</td>
                <td className="gold">{forms[g]}</td>
                <td>{sample(g)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    const it = item(page.item);
    return (
      <>
        <div className="big"><Ending word={it.ru} />{page.board === 'trap' && <span style={{ fontSize: 26 }}> = {it.en}</span>}</div>
        <div className="sm">{page.board === 'trap' ? `spelling says ${forms[it.gender === 'm' ? 'f' : 'm']} · meaning says ${forms[it.gender]}` : `ends in -${lastLetter(it.ru)} → ${pronouns[it.gender]} →`}</div>
        <div className="big gold">{forms[it.gender]} {it.ru}</div>
      </>
    );
  }
  if (step.phase === 'check') {
    const b = p.built;
    return (
      <>
        <div className="big">{b.length ? b.map((k) => step.build.tiles[k]).join(' ') : <><span className="blank" /><span className="blank" /></>}</div>
        <div className="sm">“{step.build.en}”</div>
      </>
    );
  }
  const it = item(step.item);
  const showEnd = step.phase === 'guided' || p.done || p.wrong.length > 0;
  return (
    <>
      <div className="big">
        {p.done ? <span className="gold">{forms[it.gender]} </span> : <span className="blank" />}
        {showEnd ? <Ending word={it.ru} /> : it.ru}
      </div>
      <div className="sm">“my {it.en}”</div>
      {step.phase === 'guided' && step.hint === 2 && !p.done && (
        <div className="sm" style={{ marginTop: 10 }}>consonant → {forms.m} · -а/-я → {forms.f} · -о/-е → {forms.n}</div>
      )}
    </>
  );
}

function teacherLine(lesson: Lesson, step: Step, p: Progress, item: (id?: string) => NounItem): string {
  const { forms, pronouns } = lesson.rule;
  if (step.phase === 'explain') return step.pages[p.page]!.say;
  if (step.phase === 'check') {
    if (p.done) return `Отли́чно! “${step.build.en}” → ${step.build.answer.map((i) => step.build.tiles[i]).join(' ')}. That’s the lesson.`;
    if (p.bad) return 'Почти́! Check the noun’s last letter, then pick the “my” that matches.';
    return `Exit check. Build “${step.build.en}” from the tiles.`;
  }
  if (step.phase === 'warmup' || step.phase === 'notice') {
    if (p.done) return step.note;
    if (p.wrong.length)
      return step.phase === 'warmup'
        ? 'Почти́! Not that one. Try again.'
        : 'Look again: what do the words in each column end with, and which “my” sits above them?';
    return step.say;
  }
  const it = item(step.item);
  const end = lastLetter(it.ru);
  if (p.done) return `Молоде́ц! ${it.ru} ends in -${end} → ${pronouns[it.gender]} → ${forms[it.gender]} ${it.ru}.`;
  if (p.wrong.length) return `Look at the very end: ${it.ru} ends in -${end}. Which “my” goes with -${end}?`;
  if (step.phase === 'guided') return step.hint === 2 ? `Guided. ${it.ru} means “${it.en}”. Find the last letter, then use the rule.` : `Same again, less help. I’ve only marked the ending. “My ${it.en}”?`;
  return `Your turn, no hints. “My ${it.en}”?`;
}

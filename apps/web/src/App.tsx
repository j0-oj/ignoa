import { useMemo, useState } from 'react';
import {
  MONSTERS,
  currentQuestion,
  lessonReward,
  mathRng,
  startBattle,
  step,
  type BattleEvent,
  type BattleState,
  type Lesson,
  type Player,
} from '@ignoa/engine';
import content from '@ignoa/content/build/lessons.json';

/**
 * Dev shell: plays Lesson 3's cave floor through the real engine, in plain UI.
 * The pixel Schoolhouse / cave / battle screens from the prototype replace this in step 4.
 */
const lesson = (content.lessons as unknown as Lesson[])[0]!;
const freshPlayer = (): Player => ({ hp: 20, maxHp: 20, sparks: 2, maxSparks: 3, hasCompanion: true, bag: { bandage: 1, tea: 1 } });

export function App() {
  const [floorIndex, setFloorIndex] = useState(0);
  const [player, setPlayer] = useState(freshPlayer);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [built, setBuilt] = useState<number[]>([]);
  const [clears, setClears] = useState(0);
  const spec = lesson.battle.monsters[floorIndex];
  const done = floorIndex >= lesson.battle.monsters.length;

  const say = (lines: string[]) => setLog((l) => [...lines, ...l].slice(0, 8));

  function act(action: Parameters<typeof step>[1]) {
    if (!battle) return;
    const r = step(battle, action, mathRng);
    setBattle(r.state);
    setBuilt([]);
    say(r.events.map(describe).filter(Boolean) as string[]);
    if (r.state.outcome === 'won') {
      setPlayer(r.state.player);
      setFloorIndex((i) => i + 1);
      setBattle(null);
      if (r.state.boss) {
        say([`Floor cleared! +${lessonReward(clears, r.state.bonusCoins)} coins`]);
        setClears((c) => c + 1);
      }
    }
    if (r.state.outcome === 'fled') {
      setPlayer(r.state.player);
      setBattle(null);
    }
    if (r.state.outcome === 'fainted') {
      setBattle(null);
      setFloorIndex(0);
      setPlayer(freshPlayer());
      say(['You fainted… back to the Schoolhouse to redo the lesson.']);
    }
  }

  const q = battle ? currentQuestion(battle) : undefined;
  const header = useMemo(() => `${lesson.title} · ${lesson.titleEn} · floor ${lesson.floor}`, []);

  return (
    <main className="shell">
      <header>
        <h1>Ignoa</h1>
        <p>{header}</p>
        <p className="stats">
          HP {player.hp}/{player.maxHp} · sparks {player.sparks}/{player.maxSparks} · bandage ×{player.bag.bandage} · tea ×{player.bag.tea}
        </p>
      </header>

      {!battle && !done && spec && (
        <section className="panel">
          <p>
            A {MONSTERS[spec.id].ru} ({MONSTERS[spec.id].en}) blocks the path. {spec.tiers.length} question{spec.tiers.length > 1 ? 's' : ''}.
          </p>
          <button className="btn gold" onClick={() => setBattle(startBattle(lesson, spec, player, mathRng))}>⚔ Fight</button>
        </section>
      )}

      {done && (
        <section className="panel">
          <p>Final boss defeated.</p>
          <button className="btn" onClick={() => { setFloorIndex(0); setPlayer(freshPlayer()); }}>↺ Replay floor</button>
        </section>
      )}

      {battle && q && (
        <section className="panel">
          <p>
            <b>{battle.monster.ru}</b> · {battle.left}/{battle.total} left · combo {battle.combo}
            {battle.shield ? ' · calm' : ''}
          </p>
          <p className="gloss">“{q.gloss}”</p>
          {q.kind === 'choice' ? (
            <>
              <p className="prompt">{q.prompt}</p>
              <div className="grid">
                {q.options.map((o, i) => (
                  <button key={o} className="btn" disabled={battle.removed.includes(i)} onClick={() => act({ type: 'answer', response: { choice: i } })}>
                    {o}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <p className="prompt">{built.map((i) => q.tiles[i]).join(' ') || '___ ___'}</p>
              <div className="grid">
                {q.tiles.map((t, i) => (
                  <button
                    key={t}
                    className="btn"
                    disabled={built.includes(i)}
                    onClick={() => {
                      const next = [...built, i];
                      if (next.length === q.answer.length) act({ type: 'answer', response: { tiles: next } });
                      else setBuilt(next);
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="cmds">
            <button className="btn hint" onClick={() => act({ type: 'hint' })}>HINT</button>
            <button className="btn bag" onClick={() => act({ type: 'use', item: 'bandage' })}>Бинт</button>
            <button className="btn bag" onClick={() => act({ type: 'use', item: 'tea' })}>Чай</button>
            <button className="btn run" onClick={() => act({ type: 'run' })}>RUN</button>
          </div>
        </section>
      )}

      <ol className="log">{log.map((l, i) => <li key={`${i}-${l}`}>{l}</li>)}</ol>
    </main>
  );
}

function describe(e: BattleEvent): string | null {
  switch (e.type) {
    case 'cast': return `You cast ${e.text}! ${e.left} left.`;
    case 'combo': return `Combo ×${e.count}: ${e.reward === 'spark' ? '+1 spark' : '+2 coins'}`;
    case 'fizzle': return `Fizzle (“${e.said}”). ${e.shielded ? 'The tea absorbs it.' : `−${e.damage} HP.`} Огонёк: ${e.explain}`;
    case 'defeated': return `Defeated! Drops: ${e.drops.join(', ')}`;
    case 'hint': return `Огонёк: ${e.text}`;
    case 'healed': return `+${e.amount} HP`;
    case 'calm': return 'You feel calm. The next mistake costs nothing.';
    case 'fled': return 'You back away. It will wait for you.';
    case 'rejected': return `Can’t do that (${e.reason}).`;
    default: return null;
  }
}

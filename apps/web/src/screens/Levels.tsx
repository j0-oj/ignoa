import { useState } from 'react';
import { draw, type Atlas } from '../art/atlas';
import { Stage } from '../stage/Stage';
import { useGame } from '../game/store';
import { useWorld } from '../world/store';

/**
 * The Schoolhouse level board. Start at Level 1 and replay any cleared level whenever you like:
 * first clear pays 60 coins, replays 15 (drops still drop).
 * Only Lesson 3 has content so far; Levels 1–2 show as "being written" (decision (a)).
 */
interface Level {
  n: number;
  lessonId: string | null;
  title: string;
  en: string;
}
const LEVELS: Level[] = [
  { n: 1, lessonId: null, title: 'Приве́т!', en: 'Hello and the alphabet sounds' },
  { n: 2, lessonId: null, title: 'Э́то…', en: '“This is…”' },
  { n: 3, lessonId: 'L03', title: 'Мой · моя́ · моё', en: 'Saying “my”' },
  { n: 4, lessonId: null, title: 'Где?', en: '“Where is…?”' },
];

export function Levels({ atlas }: { atlas: Atlas }) {
  const { startLevel, openMap, goHome } = useGame();
  const world = useWorld((s) => s.world)!;
  const [sel, setSel] = useState(3);
  const level = LEVELS.find((l) => l.n === sel)!;
  const clears = level.lessonId ? world.progress[level.lessonId]?.clears ?? 0 : 0;

  return (
    <Stage
      draw={(ctx, t) => {
        draw(ctx, atlas.get('bg_school'), 0, 0);
        draw(ctx, atlas.get(Math.floor(t * 3) % 2 ? 'npc_irina_idle_1' : 'npc_irina_idle_0'), 34, 70);
        ctx.fillStyle = 'rgba(29,20,32,.45)';
        ctx.fillRect(0, 0, 210, 98);
      }}
    >
      <div className="levels-board">
        <div className="lb-head">
          <span className="ru">Шко́ла</span> · Schoolhouse levels
        </div>
        <div className="lb-grid">
          {LEVELS.map((l) => {
            const playable = !!l.lessonId;
            const c = l.lessonId ? world.progress[l.lessonId]?.clears ?? 0 : 0;
            return (
              <button key={l.n} className={`lb-tile ${sel === l.n ? 'on' : ''} ${playable ? '' : 'locked'}`} onClick={() => setSel(l.n)}>
                <span className="lb-n">Lv {l.n}</span>
                <span className="lb-t">{l.title}</span>
                <span className="lb-s">{playable ? (c ? `✓ cleared ×${c}` : '★ new') : l.n < 3 ? '✎ being written' : '🔒 locked'}</span>
              </button>
            );
          })}
        </div>
        <div className="lb-detail px">
          <div>
            <b>Lv {level.n} · <span className="ru">{level.title}</span></b> · {level.en}
            <div className="dim">
              {level.lessonId
                ? `Lesson in class, then cave floor ${level.n}. First clear 60 coins · replays 15 · drops always drop.${clears ? ` Cleared ×${clears}.` : ''}`
                : level.n < 3 ? 'This lesson is still being written.' : 'Unlocks after the lessons before it.'}
            </div>
          </div>
          <div className="lb-actions">
            {level.lessonId && (
              <>
                <button className="btn gold" onClick={() => startLevel(false)}>{clears ? 'Learn again ▶' : 'Start the lesson ▶'}</button>
                {clears > 0 && <button className="btn" onClick={() => startLevel(true)}>Straight to the cave (15)</button>}
              </>
            )}
          </div>
        </div>
        <div className="lb-foot">
          <button className="btn" onClick={() => openMap()}>◀ Leave · 🗺 Map</button>
          <button className="btn" onClick={() => goHome('farm')}>🏠 Home</button>
        </div>
      </div>
    </Stage>
  );
}

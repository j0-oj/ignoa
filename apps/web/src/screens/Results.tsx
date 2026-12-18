import { useMemo } from 'react';
import type { Atlas } from '../art/atlas';
import { Stage } from '../stage/Stage';
import { CAVE, useGame } from '../game/store';
import { buildCave, drawCaveBackground } from '../scenes/cave';
import { Icon } from '../ui/bits';
import { DROP_NAME, DROP_SPRITE } from './Battle';

export function Results({ atlas }: { atlas: Atlas }) {
  const { screen, drops, lastReward, wasReplay, bonusCoins, lesson, restartLesson, startLevel, toLevels, openMap, goHome, toast } = useGame();
  const layers = useMemo(() => buildCave(CAVE.worldWidth, (CAVE.monsterX[1] ?? 230) + 44, CAVE.exitX), []);
  const loot = drops.reduce<Record<string, number>>((m, d) => ({ ...m, [d]: (m[d] ?? 0) + 1 }), {});

  return (
    <Stage draw={(ctx, t) => drawCaveBackground(ctx, layers, CAVE.exitX - 160, t)}>
      <div className="over">
        {screen === 'won' ? (
          <div className="px res pop">
            <h2>Уро́к 3 про́йден!</h2>
            <div className="sub">{lesson.titleEn} · Эта́ж {lesson.floor} cleared · Медве́дь is at peace{bonusCoins ? ` · combo bonus +${bonusCoins}` : ''}</div>
            <div className="loot">
              {Object.entries(loot).map(([d, n]) => (
                <span key={d}><Icon atlas={atlas} name={DROP_SPRITE[d as keyof typeof DROP_SPRITE]} scale={2} /> {DROP_NAME[d as keyof typeof DROP_NAME]} ×{n}</span>
              ))}
            </div>
            <div className="coins">+{lastReward} coins</div>
            <div className="note">
              {wasReplay ? 'Replay of a cleared floor: 15 coins instead of 60. Drops still drop, so replaying is how you farm.' : 'First clear: 60 coins. Replays pay 15, but drops still drop.'}
              <br />Words you missed go into tomorrow’s watering cards.
            </div>
            <div className="rowb">
              <button className="btn" onClick={() => startLevel(true)}>↺ Replay floor (15)</button>
              <button className="btn" onClick={toLevels}>Level board</button>
              <button className="btn" onClick={() => openMap()}>🗺 Map</button>
              <button className="btn gold" onClick={() => goHome('farm')}>🏠 Home ▶</button>
            </div>
          </div>
        ) : (
          <div className="px res pop">
            <h2>You fainted…</h2>
            <div className="sub">Ири́на Петро́вна walks you back to the Schoolhouse.</div>
            <p style={{ fontSize: 15, lineHeight: 1.4, margin: '6px 0 16px' }}>
              Losing restarts the lesson from the warm-up. Every question you missed is now in your review pile, so tomorrow’s crops will ask about them.
            </p>
            <div className="rowb">
              <button className="btn" onClick={toLevels}>Level board</button>
              <button className="btn gold" onClick={restartLesson}>Restart lesson ▶</button>
            </div>
          </div>
        )}
      </div>
      {toast && <div className="toast px rise">{toast}</div>}
    </Stage>
  );
}

import { useMemo } from 'react';
import { MONSTERS } from '@ignoa/engine';
import { draw, type Atlas } from '../art/atlas';
import { Stage } from '../stage/Stage';
import { CAVE, useGame } from '../game/store';
import { buildCave, drawCaveBackground, drawLight } from '../scenes/cave';
import { Icon, hpColor } from '../ui/bits';

const MON_ICON = ['drop_slime_crystal', 'drop_pelt', 'drop_leather_pants', 'drop_honey_jar'];
const trailSprite = (id: string, frame: number) => `enemy_${id}_trail_${frame}`;

export const CAVE_SPRITES = [
  'farmer_standin', 'ogonek_float_0', 'ogonek_float_1', 'ogonek_float_2', 'ogonek_float_3',
  'enemy_slime_trail_0', 'enemy_slime_trail_1', 'enemy_wolf_trail_0', 'enemy_wolf_trail_1', 'enemy_goblin_trail_0', 'enemy_goblin_trail_1',
  'prop_woods_bridge', 'prop_woods_exit_sign', ...MON_ICON, 'item_bandage',
];

export function Cave({ atlas }: { atlas: Atlas }) {
  const { lesson, cave, player, walk, tick, fight, runAway, reviewInClass, toast } = useGame();
  const bridgeX = (CAVE.monsterX[2] ?? 330) + 16;
  const layers = useMemo(() => buildCave(CAVE.worldWidth, bridgeX, CAVE.exitX), [bridgeX]);
  const camOf = (x: number) => Math.max(0, Math.min(CAVE.worldWidth - 210, x - 70));
  const allDone = cave.monsters.every((m) => m.state === 'dead');
  const enc = cave.encounter;
  const spec = enc !== null ? lesson.battle.monsters[enc] : null;
  const monster = spec ? MONSTERS[spec.id] : null;

  return (
    <Stage
      draw={(ctx, t, dt) => {
        tick(dt);
        const s = useGame.getState().cave;
        const cam = camOf(s.x);
        drawCaveBackground(ctx, layers, cam, t);
        draw(ctx, atlas.get('prop_woods_bridge'), bridgeX + 20 - cam, 75);
        draw(ctx, atlas.get('prop_woods_exit_sign'), CAVE.exitX + 2 - cam, 75);
        s.monsters.forEach((m) => {
          if (m.state !== 'alive') return;
          const id = lesson.battle.monsters[m.index]!.id;
          const frame = Math.floor(t * 2.5 + m.index) % 2;
          draw(ctx, atlas.get(trailSprite(id, frame)), m.x - cam, 75);
        });
        const step = s.walking ? Math.floor(t * 8) % 2 : Math.sin(t * 2) > 0 ? 0 : 1;
        draw(ctx, atlas.get('farmer_standin'), s.x - cam, 75 - step);
        const oy = 54 + Math.round(Math.sin(t * 3) * 2);
        draw(ctx, atlas.get(`ogonek_float_${Math.floor(t * 6) % 4}`), s.x - cam - 14, oy);
        drawLight(ctx, s.x - cam - 14, oy - 8, 48, t);
      }}
    >
      <div className="hud px-dark">
        HP <span className="hpmini"><i style={{ width: `${(player.hp / player.maxHp) * 100}%`, background: hpColor(player.hp, player.maxHp) }} /></span>
        <Icon atlas={atlas} name="ogonek_float_0" scale={1} /> {player.sparks}/{player.maxSparks}
        <Icon atlas={atlas} name="item_bandage" scale={1} /> ×{player.bag.bandage}
      </div>

      <div className="cave-bar px-dark" aria-label="Cave floor progress">
        {cave.monsters.map((m, i) => (
          <span key={m.index} style={{ display: 'contents' }}>
            {i > 0 && <span className={`seg ${cave.monsters[i - 1]!.state === 'dead' ? 'done' : ''}`} />}
            <span className={`node ${m.state === 'dead' ? 'done' : enc === i ? 'on' : ''}`} title={MONSTERS[lesson.battle.monsters[i]!.id].en}>
              <Icon atlas={atlas} name={MON_ICON[i] ?? 'drop_slime_crystal'} scale={1} />
            </span>
          </span>
        ))}
      </div>

      {spec && monster ? (
        <>
          <div className="enc">
            <div className="px pop">
              <b>{encounterLine(spec.id, monster.ru)}</b>
              <div className="sub">
                {spec.boss ? 'Final boss' : ['Easy', 'Medium', 'Hard'][Math.min(2, enc!)]} · {spec.tiers.length} question{spec.tiers.length > 1 ? 's' : ''} · hits for {monster.attack} HP when you’re wrong
                <br />Not ready? Run away and review in class. It will wait for you.
              </div>
            </div>
            <div className="opts">
              <button className="btn gold" onClick={fight}>⚔ Fight</button>
              <button className="btn" onClick={runAway}>Run away</button>
            </div>
          </div>
          <BangMark x={(cave.monsters[enc!]!.x - camOf(cave.x)) * 4} />
        </>
      ) : (
        !cave.walking && (
          <>
            <button className="btn review pop" onClick={reviewInClass}>↺ Review in class</button>
            <button className="btn gold walk pop" onClick={walk} disabled={allDone}>{allDone ? 'Floor cleared' : 'Walk ▶'}</button>
          </>
        )
      )}
      {toast && <div className="toast px rise">{toast}</div>}
    </Stage>
  );
}

function BangMark({ x }: { x: number }) {
  return <div className="bang pop" style={{ left: x - 8, top: 170 }}>!</div>;
}

function encounterLine(id: string, ru: string) {
  switch (id) {
    case 'slime': return `A ${ru} bounces onto the path!`;
    case 'wolf': return `A ${ru} growls at you!`;
    case 'goblin': return `A ${ru} guards the rope bridge!`;
    default: return `The great ${ru} wakes up in the deepest hall. Final boss!`;
  }
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { currentQuestion, mathRng, startBattle, step, type BattleAction, type BattleEvent, type BattleState, type DropId } from '@ignoa/engine';
import { draw, flashed, type Atlas } from '../art/atlas';
import { Stage } from '../stage/Stage';
import { useGame } from '../game/store';
import { buildArena } from '../scenes/cave';
import { Ending, Icon, floatText, hpColor } from '../ui/bits';

interface Msg {
  who?: string;
  text: string;
  fx?: 'cast' | 'hurt' | 'heal' | 'faint' | 'combo';
  spell?: string;
  loot?: DropId[];
  dmg?: number;
}
type Sub = 'msg' | 'menu' | 'cast' | 'bag';

export const DROP_SPRITE: Record<DropId, string> = {
  'slime-crystal': 'drop_slime_crystal',
  'wolf-pelt': 'drop_pelt',
  fang: 'drop_fang',
  'leather-pants': 'drop_leather_pants',
  'honey-jar': 'drop_honey_jar',
  'bear-claw': 'drop_bear_claw',
  bandage: 'item_bandage',
};
export const DROP_NAME: Record<DropId, string> = {
  'slime-crystal': 'Slime crystal', 'wolf-pelt': 'Wolf pelt', fang: 'Fang', 'leather-pants': 'Leather pants',
  'honey-jar': 'Honey jar', 'bear-claw': 'Bear claw', bandage: 'Бинт (bandage)',
};

const enemyFrames = (id: string) => ({
  idle: [`enemy_${id}_battle_idle_0`, `enemy_${id}_battle_idle_1`],
  hit: `enemy_${id}_battle_hit_0`,
  poof: [`enemy_${id}_battle_poof_0`, `enemy_${id}_battle_poof_1`],
});

export const BATTLE_SPRITES = [
  'farmer_back_idle_0', 'farmer_back_idle_1', 'farmer_back_cast_0', 'farmer_back_cast_1',
  'ogonek_float_0', 'ogonek_float_1', 'ogonek_float_2', 'ogonek_float_3',
  ...['slime', 'wolf', 'goblin', 'bear'].flatMap((id) => { const f = enemyFrames(id); return [...f.idle, f.hit, ...f.poof]; }),
  ...Object.values(DROP_SPRITE), 'item_tea',
];

export function Battle({ atlas }: { atlas: Atlas }) {
  const { lesson, battleIndex, player, finishBattle } = useGame();
  const spec = lesson.battle.monsters[battleIndex ?? 0]!;
  const [battle, setBattle] = useState<BattleState>(() => startBattle(lesson, spec, player, mathRng));
  const [msgs, setMsgs] = useState<Msg[]>(() => [
    { text: introLine(spec.id, battle.monster.ru) },
    { text: `Answer all ${battle.total} question${battle.total > 1 ? 's' : ''} to calm it. Take your time.` },
  ]);
  const [sub, setSub] = useState<Sub>('msg');
  const [built, setBuilt] = useState<number[]>([]);
  const [shown, setShown] = useState({ hp: player.hp, left: battle.total });
  const fxHost = useRef<HTMLDivElement>(null);
  const anim = useRef({ cast: -9, hitE: -9, lunge: -9, hurt: -9, faint: -9, heal: -9 });
  const arena = useMemo(buildArena, []);
  const L = atlas.battleLayout;
  const frames = enemyFrames(spec.id);
  const q = currentQuestion(battle);
  if (import.meta.env.DEV) (window as unknown as { __battle: BattleState }).__battle = battle;
  const now = () => performance.now() / 1000;

  // Play each message's animation once, when it appears.
  const current = sub === 'msg' ? msgs[0] : undefined;
  useEffect(() => {
    if (!current?.fx) return;
    const a = anim.current;
    const t = now();
    if (current.fx === 'cast') {
      a.cast = t;
      setShown((s) => ({ ...s, left: battle.left }));
      flySpell(fxHost.current, current.spell ?? '', () => {
        a.hitE = now();
        floatText(fxHost.current, 590, 90, '✦', 'gold');
      });
    }
    if (current.fx === 'hurt') {
      a.lunge = t;
      setTimeout(() => {
        a.hurt = now();
        setShown((s) => ({ ...s, hp: battle.player.hp }));
        floatText(fxHost.current, 170, 170, `−${current.dmg ?? 0} HP`, 'hurt');
      }, 220);
    }
    if (current.fx === 'heal') {
      a.heal = t;
      setShown((s) => ({ ...s, hp: battle.player.hp }));
      floatText(fxHost.current, 170, 170, 'HP ♥', 'heal');
    }
    if (current.fx === 'faint') a.faint = t;
    if (current.fx === 'combo') floatText(fxHost.current, 560, 210, 'Combo!', 'gold');
  }, [current]); // eslint-disable-line react-hooks/exhaustive-deps

  function run(action: BattleAction) {
    const r = step(battle, action, mathRng);
    setBattle(r.state);
    setBuilt([]);
    const out = r.events.flatMap((e) => toMessages(e, r.state));
    if (out.length) {
      setMsgs(out);
      setSub('msg');
    }
  }

  function advance() {
    if (msgs.length > 1) return setMsgs(msgs.slice(1));
    setMsgs([]);
    setShown({ hp: battle.player.hp, left: battle.left });
    if (battle.outcome !== 'fighting') finishBattle(battle);
    else setSub('menu');
  }

  function toMessages(e: BattleEvent, s: BattleState): Msg[] {
    const ru = s.monster.ru;
    switch (e.type) {
      case 'cast':
        return [{ text: `You cast ${e.text}!`, fx: 'cast', spell: e.text }, ...(e.left > 0 ? [{ text: `${ru} reels! ${e.left} question${e.left > 1 ? 's' : ''} left.` }] : [])];
      case 'combo':
        return [{ text: `Combo ×${e.count}! ${e.reward === 'spark' ? 'Огонёк glows brighter: +1 spark.' : 'Огонёк is full, so you get +2 bonus coins instead.'}`, fx: 'combo' }];
      case 'fizzle':
        return [
          { text: `You cast “${e.said}”… the spell fizzles.` },
          e.shielded ? { text: `${ru} strikes back, but your chamomile calm absorbs it. No damage.` } : { text: `${ru} strikes back! −${e.damage} HP.`, fx: 'hurt', dmg: e.damage },
          { who: 'Огонёк', text: `${e.explain}${s.player.hp > 0 ? ' That one will come back later.' : ''}` },
        ];
      case 'calmed':
        return [{ text: CALM_LINE[spec.id]?.(ru) ?? `${ru} is calmed.`, fx: 'faint' }, { text: `It leaves you a gift: ${e.drops.map((d) => DROP_NAME[d]).join(', ')}.`, loot: e.drops }];
      case 'fainted':
        return [{ text: 'You fainted… Ири́на Петро́вна walks you back to the Schoolhouse.' }];
      case 'hint':
        return [{ who: 'Огонёк', text: `${e.text}${e.crossedOut !== null ? ' I crossed out one wrong spell.' : ''}` }];
      case 'healed':
        return [{ text: `You wrap a бинт around the scratch. +${e.amount} HP.`, fx: 'heal' }];
      case 'calm':
        return [{ text: 'You sip рома́шковый чай and feel calm. Your next wrong answer won’t cost any HP.', fx: 'heal' }];
      case 'fled':
        return [{ text: `You back away. The ${ru} will wait here and get its strength back.` }, { who: 'Огонёк', text: 'Nothing’s lost. You keep your HP and the monsters you’ve beaten. Review in class if you like, then come back.' }];
      case 'rejected':
        return [REJECT[e.reason]];
      default:
        return [];
    }
  }

  const pips = Array.from({ length: battle.total }, (_, i) => i < shown.left);
  const combo = battle.combo % 3 === 0 && battle.combo > 0 ? 3 : battle.combo % 3;

  return (
    <Stage
      draw={(ctx, t) => {
        const a = anim.current;
        const T = now();
        ctx.drawImage(arena, 0, 0, 210, 98);
        for (const [gx, gy, col, k] of [[14, 48, '#8fe0ea', 0], [26, 52, '#e89ac8', 1], [196, 50, '#8fe0ea', 2]] as const) {
          ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t * 2 + k);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(gx, gy, 6, 0, 7);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        // enemy
        const hitT = T - a.hitE, lungeT = T - a.lunge, faintT = T - a.faint;
        let ex = L.enemyFeetAnchor.x, ey = L.enemyFeetAnchor.y;
        if (hitT < 0.3) ex += Math.round(4 * Math.sin((hitT / 0.3) * Math.PI * 3));
        if (lungeT < 0.35) ex -= Math.round(14 * Math.sin((lungeT / 0.35) * Math.PI));
        if (a.faint > 0) {
          // calmed: it turns and hops happily off its platform
          if (faintT < 1.1) {
            const idle = atlas.get(frames.idle[Math.floor(t * 4) % 2]!);
            draw(ctx, idle, ex + Math.round(faintT * 60), ey - Math.round(Math.abs(Math.sin(faintT * 9)) * 4), { flip: true });
          }
        } else {
          const sprite = hitT < 0.25 ? atlas.get(frames.hit) : atlas.get(frames.idle[Math.floor(t * 2) % 2]!);
          draw(ctx, hitT < 0.12 ? flashed(sprite) : sprite, ex, ey);
        }
        // farmer from behind
        const castT = T - a.cast, hurtT = T - a.hurt;
        const casting = castT < 0.5;
        const fs = atlas.get(`farmer_back_${casting ? 'cast' : 'idle'}_${Math.floor(t * 2) % 2}`);
        let px = L.playerBackTopLeft.x + fs.ax, py = L.playerBackTopLeft.y + fs.ay;
        if (hurtT < 0.3) px += Math.round(3 * Math.sin(hurtT * 50));
        draw(ctx, hurtT < 0.1 ? flashed(fs) : fs, px, py);
        draw(ctx, atlas.get(`ogonek_float_${Math.floor(t * 6) % 4}`), L.ogonekAnchor.x, L.ogonekAnchor.y + Math.round(Math.sin(t * 3) * 2));
        if (hurtT < 0.25) { ctx.fillStyle = `rgba(200,75,75,${0.35 - hurtT})`; ctx.fillRect(0, 0, 210, 98); }
        if (T - a.heal < 0.4) { ctx.fillStyle = `rgba(156,220,122,${0.3 - (T - a.heal) * 0.7})`; ctx.fillRect(0, 0, 210, 98); }
      }}
    >
      <div className="plate px" style={{ left: 64, top: 16, width: 300 }}>
        <div className="nm">{battle.monster.ru}<small>{battle.monster.en}</small><span className="lv">{spec.boss ? 'Final boss' : ['Easy', 'Medium', 'Hard'][Math.min(2, battleIndex ?? 0)]}</span></div>
        <div className="row"><span className="tag">Q</span><div className="qpips">{pips.map((on, i) => <span key={i} className={on ? 'on' : ''} />)}</div></div>
      </div>

      <div className="plate px" style={{ left: 472, top: 196, width: 352 }}>
        <div className="nm" style={{ fontSize: 19 }}>You<small>Farmer</small><span className="lv" style={{ color: 'var(--ink)', fontSize: 18 }}>{shown.hp}/{battle.player.maxHp}</span></div>
        <div className="row"><span className="tag">HP</span><div className="bar"><i style={{ width: `${(shown.hp / battle.player.maxHp) * 100}%`, background: hpColor(shown.hp, battle.player.maxHp) }} /></div></div>
        <div className="combo" title="3 answers in a row without a hint = +1 spark">
          COMBO {[0, 1, 2].map((i) => <span key={i} className={`c ${i < combo ? 'on' : ''}`} />)}
          <span style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
            {battle.shield && '🌼 calm · '}<Icon atlas={atlas} name="ogonek_float_0" scale={1} /> {battle.player.sparks}/{battle.player.maxSparks} sparks
          </span>
        </div>
      </div>

      {sub === 'msg' && current && (
        <>
          <div className="msg px tap" onClick={advance} role="button" tabIndex={0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && advance()}>
            {current.who && <span className="who">{current.who}: </span>}
            {current.text}
            {current.loot && <span style={{ whiteSpace: 'nowrap' }}> {current.loot.map((d) => <Icon key={d} atlas={atlas} name={DROP_SPRITE[d]} scale={2} />)}</span>}
            <span className="more" />
          </div>
          <div className="cmds idle"><button className="btn c-cast">CAST</button><button className="btn c-bag">BAG</button><button className="btn c-hint">HINT</button><button className="btn c-run">RUN</button></div>
        </>
      )}

      {sub === 'menu' && q && (
        <>
          <div className="msg px">
            <div className="gl">{battle.monster.ru} wants to hear:</div>
            <div className="q">“{q.gloss}”</div>
            <div className="gl">What will you do?</div>
          </div>
          <div className="cmds">
            <button className="btn c-cast" onClick={() => setSub('cast')}>CAST</button>
            <button className="btn c-bag" onClick={() => setSub('bag')}>BAG</button>
            <button className="btn c-hint" onClick={() => run({ type: 'hint' })}>HINT {'✦'.repeat(battle.player.sparks)}</button>
            <button className="btn c-run" onClick={() => run({ type: 'run' })}>RUN</button>
          </div>
        </>
      )}

      {sub === 'bag' && (
        <>
          <div className="msg px">
            <div className="gl">Your bag</div>
            <div style={{ fontSize: 15, lineHeight: 1.35, marginTop: 4 }}>Бинт heals 8 HP. Рома́шковый чай makes your next wrong answer cost nothing. Both are sold at the Апте́ка.</div>
          </div>
          <div className="cmds">
            <button className="btn w long" disabled={!battle.player.bag.bandage} onClick={() => run({ type: 'use', item: 'bandage' })}><Icon atlas={atlas} name="item_bandage" scale={1} /> Бинт ×{battle.player.bag.bandage}</button>
            <button className="btn w long" disabled={!battle.player.bag.tea} onClick={() => run({ type: 'use', item: 'tea' })}><Icon atlas={atlas} name="item_tea" scale={1} /> Чай ×{battle.player.bag.tea}</button>
            <button className="btn w long" onClick={() => setSub('menu')}>◀ Back</button>
          </div>
        </>
      )}

      {sub === 'cast' && q && (
        q.kind === 'build' ? (
          <>
            <div className="msg px">
              <div className="gl">Build “{q.gloss}”</div>
              <div className="slots">
                {[0, 1].map((j) => (
                  <div key={j} className="slot" onClick={() => setBuilt(built.filter((_, k) => k !== j))}>{built[j] !== undefined ? q.tiles[built[j]!] : ''}</div>
                ))}
              </div>
            </div>
            <div className="cmds">
              {q.tiles.map((tile, i) => (
                <button key={tile} className="btn w" disabled={built.includes(i)} onClick={() => {
                  const next = [...built, i];
                  if (next.length === q.answer.length) run({ type: 'answer', response: { tiles: next } });
                  else setBuilt(next);
                }}>{tile}</button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="msg px">
              <div className="gl">“{q.gloss}” · choose your spell</div>
              <div className="q" style={q.template === 'pick-sentence' ? { fontSize: 22 } : undefined}>
                {battle.hinted && q.template === 'pick-form' ? <>___ <Ending word={q.prompt.slice(4)} /></> : q.prompt}
              </div>
            </div>
            <div className="cmds">
              {q.options.map((o, i) => (
                <button key={o} className={`btn w ${q.template === 'pick-sentence' ? 'long' : ''} ${battle.removed.includes(i) ? 'struck' : ''}`} disabled={battle.removed.includes(i)} onClick={() => run({ type: 'answer', response: { choice: i } })}>{o}</button>
              ))}
              <button className="btn w long" onClick={() => setSub('menu')}>◀ Back</button>
            </div>
          </>
        )
      )}
      <div ref={fxHost} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} />
    </Stage>
  );
}

const CALM_LINE: Record<string, (ru: string) => string> = {
  slime: (ru) => `${ru} is calmed! It hops away happily.`,
  wolf: (ru) => `${ru} is calmed. It wags once and trots off into the dark.`,
  goblin: (ru) => `${ru} is calmed. It bows and steps aside.`,
  bear: (ru) => `${ru} sits down and takes the honey. It’s at peace.`,
};

const REJECT: Record<Extract<BattleEvent, { type: 'rejected' }>['reason'], Msg> = {
  'no-companion': { text: 'You have no companion to ask yet.' },
  'no-sparks': { who: 'Огонёк', text: 'I’m out of sparks… Three clean answers in a row will light me up again.' },
  'already-hinted': { who: 'Огонёк', text: 'I already helped with this one. You can do it!' },
  'empty-bag': { text: 'None left. The Апте́ка sells more, and monsters sometimes drop bandages.' },
  'hp-full': { text: 'Your HP is already full.' },
  'already-calm': { text: 'You’re already calm. The tea is still working.' },
  'not-fighting': { text: '…' },
};

function introLine(id: string, ru: string) {
  if (id === 'bear') return `The great ${ru} rises. Final boss!`;
  if (id === 'goblin') return `The ${ru} waits on the far side of the rope bridge!`;
  return `A ${ru} attacks!`;
}

function flySpell(host: HTMLElement | null, text: string, onHit: () => void) {
  if (!host) return onHit();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return onHit();
  const el = document.createElement('div');
  el.className = 'spell';
  el.textContent = text;
  host.appendChild(el);
  const a = el.animate(
    [
      { transform: 'translate(200px,190px) scale(.6)', opacity: 0 },
      { transform: 'translate(380px,80px) scale(1.1)', opacity: 1, offset: 0.5 },
      { transform: 'translate(560px,110px) scale(.8)', opacity: 0 },
    ],
    { duration: 620, easing: 'cubic-bezier(.45,0,.55,1)' },
  );
  a.onfinish = () => {
    el.remove();
    onHit();
  };
}

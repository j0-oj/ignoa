import { useEffect, useMemo, useState } from 'react';
import {
  CROPS, RIPE, wateringUnlocked, claimQuest, markBoardSeen, nextUnlock, dueQueue, harvest, plant, priceOf, questProgress, review, ship, shuffle, mathRng, water, sleep,
  type CropId, type Lesson, type NounItem,
} from '@ignoa/engine';
import content from '@ignoa/content/build/lessons.json';
import type { Atlas } from '../art/atlas';
import { Icon } from '../ui/bits';
import { allMemories, getMemory, logAnswer, putMemory } from '../save/db';
import { useWorld } from './store';

const lessons = content.lessons as unknown as Lesson[];
/** Words the player has met. Watering reviews them (real-time spaced repetition). */
const WORDS: NounItem[] = lessons.flatMap((l) => l.items.filter((i) => i.set !== 'trap'));

const itemName = (item: string) => {
  if (item === 'egg') return 'Eggs · я́йца';
  const [kind, id] = item.split(':') as [string, CropId];
  const c = CROPS[id];
  return kind === 'seed' ? `${c.name} seeds` : `${c.name} · ${c.ru}`;
};
const itemIcon = (item: string) => (item === 'egg' ? 'prop_nest_eggs' : `icon_crop_${item.split(':')[1]}`);

export function Panels({ atlas }: { atlas: Atlas }) {
  const overlay = useWorld((s) => s.overlay);
  if (!overlay) return null;
  return (
    <div className="over" onPointerDown={(e) => e.stopPropagation()}>
      {overlay.kind === 'board' && <NoticeBoard atlas={atlas} />}
      {overlay.kind === 'water' && <WaterQuiz uid={overlay.uid} />}
      {overlay.kind === 'plant' && <PlotPanel atlas={atlas} uid={overlay.uid} />}
      {overlay.kind === 'ship' && <ShipPanel atlas={atlas} />}
      {overlay.kind === 'sleep' && <SleepPanel />}
      {overlay.kind === 'morning' && <MorningPanel atlas={atlas} />}
    </div>
  );
}

const close = () => useWorld.getState().open(null);
const cropName = (uid: number) => {
  const c = useWorld.getState().world!.maps.farm.items.find((i) => i.uid === uid)?.plot?.crop;
  return c ? CROPS[c].name.toLowerCase() : 'plot';
};

/* ---------------------------------------------------------- notice board (close-up) */
function NoticeBoard({ atlas }: { atlas: Atlas }) {
  const world = useWorld((s) => s.world)!;
  // Reading the board clears its yellow "!"
  useEffect(() => { const ws = useWorld.getState(); ws.set(markBoardSeen(ws.world!)); }, [world.day, world.quests.length]);
  const s = world.summary;
  return (
    <div className="board-panel pop">
      <div className="pin-col">
        <h3>{s ? `Last night · Day ${s.day}` : 'Your first morning'}</h3>
        {!s ? (
          <p className="dim">Nothing shipped yet. Put crops or eggs in the shipping bin; they sell overnight.</p>
        ) : (
          <>
            {s.sold.length === 0 ? <p className="dim">The shipping bin was empty.</p> : (
              <ul className="sold">
                {s.sold.map((x) => (
                  <li key={x.item}><Icon atlas={atlas} name={itemIcon(x.item)} scale={1} /> {itemName(x.item)} ×{x.qty}<b>+{x.coins}</b></li>
                ))}
              </ul>
            )}
            <div className="total">Total <b>+{s.coins} coins</b></div>
            <p className="dim">{s.rained ? 'It rained overnight. ' : ''}{s.grew} crop{s.grew === 1 ? '' : 's'} grew a stage · {s.ripe} ready to harvest</p>
          </>
        )}
      </div>
      <div className="pin-col">
        <h3>Today’s quests · Day {world.day}</h3>
        <QuestList />
      </div>
      <button className="btn close-x" onClick={close} aria-label="Close">✕</button>
    </div>
  );
}

/** Today's quests: on the notice board and in Menu → Quests. */
export function QuestList() {
  const world = useWorld((s) => s.world)!;
  const next = nextUnlock(world);
  return (
    <>
        <ul className="quests">
          {world.quests.map((q) => {
            const have = questProgress(world, q);
            const done = have >= q.goal;
            return (
              <li key={q.id} className={q.claimed ? 'claimed' : done ? 'done' : ''}>
                <div className="q-title">{q.title}</div>
                <div className="q-detail">{q.detail}</div>
                <div className="q-row">
                  <span className="q-bar"><i style={{ width: `${(have / q.goal) * 100}%` }} /></span>
                  <span className="q-n">{have}/{q.goal}</span>
                  {q.claimed ? <span className="q-n">✓ claimed</span> : (
                    <button className="btn small gold" disabled={!done} onClick={() => useWorld.getState().apply(claimQuest(world, q.id), `+${q.reward} coins!`)}>+{q.reward}</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {next && <div className="q-next">Next unlock at <b>{next.words} words</b> ({world.dictionary.length} now): {next.title}</div>}
    </>
  );
}

/* ---------------------------------------------------------- watering = one review card */
function WaterQuiz({ uid }: { uid: number }) {
  const dictionary = useWorld((s) => s.world!.dictionary);
  const [card, setCard] = useState<{ word: NounItem; options: string[] } | null>(null);
  const [wrong, setWrong] = useState<string[]>([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const now = new Date();
      // Only words from YOUR word book (lessons you've cleared).
      const mine = WORDS.filter((w) => dictionary.includes(w.id));
      const pool = mine.length >= 4 ? mine : WORDS;
      const mems = (await allMemories()).filter((m) => m.skill === 'read' && mine.some((w) => w.id === m.itemId));
      const due = dueQueue(mems, now).map((m) => mine.find((w) => w.id === m.itemId)).filter(Boolean) as NounItem[];
      const fresh = mine.filter((w) => !mems.some((m) => m.itemId === w.id));
      const word = due[0] ?? fresh[Math.floor(Math.random() * fresh.length)] ?? mine[Math.floor(Math.random() * mine.length)]!;
      const others = shuffle(mathRng, pool.filter((w) => w.ru !== word.ru)).slice(0, 3).map((w) => w.ru);
      if (alive) setCard({ word, options: shuffle(mathRng, [word.ru, ...others]) });
    })();
    return () => { alive = false; };
  }, [dictionary]);

  async function pick(ru: string) {
    if (!card || done) return;
    if (ru !== card.word.ru) { setWrong((w) => [...w, ru]); return; }
    setDone(true);
    const now = new Date();
    const firstTry = wrong.length === 0;
    await putMemory(review(await getMemory(card.word.id, 'read', now), firstTry, false, now));
    await logAnswer({ itemId: card.word.id, skill: 'read', correct: firstTry, hinted: false, surface: 'water', at: now.getTime() });
    const ws = useWorld.getState();
    ws.apply(water(ws.world!, uid), firstTry ? 'Молоде́ц! Watered.' : 'Got it. Watered. That word will come back soon.');
    setTimeout(close, 600);
  }

  if (!card) return <div className="px quiz pop">…</div>;
  return (
    <div className="px quiz pop">
      <div className="gl">Water the {cropName(uid)} · say it in Russian</div>
      <div className="q">“{card.word.en}”</div>
      <div className="opts">
        {card.options.map((o) => (
          <button key={o} className={`btn ${wrong.includes(o) ? 'wrong' : ''} ${done && o === card.word.ru ? 'right' : ''}`} disabled={wrong.includes(o) || done} onClick={() => void pick(o)}>{o}</button>
        ))}
      </div>
      {wrong.length > 0 && !done && <div className="gl">Not that one: try again. You water only when it’s right.</div>}
      <button className="btn close-x" onClick={close} aria-label="Close">✕</button>
    </div>
  );
}

/* ---------------------------------------------------------- plant / harvest */
function PlotPanel({ atlas, uid }: { atlas: Atlas; uid: number }) {
  const world = useWorld((s) => s.world)!;
  const it = world.maps.farm.items.find((i) => i.uid === uid);
  const p = it?.plot;
  const seeds = Object.entries(world.inventory).filter(([k, n]) => k.startsWith('seed:') && n > 0);
  if (!p) return null;
  if (p.crop && p.stage >= RIPE) {
    return (
      <div className="px quiz pop">
        <div className="gl">Ripe!</div>
        <div className="q"><Icon atlas={atlas} name={`icon_crop_${p.crop}`} scale={3} /> {CROPS[p.crop].ru}</div>
        <div className="opts">
          <button className="btn gold" onClick={() => { useWorld.getState().apply(harvest(world, uid), `Harvested: ${CROPS[p.crop!].ru}!`); close(); }}>Harvest</button>
        </div>
        <button className="btn close-x" onClick={close} aria-label="Close">✕</button>
      </div>
    );
  }
  return (
    <div className="px quiz pop">
      <div className="gl">Plant a seed</div>
      <div className="opts">
        {seeds.length === 0 && <span className="gl">No seeds. Seeds are sold at Market Street (coming next).</span>}
        {seeds.map(([k, n]) => {
          const id = k.slice(5) as CropId;
          return (
            <button key={k} className="btn" onClick={() => { useWorld.getState().apply(plant(world, uid, id), `Planted ${CROPS[id].ru}. Water it to make it grow.`); close(); }}>
              <Icon atlas={atlas} name={`icon_crop_${id}`} scale={1} /> {CROPS[id].name} ×{n}
            </button>
          );
        })}
      </div>
      <button className="btn close-x" onClick={close} aria-label="Close">✕</button>
    </div>
  );
}

/* ---------------------------------------------------------- shipping bin */
function ShipPanel({ atlas }: { atlas: Atlas }) {
  const world = useWorld((s) => s.world)!;
  const sellable = Object.entries(world.inventory).filter(([k, n]) => n > 0 && priceOf(k) > 0);
  const inBin = Object.entries(world.shipping);
  return (
    <div className="px quiz pop wide">
      <div className="gl">Shipping bin · sells overnight</div>
      <div className="opts">
        {sellable.length === 0 && <span className="gl">Nothing to sell. Harvest crops or collect eggs.</span>}
        {sellable.map(([k, n]) => (
          <button key={k} className="btn" onClick={() => useWorld.getState().apply(ship(world, k, n), `Shipped ${n}.`)}>
            <Icon atlas={atlas} name={itemIcon(k)} scale={1} /> {itemName(k)} ×{n} · {priceOf(k) * n}c
          </button>
        ))}
      </div>
      {inBin.length > 0 && <div className="gl">In the bin: {inBin.map(([k, n]) => `${itemName(k)} ×${n}`).join(', ')}</div>}
      <button className="btn close-x" onClick={close} aria-label="Close">✕</button>
    </div>
  );
}

/* ---------------------------------------------------------- sleep and the next morning */
function SleepPanel() {
  const world = useWorld((s) => s.world)!;
  const dry = world.maps.farm.items.filter((i) => i.plot?.crop && i.plot.stage < RIPE && !i.plot.watered).length;
  return (
    <div className="px quiz pop">
      <div className="q" style={{ fontSize: 24 }}>Go to sleep?</div>
      <div className="gl">Day {world.day} ends. {!wateringUnlocked(world) ? 'Rain will water your crops tonight.' : dry ? `${dry} crop${dry > 1 ? 's' : ''} still need${dry > 1 ? '' : 's'} water and won’t grow tonight.` : 'All your crops are watered.'}</div>
      <div className="opts">
        <button className="btn gold" onClick={() => { const ws = useWorld.getState(); ws.set(sleep(ws.world!)); void ws.saveNow(); ws.open({ kind: 'morning' }); }}>Sleep 😴</button>
        <button className="btn" onClick={close}>Not yet</button>
      </div>
    </div>
  );
}

function MorningPanel({ atlas }: { atlas: Atlas }) {
  const world = useWorld((s) => s.world)!;
  const s = world.summary!;
  const [due, setDue] = useState<number | null>(null);
  useEffect(() => { void allMemories().then((m) => setDue(dueQueue(m, new Date()).length)); }, []);
  const sold = useMemo(() => s.sold, [s]);
  return (
    <div className="px res pop">
      <h2>До́брое у́тро! Day {world.day}</h2>
      <div className="sub">While you slept</div>
      <div className="loot">
        {sold.map((x) => <span key={x.item}><Icon atlas={atlas} name={itemIcon(x.item)} scale={1} /> {itemName(x.item)} ×{x.qty} · +{x.coins}</span>)}
        {sold.length === 0 && <span>Nothing was shipped</span>}
      </div>
      <div className="coins">+{s.coins} coins</div>
      <div className="note">{s.rained ? 'It rained in the night and watered the farm. ' : ''}{s.grew} crop{s.grew === 1 ? '' : 's'} grew · {s.ripe} ripe · {due ?? '…'} review word{due === 1 ? '' : 's'} due today. The notice board has today’s quests.</div>
      <button className="btn gold" onClick={close}>Get up ▶</button>
    </div>
  );
}

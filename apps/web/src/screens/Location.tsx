import { useState } from 'react';
import { draw, type Atlas } from '../art/atlas';
import { Stage } from '../stage/Stage';
import { useGame, type PlaceId } from '../game/store';
import { Icon } from '../ui/bits';

/**
 * Baseline for every village location: its scene art, who lives there, one short A1 greeting
 * (tap to see the English), what you'll do here, and ways back. Each activity replaces its
 * "coming next" card as it's built.
 */
interface Npc {
  id: string;
  name: string;
  role: string;
  ru: string;
  en: string;
  x: number;
}
interface LocationDef {
  title: string;
  ru: string;
  bg: string;
  skill: string;
  activity: string;
  npcs: Npc[];
}

export const LOCATIONS: Partial<Record<PlaceId, LocationDef>> = {
  museum: {
    title: 'Museum of Old Script', ru: 'Музе́й', bg: 'bg_museum', skill: 'Letters → reading fluency',
    activity: 'Glass cases hold cracked tablets. Tap one to study it (trace, listen, recognise) and restore it for the scholar. Every lesson adds a new case.',
    npcs: [{ id: 'historian', name: 'Лев Миха́йлович', role: 'the scholar', ru: 'До́брый день! Помоги́те мне, пожа́луйста.', en: 'Good afternoon! Please help me.', x: 150 }],
  },
  market: {
    title: 'Market Street', ru: 'Ры́нок', bg: 'bg_market', skill: 'Speaking · one topic per shop owner',
    activity: 'Buy clothes, furniture, seeds and animals; sell crops and monster gifts to the trader. Talking to owners raises friendship (6 levels), from picking a reply to free conversation.',
    npcs: [
      { id: 'shop_tailor', name: 'Ва́ся', role: 'tailor', ru: 'Здра́вствуйте! Что вы хоти́те?', en: 'Hello! What would you like?', x: 30 },
      { id: 'shop_furniture', name: 'Сте́па', role: 'carpenter', ru: 'Вот стол. Вот стул.', en: 'Here is a table. Here is a chair.', x: 60 },
      { id: 'shop_seeds', name: 'Ма́ша', role: 'seeds & animals', ru: 'Морко́вь и́ли капу́ста?', en: 'Carrot or cabbage?', x: 90 },
      { id: 'shop_trader', name: 'Ли́са Патрике́евна', role: 'trader', ru: 'Что вы продаёте?', en: 'What are you selling?', x: 120 },
      { id: 'shop_bakery', name: 'Ёжик', role: 'café & bakery', ru: 'Хоти́те чай?', en: 'Would you like some tea?', x: 150 },
      { id: 'shop_pharmacy', name: 'Ага́фья', role: 'pharmacy', ru: 'Что у вас боли́т?', en: 'What hurts?', x: 180 },
    ],
  },
  library: {
    title: 'Library', ru: 'Библиоте́ка', bg: 'bg_library', skill: 'Reading',
    activity: 'Storybooks by level (Ре́пка first) with tap-a-word help, then retell the story in English and answer two questions.',
    npcs: [{ id: 'ambient_elder', name: 'Библиоте́карь', role: 'librarian', ru: 'Здесь мно́го книг.', en: 'There are many books here.', x: 150 }],
  },
  post: {
    title: 'Post Office', ru: 'По́чта', bg: 'bg_post', skill: 'Writing',
    activity: 'Villagers write to you. Reply with postcards, fill in forms, and send letters. Replies raise friendship.',
    npcs: [{ id: 'postmaster', name: 'Гу́ля', role: 'postmaster', ru: 'Приве́т! Вот ва́ше письмо́.', en: 'Hi! Here is your letter.', x: 150 }],
  },
  station: {
    title: 'Train Station', ru: 'Вокза́л', bg: 'bg_station', skill: 'Listening · numbers and times',
    activity: 'Hear the announcement, find the right platform, catch the train. Each line you master unlocks a farther place.',
    npcs: [{ id: 'ambient_commuter', name: 'Пассажи́р', role: 'a passenger', ru: 'Внима́ние! По́езд идёт в го́род.', en: 'Attention! The train is going to town.', x: 140 }],
  },
  beacon: {
    title: 'Hilltop Beacon', ru: 'Мая́к', bg: 'bg_shrine', skill: 'The full ТЭУ mock exam',
    activity: 'Five lamp-posts, one per exam part. Pass a part and its lamp lights; pass the full mock and the beacon at the top shines over the valley.',
    npcs: [{ id: 'ambient_student', name: 'Учени́ца', role: 'a student', ru: 'Пять фонаре́й. Пять экза́менов.', en: 'Five lamps. Five exams.', x: 120 }],
  },
};

export const LOCATION_SPRITES = Object.values(LOCATIONS).flatMap((l) => [
  l!.bg,
  ...l!.npcs.flatMap((n) => [`npc_${n.id}_idle_0`, `npc_${n.id}_idle_1`, `portrait_${n.id}_neutral`, `portrait_${n.id}_happy`]),
]);

export function Location({ atlas }: { atlas: Atlas }) {
  const { destination, openMap, goHome } = useGame();
  const loc = LOCATIONS[destination!]!;
  const [who, setWho] = useState(0);
  const [shown, setShown] = useState(false);
  const npc = loc.npcs[who]!;
  const portrait = atlas.has(`portrait_${npc.id}_${shown ? 'happy' : 'neutral'}`) ? `portrait_${npc.id}_${shown ? 'happy' : 'neutral'}` : null;

  return (
    <Stage
      draw={(ctx, t) => {
        draw(ctx, atlas.get(loc.bg), 0, 0);
        loc.npcs.forEach((n, i) => {
          const name = `npc_${n.id}_idle_${Math.floor(t * 2 + i) % 2}`;
          if (atlas.has(name)) draw(ctx, atlas.get(name), n.x, 70);
        });
      }}
    >
      <div className="loc-title px-wood"><span className="ru">{loc.ru}</span> · {loc.title}</div>
      <button className="btn map-back" onClick={() => openMap()}>◀ Map</button>
      {loc.npcs.length > 1 && (
        <div className="loc-people">
          {loc.npcs.map((n, i) => (
            <button key={n.id} className={`btn small ${i === who ? 'gold' : ''}`} onClick={() => { setWho(i); setShown(false); }}>{n.name}</button>
          ))}
        </div>
      )}
      <div className="loc-talk px pop" key={npc.id}>
        {portrait && <span className="loc-portrait"><Icon atlas={atlas} name={portrait} scale={1} /></span>}
        <div className="loc-lines">
          <div className="loc-name">{npc.name} <span className="dim">· {npc.role}</span></div>
          <button className="loc-ru" onClick={() => setShown(!shown)} aria-expanded={shown}>{npc.ru}</button>
          <div className={`loc-en ${shown ? 'on' : ''}`}>{shown ? npc.en : 'Tap the line to see it in English'}</div>
        </div>
        <div className="loc-next">
          <b>{loc.skill}</b>
          <span>{loc.activity}</span>
          <em>Coming next</em>
        </div>
      </div>
      <button className="btn loc-home" onClick={() => goHome('farm')}>🏠 Home</button>
    </Stage>
  );
}

import { useEffect, useState } from 'react';
import { questProgress } from '@ignoa/engine';
import { draw, type Atlas } from '../art/atlas';
import { Stage } from '../stage/Stage';
import { useGame, type PlaceId } from '../game/store';
import { useWorld } from '../world/store';

export const MAP_SPRITES = [
  'bg_world_map', 'bg_travel_card', 'pin_normal', 'pin_today_0', 'pin_today_1', 'pin_locked', 'pin_here',
  ...['farmhouse', 'farm', 'school', 'cave', 'museum', 'market', 'library', 'post', 'station', 'beacon'].map((p) => `pin_icon_${p}`),
];

export interface Place {
  id: PlaceId;
  name: string;
  ru: string;
  open: boolean;
  /** What you do there. */
  what: string;
  /** Pin position on the map art (art px), from the art pack. */
  pin: string;
}

export const PLACES: Place[] = [
  { id: 'farmhouse', name: 'My Room', ru: 'Моя́ ко́мната', open: true, what: 'Sleep, save the day, decorate.', pin: 'farmhouse' },
  { id: 'farm', name: 'My Farm', ru: 'Моя́ фе́рма', open: true, what: 'Crops, animals, the notice board.', pin: 'farm' },
  { id: 'school', name: 'Schoolhouse', ru: 'Шко́ла', open: true, what: 'Lessons by level, then their cave floor.', pin: 'school' },
  { id: 'cave', name: 'The Cave', ru: 'Пеще́ра', open: false, what: 'Reached through a Schoolhouse lesson.', pin: 'cave' },
  { id: 'museum', name: 'Museum of Old Script', ru: 'Музе́й', open: false, what: 'Letters and reading. Coming soon.', pin: 'museum' },
  { id: 'market', name: 'Market Street', ru: 'Ры́нок', open: false, what: 'Shops and talking to owners. Coming soon.', pin: 'market' },
  { id: 'library', name: 'Library', ru: 'Библиоте́ка', open: false, what: 'Storybooks. Coming soon.', pin: 'library' },
  { id: 'post', name: 'Post Office', ru: 'По́чта', open: false, what: 'Postcards and forms. Coming soon.', pin: 'post' },
  { id: 'station', name: 'Train Station', ru: 'Вокза́л', open: false, what: 'Listening and travel. Coming soon.', pin: 'station' },
  { id: 'beacon', name: 'Hilltop Beacon', ru: 'Мая́к', open: false, what: 'The mock exam. Coming soon.', pin: 'beacon' },
];

type Pins = Record<string, { x: number; y: number }>;
let pinCache: Pins | null = null;
async function loadPins(): Promise<Pins> {
  pinCache ??= ((await (await fetch(`${import.meta.env.BASE_URL}art/sprites.json`)).json()) as { mapPins: Pins }).mapPins;
  return pinCache;
}

/** Places where today's quests still need you: their pins glow. */
export function todayPlaces(): Set<PlaceId> {
  const w = useWorld.getState().world;
  const out = new Set<PlaceId>();
  if (!w) return out;
  for (const q of w.quests) {
    if (q.claimed || questProgress(w, q) >= q.goal) continue;
    if (q.counter === 'lessonCleared') out.add('school');
    else out.add('farm');
  }
  return out;
}

export function MapScreen({ atlas }: { atlas: Atlas }) {
  const { travelTo, closeMap, mapFrom, say, toast } = useGame();
  const [pins, setPins] = useState<Pins | null>(pinCache);
  useEffect(() => { void loadPins().then(setPins); }, []);
  const today = todayPlaces();
  const here: PlaceId = mapFrom === 'levels' ? 'school' : useWorld.getState().map === 'room' ? 'farmhouse' : 'farm';

  return (
    <Stage
      draw={(ctx, t) => {
        draw(ctx, atlas.get('bg_world_map'), 0, 0);
        if (!pins) return;
        for (const p of PLACES) {
          const at = pins[p.pin];
          if (!at) continue;
          const glow = today.has(p.id);
          const pinName = p.id === here ? 'pin_here' : !p.open ? 'pin_locked' : glow ? `pin_today_${Math.floor(t * 2) % 2}` : 'pin_normal';
          const bob = glow && p.open ? (Math.floor(t * 2) % 2) : 0;
          draw(ctx, atlas.get(pinName), at.x, at.y - bob);
          if (atlas.has(`pin_icon_${p.pin}`)) draw(ctx, atlas.get(`pin_icon_${p.pin}`), at.x, at.y - 9 - bob, { alpha: p.open ? 1 : 0.55 });
        }
      }}
    >
      {pins &&
        PLACES.map((p) => {
          const at = pins[p.pin];
          if (!at) return null;
          return (
            <button
              key={p.id}
              className={`pin-hit ${p.open ? '' : 'locked'}`}
              style={{ left: at.x * 4 - 30, top: (at.y - 14) * 4 - 24 }}
              aria-label={`${p.name}${p.open ? '' : ' (coming soon)'}`}
              onClick={() => (p.open ? travelTo(p.id) : say(`${p.name}: ${p.what}`))}
            >
              <span className={`pin-label px ${today.has(p.id) ? 'today' : ''}`}>{p.name}{p.id === here ? ' · you' : ''}</span>
            </button>
          );
        })}
      <div className="map-title px-wood">Ignoa Valley · tap where to go</div>
      <button className="btn map-back" onClick={closeMap}>◀ Back</button>
      {toast && <div className="toast px rise">{toast}</div>}
    </Stage>
  );
}

/** "Next stop" card with a pixel flip, then you set off. */
export function TravelCard({ atlas }: { atlas: Atlas }) {
  const { destination, arrive, openMap } = useGame();
  const place = PLACES.find((p) => p.id === destination)!;
  const w = useWorld((s) => s.world)!;
  const todo = w.quests.filter((q) => !q.claimed && questProgress(w, q) < q.goal && (place.id === 'school' ? q.counter === 'lessonCleared' : place.id === 'farm' && q.counter !== 'lessonCleared'));
  return (
    <Stage draw={(ctx) => { draw(ctx, atlas.get('bg_travel_card'), 0, 0); }}>
      <div className="travel-wrap">
        <div className="travel-card px">
          <div className="tc-kicker">Next stop</div>
          <div className="tc-name"><span className="ru">{place.ru}</span> · {place.name}</div>
          <div className="tc-what">{place.what}</div>
          <div className="tc-today">
            <b>Today here</b>
            {todo.length ? todo.map((q) => <div key={q.id}>• {q.title}</div>) : <div className="dim">Nothing on today’s list. Free time!</div>}
          </div>
          <div className="tc-row">
            <button className="btn" onClick={() => openMap()}>◀ Map</button>
            <button className="btn gold" onClick={arrive}>Set off ▶</button>
          </div>
        </div>
      </div>
    </Stage>
  );
}

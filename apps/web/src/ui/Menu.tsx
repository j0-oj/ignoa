import { useState } from 'react';
import { CATALOG, CROPS, type CropId, type Lesson } from '@ignoa/engine';
import content from '@ignoa/content/build/lessons.json';
import { IN_LESSON, useGame } from '../game/store';
import { useWorld } from '../world/store';
import { QuestList } from '../world/Panels';
import { DROP_NAME } from '../screens/Battle';
import { spriteSrc } from '../art/atlas';

const lessons = content.lessons as unknown as Lesson[];
const WORDS = Object.fromEntries(lessons.flatMap((l) => l.items.map((i) => [i.id, i])));

type Page = 'main' | 'quests' | 'bag' | 'words' | 'settings' | 'leave' | 'newgame';

/**
 * The ☰ Menu: on every screen. Map, Quests, Bag, Word book, Save, Home, Settings.
 * Inside a lesson it offers Resume / Leave instead of Save and travel.
 */
export function Menu() {
  const { screen, openMap, goHome, leaveLesson } = useGame();
  const { menuOpen, setMenu, savedAt, saveNow, world, newGame } = useWorld();
  const [page, setPage] = useState<Page>('main');
  const inLesson = IN_LESSON.includes(screen);
  const close = () => { setMenu(false); setPage('main'); };
  const go = (fn: () => void) => { close(); fn(); };
  const [saved, setSaved] = useState(false);

  if (!world) return null;
  return (
    <>
      <button className={`menu-btn px-dark ${menuOpen ? 'on' : ''}`} onClick={() => (menuOpen ? close() : setMenu(true))} aria-label={inLesson ? 'Pause menu' : 'Menu'}>
        {inLesson ? '⏸' : '☰'}
      </button>
      {menuOpen && (
        <div className="over menu-over" onPointerDown={(e) => e.target === e.currentTarget && close()}>
          <div className="menu-book pop">
            {page === 'main' && (
              <>
                <div className="menu-head">{inLesson ? 'Paused' : 'Menu'} · Day {world.day} · {world.coins} coins · 📖 {world.dictionary.length} words</div>
                <div className="menu-grid">
                  {inLesson ? (
                    <>
                      <button className="menu-tile gold" onClick={close}><Ic n="resume" e="▶" />Resume</button>
                      <button className="menu-tile" onClick={() => setPage('leave')}><Ic n="leave" e="🚪" />{screen === 'school' || screen === 'ready' ? 'Leave class' : 'Leave the cave'}</button>
                    </>
                  ) : (
                    <button className="menu-tile" onClick={() => go(openMap)}><Ic n="map" e="🗺" />Map</button>
                  )}
                  <button className="menu-tile" onClick={() => setPage('quests')}><Ic n="quests" e="📜" />Quests</button>
                  <button className="menu-tile" onClick={() => setPage('bag')}><Ic n="bag" e="🎒" />Bag</button>
                  <button className="menu-tile" onClick={() => setPage('words')}><Ic n="wordbook" e="📖" />Word book</button>
                  {!inLesson && (
                    <>
                      <button className="menu-tile" onClick={() => void saveNow().then(() => { setSaved(true); setTimeout(() => setSaved(false), 1600); })}><Ic n="save" e="💾" />{saved ? 'Saved ✓' : 'Save'}</button>
                      <button className="menu-tile" onClick={() => go(() => goHome('room'))}><Ic n="home" e="🏠" />Go home</button>
                      <button className="menu-tile" onClick={() => setPage('settings')}><Ic n="settings" e="⚙" />Settings</button>
                    </>
                  )}
                </div>
                <div className="menu-foot">
                  {inLesson
                    ? 'No save point inside a lesson. If you leave or close the app, this floor restarts; your coins, items and words are kept.'
                    : savedAt ? `Last saved · Day ${world.day} · ${new Date(savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Sleeping also saves.` : 'Your game saves automatically; Save makes it certain. Sleeping also saves.'}
                </div>
              </>
            )}
            {page === 'quests' && <SubPage title="Quests" back={() => setPage('main')}><QuestList /></SubPage>}
            {page === 'bag' && <SubPage title="Bag" back={() => setPage('main')}><Bag /></SubPage>}
            {page === 'words' && <SubPage title="Word book" back={() => setPage('main')}><WordBook /></SubPage>}
            {page === 'settings' && (
              <SubPage title="Settings" back={() => setPage('main')}>
                <p>Start a brand-new game: Day 1, empty word book, a fresh farm. This deletes your current save on this device.</p>
                <button className="btn" onClick={() => setPage('newgame')}><Ic n="newgame" e="" /> Start a new game…</button>
              </SubPage>
            )}
            {page === 'newgame' && (
              <SubPage title="Start a new game?" back={() => setPage('settings')}>
                <p>This deletes your save on this device: farm, room, coins and word book. It can’t be undone.</p>
                <div className="menu-row">
                  <button className="btn" onClick={() => setPage('settings')}>Keep my game</button>
                  <button className="btn danger" onClick={() => void newGame().then(() => { close(); goHome('room'); })}>Delete and start over</button>
                </div>
              </SubPage>
            )}
            {page === 'leave' && (
              <SubPage title={screen === 'school' || screen === 'ready' ? 'Leave class?' : 'Leave the cave?'} back={() => setPage('main')}>
                <p>You’ll go back to the Schoolhouse level board. This floor starts over next time; your coins, items and words are kept.</p>
                <div className="menu-row">
                  <button className="btn" onClick={() => setPage('main')}>Stay</button>
                  <button className="btn gold" onClick={() => go(leaveLesson)}>Leave ▶</button>
                </div>
              </SubPage>
            )}
            <button className="btn close-x" onClick={close} aria-label="Close menu">✕</button>
          </div>
        </div>
      )}
    </>
  );
}

function SubPage({ title, back, children }: { title: string; back: () => void; children: React.ReactNode }) {
  return (
    <div className="menu-sub">
      <div className="menu-head"><button className="btn small" onClick={back}>◀</button> {title}</div>
      <div className="menu-body">{children}</div>
    </div>
  );
}

function Bag() {
  const w = useWorld((s) => s.world)!;
  const groups: Record<string, Array<[string, number]>> = { Seeds: [], Harvest: [], 'Monster gifts': [], Furniture: [] };
  for (const [k, n] of Object.entries(w.inventory)) {
    if (n <= 0) continue;
    if (k.startsWith('seed:')) groups.Seeds!.push([`${CROPS[k.slice(5) as CropId].name} seeds`, n]);
    else if (k.startsWith('crop:')) groups.Harvest!.push([`${CROPS[k.slice(5) as CropId].name} · ${CROPS[k.slice(5) as CropId].ru}`, n]);
    else if (k === 'egg') groups.Harvest!.push(['Eggs · я́йца', n]);
    else if (k.startsWith('drop:')) groups['Monster gifts']!.push([DROP_NAME[k.slice(5) as keyof typeof DROP_NAME] ?? k.slice(5), n]);
    else if (k.startsWith('furniture:')) groups.Furniture!.push([CATALOG[k.slice(10)]?.name ?? k, n]);
  }
  return (
    <div className="bag-list">
      {Object.entries(groups).map(([g, items]) => (
        <div key={g}>
          <h4>{g}</h4>
          {items.length ? items.map(([name, n]) => <div key={name} className="bag-row"><span>{name}</span><b>×{n}</b></div>) : <div className="dim">—</div>}
        </div>
      ))}
    </div>
  );
}

function WordBook() {
  const w = useWorld((s) => s.world)!;
  if (!w.dictionary.length) return <p>Your word book is empty. Clear a lesson’s cave floor at the Schoolhouse and its words are written in here.</p>;
  return (
    <div className="words">
      {w.dictionary.map((id) => {
        const it = WORDS[id];
        return it ? <div key={id} className="word"><b className="ru">{it.ru}</b><span>{it.en}</span></div> : null;
      })}
    </div>
  );
}

/** Pixel menu icon from the art pack, emoji if the sprite is missing. */
function Ic({ n, e }: { n: string; e: string }) {
  const src = spriteSrc(`icon_menu_${n}`);
  return <i>{src ? <img className="px-icon" src={src} alt="" width={32} height={32} /> : e}</i>;
}

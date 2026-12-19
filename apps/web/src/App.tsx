import { useRef, useEffect, useLayoutEffect, useState, type RefObject } from "react";
import { loadAtlas, type Atlas } from './art/atlas';
import { useGame } from './game/store';
import { School, SCHOOL_SPRITES } from './screens/School';
import { Cave, CAVE_SPRITES } from './screens/Cave';
import { Battle, BATTLE_SPRITES } from './screens/Battle';
import { Results } from './screens/Results';
import { TopDown } from './world/TopDown';
import { WORLD_SPRITES } from './world/render';
import { useWorld } from './world/store';
import { MAP_SPRITES, MapScreen, TravelCard } from './screens/MapScreen';
import { Levels } from './screens/Levels';
import { Menu } from './ui/Menu';
import { LOCATION_SPRITES, Location } from './screens/Location';

/** Scale the 840×392 landscape frame to fit the screen, keeping whole-pixel sharpness where possible. */
/** Fits inside the viewport's content box, which is already inset by the notch / home-bar safe areas. */
function useFit(ref: RefObject<HTMLDivElement | null>) {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fit = () => {
      const cs = getComputedStyle(el);
      const w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const h = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      setScale(Math.max(0.3, Math.min(w / 840, h / 392)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener('orientationchange', fit);
    return () => { ro.disconnect(); window.removeEventListener('orientationchange', fit); };
  }, [ref]);
  return scale;
}

export function App() {
  const vp = useRef<HTMLDivElement>(null);
  const scale = useFit(vp);
  const [atlas, setAtlas] = useState<Atlas | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { screen, wiping, battleIndex } = useGame();
  const world = useWorld((s) => s.world);
  const mapId = useWorld((s) => s.map);

  useEffect(() => {
    void useWorld.getState().boot();
    loadAtlas([...SCHOOL_SPRITES, ...CAVE_SPRITES, ...BATTLE_SPRITES, ...WORLD_SPRITES, ...MAP_SPRITES, ...LOCATION_SPRITES])
      .then((a) => {
        if (a.placeholders.length) console.info('Using placeholder art for:', a.placeholders.join(', '));
        setAtlas(a);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <div className="viewport" ref={vp}>
      <div className="frame" style={{ transform: `scale(${scale})` }}>
        {!atlas || !world ? (
          <div className="loading">{error ?? 'Lighting the lantern…'}</div>
        ) : screen === 'world' ? (
          <TopDown key={mapId} atlas={atlas} mapId={mapId} />
        ) : screen === 'map' ? (
          <MapScreen atlas={atlas} />
        ) : screen === 'travel' ? (
          <TravelCard atlas={atlas} />
        ) : screen === 'levels' ? (
          <Levels atlas={atlas} />
        ) : screen === 'place' ? (
          <Location key={useGame.getState().destination} atlas={atlas} />
        ) : screen === 'school' || screen === 'ready' ? (
          <School atlas={atlas} />
        ) : screen === 'cave' ? (
          <Cave atlas={atlas} />
        ) : screen === 'battle' ? (
          <Battle key={battleIndex} atlas={atlas} />
        ) : (
          <Results atlas={atlas} />
        )}
        {atlas && world && <Menu />}
        <div className={`wipe ${wiping ? 'on' : ''}`} aria-hidden="true">
          <i /><i /><i /><i /><i /><i />
        </div>
      </div>
      <div className="rotate">
        <b>↻</b>
        Turn your phone sideways to play Ignoa.
      </div>
    </div>
  );
}

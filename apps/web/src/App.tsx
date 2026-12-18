import { useEffect, useLayoutEffect, useState } from 'react';
import { loadAtlas, type Atlas } from './art/atlas';
import { useGame } from './game/store';
import { School, SCHOOL_SPRITES } from './screens/School';
import { Cave, CAVE_SPRITES } from './screens/Cave';
import { Battle, BATTLE_SPRITES } from './screens/Battle';
import { Results } from './screens/Results';

/** Scale the 840×392 landscape frame to fit the screen, keeping whole-pixel sharpness where possible. */
function useFit() {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const fit = () => setScale(Math.max(0.3, Math.min(window.innerWidth / 840, window.innerHeight / 392)));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return scale;
}

export function App() {
  const scale = useFit();
  const [atlas, setAtlas] = useState<Atlas | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { screen, wiping, battleIndex } = useGame();

  useEffect(() => {
    loadAtlas([...SCHOOL_SPRITES, ...CAVE_SPRITES, ...BATTLE_SPRITES])
      .then((a) => {
        if (a.placeholders.length) console.info('Using placeholder art for:', a.placeholders.join(', '));
        setAtlas(a);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <div className="viewport">
      <div className="frame" style={{ transform: `scale(${scale})` }}>
        {!atlas ? (
          <div className="loading">{error ?? 'Lighting the lantern…'}</div>
        ) : screen === 'school' || screen === 'ready' ? (
          <School atlas={atlas} />
        ) : screen === 'cave' ? (
          <Cave atlas={atlas} />
        ) : screen === 'battle' ? (
          <Battle key={battleIndex} atlas={atlas} />
        ) : (
          <Results atlas={atlas} />
        )}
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

import { CATALOG, PLACE_ERROR_TEXT, canPlace, getDef, type MapId, type Tile } from '@ignoa/engine';
import type { Atlas } from '../art/atlas';
import { Icon } from '../ui/bits';
import { useWorld } from './store';

/**
 * Decorate mode (both maps). Tap a thing to pick it up, tap where it should go, then Place.
 * Keyboard: arrows nudge, Enter places, Esc cancels, Backspace puts it in the bag.
 */
export function DecorPanel(props: {
  atlas: Atlas;
  mapId: MapId;
  onPlace: () => void;
  onStore: () => void;
  ghostFor: (defId: string, tile: Tile) => { x: number; y: number };
  camTile: () => Tile;
}) {
  const { world, decor, setDecor } = useWorld();
  const { atlas, mapId } = props;
  const lay = world!.maps[mapId];
  const bag = Object.entries(world!.inventory)
    .filter(([k, n]) => k.startsWith('furniture:') && n > 0)
    .map(([k, n]) => ({ defId: k.slice('furniture:'.length), n }))
    .filter(({ defId }) => CATALOG[defId]?.maps.includes(mapId));
  const sel = decor.sel;
  const err = sel && decor.ghost ? canPlace(lay, sel.defId, decor.ghost.x, decor.ghost.y, sel.from === 'map' ? sel.uid : undefined) : null;
  const nudge = (dx: number, dy: number) => decor.ghost && setDecor({ ghost: { x: decor.ghost.x + dx, y: decor.ghost.y + dy } });

  return (
    <div className="decor px-dark rise">
      {sel ? (
        <>
          <div className="decor-sel">
            <Icon atlas={atlas} name={getDef(sel.defId).sprite} scale={1} />
            <div>
              <b>{getDef(sel.defId).name}</b> <span className="ru">{getDef(sel.defId).ru}</span>
              <div className={`decor-msg ${err ? 'bad' : 'good'}`}>{err ? PLACE_ERROR_TEXT[err] : 'Fits here. Tap Place.'}</div>
            </div>
          </div>
          <div className="nudge">
            <button className="btn small" onClick={() => nudge(-1, 0)} aria-label="Left">◀</button>
            <button className="btn small" onClick={() => nudge(0, -1)} aria-label="Up">▲</button>
            <button className="btn small" onClick={() => nudge(0, 1)} aria-label="Down">▼</button>
            <button className="btn small" onClick={() => nudge(1, 0)} aria-label="Right">▶</button>
          </div>
          <button className="btn gold" disabled={!!err} onClick={props.onPlace}>Place</button>
          {sel.from === 'map' && <button className="btn" onClick={props.onStore}>Put in bag</button>}
          <button className="btn" onClick={() => setDecor({ sel: null, ghost: null })}>Cancel</button>
        </>
      ) : (
        <>
          <span className="decor-help">Tap something to move it, or place from your bag:</span>
          <div className="bag">
            {bag.length === 0 && <span className="decor-help">Bag is empty</span>}
            {bag.map(({ defId, n }) => (
              <button key={defId} className="btn bag-item" onClick={() => setDecor({ sel: { from: 'bag', defId }, ghost: props.ghostFor(defId, props.camTile()) })}>
                <Icon atlas={atlas} name={getDef(defId).sprite} scale={1} /> {getDef(defId).name} ×{n}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

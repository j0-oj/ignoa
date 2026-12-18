import { useCallback, useEffect, useMemo, useRef, type PointerEvent as RPointerEvent } from 'react';
import {
  MAPS, RIPE, UNLOCKS, WATERING_UNLOCK_WORDS, boardHasNews, canPlace, collectEggs, getDef, isUnlocked, itemAt, moveItem, placeFromBag, plotLocked,
  storeItem, accessTiles, walkBlocker, wateringUnlocked,
  type Interaction, type MapId, type Placed, type Tile, type World,
} from '@ignoa/engine';
import { draw, type Atlas } from '../art/atlas';
import { Stage } from '../stage/Stage';
import { useGame } from '../game/store';
import { buildFarmBase, buildRoomBase, drawGhostTiles, drawItem, itemDrawables, T, type Drawable } from './render';
import { lockedText, useWorld } from './store';
import { DecorPanel } from './DecorPanel';
import { Panels } from './Panels';
import { Minimap } from './Minimap';
import { GridWalker, isDirKey, type Dir } from './gridWalker';

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const VIEW_W = 210;
const VIEW_H = 98;

const PROMPT: Record<Interaction, string> = {
  sleep: 'Sleep',
  mirror: 'Look in the mirror',
  board: 'Read the notice board',
  ship: 'Open the shipping bin',
  nest: 'Collect eggs',
  cow: 'Visit the cow',
  plot: 'Tend the plot',
  well: 'Look into the well',
};

const unlockWords = (id: (typeof UNLOCKS)[number]['id']) => UNLOCKS.find((u) => u.id === id)!.words;
const lockedFeature = (w: World, it: Placed): string | null => {
  if (it.defId === 'coop' && !isUnlocked(w, 'coop')) return `🔒 The coop opens at ${unlockWords('coop')} words (you have ${w.dictionary.length}).`;
  if (it.defId === 'barn' && !isUnlocked(w, 'cow')) return `🔒 The cow comes at ${unlockWords('cow')} words (you have ${w.dictionary.length}).`;
  if (it.defId === 'plot' && plotLocked(w, it.uid)) return `🔒 This plot opens when your field grows: ${UNLOCKS.find((u) => (u.plots ?? 0) > 5 && w.dictionary.length < u.words)?.words ?? '—'} words (you have ${w.dictionary.length}).`;
  return null;
};

export function TopDown({ atlas, mapId }: { atlas: Atlas; mapId: MapId }) {
  const map = MAPS[mapId];
  const { world, decorating, decor, overlay, toast, arrive } = useWorld();
  const layout = world!.maps[mapId];
  const base = useMemo(() => (mapId === 'room' ? buildRoomBase(map, atlas) : buildFarmBase(map, atlas)), [mapId, map, atlas]);
  const keys = useRef(new Set<string>());
  const me = useRef<GridWalker>(spawn());
  const hitRef = useRef<HTMLDivElement>(null);
  const cam = useRef({ x: 0, y: 0 });
  const clock = useRef(0);
  /** Огонёк trails the farmer on a soft spring (no 24px jump when the farmer turns). */
  const buddy = useRef({ x: me.current.x - 12, y: me.current.y - 4, vx: 0, vy: 0 });

  function spawn(): GridWalker {
    let t: Tile = arrive ?? map.spawn;
    let dir: Dir = 'down';
    if (!arrive && mapId === 'room') {
      const bed = layout.items.find((i) => i.defId === 'bed');
      const spots = bed ? accessTiles(bed, walkBlocker(layout, map)) : [];
      // wake up just below the bed if there's room, else beside it
      const spot = spots.find((sp) => bed && sp.y === bed.y + getDef(bed.defId).h) ?? spots[0];
      if (spot) t = spot;
    }
    if (arrive && mapId === 'room') dir = 'up';
    return new GridWalker(t, dir);
  }

  const blockedNow = () => walkBlocker(useWorld.getState().world!.maps[mapId], map);

  /* ------------------------------------------------ interacting */
  function use(it: Placed) {
    const ws = useWorld.getState();
    const w = ws.world!;
    const lock = lockedFeature(w, it);
    if (lock) return ws.say(lock);
    switch (getDef(it.defId).interact) {
      case 'sleep': return ws.open({ kind: 'sleep' });
      case 'board': return ws.open({ kind: 'board' });
      case 'ship': return ws.open({ kind: 'ship' });
      case 'mirror': return ws.say('The wardrobe mirror: choosing N1 / N2 / N3 and your skin tone arrives with the farmer art.');
      case 'well': return ws.say('Cool water. (Your watering can never runs dry.)');
      case 'cow': return ws.say('Му-у! “Feed the cow” comes next: she asks for a crop in Russian.');
      case 'nest': return ws.apply(collectEggs(w), 'You collect 2 eggs (я́йца)!') || undefined;
      case 'plot': {
        const p = it.plot;
        if (!p?.crop || p.stage >= RIPE) return ws.open({ kind: 'plant', uid: it.uid });
        if (!wateringUnlocked(w)) return ws.say(lockedText(w.dictionary.length));
        if (p.watered) return ws.say('Already watered today. It’ll grow overnight.');
        return ws.open({ kind: 'water', uid: it.uid });
      }
    }
  }

  /** What E / Space uses: the thing you're facing, else something you're standing at. */
  function nearby(): Placed | null {
    const lay = useWorld.getState().world!.maps[mapId];
    const p = me.current;
    const f = p.facing();
    const ahead = itemAt(lay, f.x, f.y, ['floor', 'rug']);
    if (ahead && getDef(ahead.defId).interact) return ahead;
    const under = itemAt(lay, p.tile.x, p.tile.y, ['rug']);
    if (under && getDef(under.defId).interact) return under;
    const blocked = walkBlocker(lay, map);
    return lay.items.find((it) => getDef(it.defId).interact && accessTiles(it, blocked).some((t) => t.x === p.tile.x && t.y === p.tile.y)) ?? null;
  }

  function walkTo(target: Tile, item: Placed | null = null) {
    const blocked = blockedNow();
    const p = me.current;
    let goal = target;
    let face: Tile | undefined;
    if (item) {
      const d = getDef(item.defId);
      const spots = accessTiles(item, blocked);
      if (!spots.length) return useWorld.getState().say('You can’t reach that.');
      goal = spots.reduce((a, b) => (Math.abs(a.x - p.tile.x) + Math.abs(a.y - p.tile.y) <= Math.abs(b.x - p.tile.x) + Math.abs(b.y - p.tile.y) ? a : b));
      if (d.solid) face = { x: Math.min(Math.max(goal.x, item.x), item.x + d.w - 1), y: Math.min(Math.max(goal.y, item.y), item.y + d.h - 1) };
    }
    p.walkTo(goal, blocked, map.w, map.h, clock.current, item ? () => use(item) : undefined, face);
  }

  /* ------------------------------------------------ decorating */
  function tryPlace() {
    const ws = useWorld.getState();
    const { sel, ghost } = ws.decor;
    if (!sel || !ghost) return;
    const r = sel.from === 'map' ? moveItem(ws.world!, mapId, sel.uid, ghost.x, ghost.y) : placeFromBag(ws.world!, mapId, sel.defId, ghost.x, ghost.y);
    if (ws.apply(r, 'Placed!')) ws.setDecor({ sel: null, ghost: null });
  }
  function tryStore() {
    const ws = useWorld.getState();
    const sel = ws.decor.sel;
    if (sel?.from !== 'map') return;
    if (ws.apply(storeItem(ws.world!, mapId, sel.uid), 'Put in your bag.')) ws.setDecor({ sel: null, ghost: null });
  }
  const ghostFor = (defId: string, tile: Tile) => {
    const d = getDef(defId);
    return { x: tile.x - Math.floor((d.w - 1) / 2), y: tile.y - (d.h - 1) };
  };

  /* ------------------------------------------------ input */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey) return;
      const ws = useWorld.getState();
      if (ws.overlay || ws.menuOpen) return;
      const k = e.key.toLowerCase();
      if (ws.decorating) {
        const g = ws.decor.ghost;
        const step: Record<string, [number, number]> = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
        if (g && step[k]) { e.preventDefault(); ws.setDecor({ ghost: { x: g.x + step[k][0], y: g.y + step[k][1] } }); }
        if (k === 'enter' || k === ' ') { e.preventDefault(); tryPlace(); }
        if (k === 'escape') ws.setDecor({ sel: null, ghost: null });
        if (k === 'backspace' || k === 'delete') tryStore();
        return;
      }
      if (isDirKey(k)) { e.preventDefault(); keys.current.add(k); }
      if (k === 'e' || k === ' ') {
        e.preventDefault();
        const it = nearby();
        if (it) use(it);
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [mapId]); // eslint-disable-line react-hooks/exhaustive-deps

  function onTap(e: RPointerEvent<HTMLDivElement>) {
    const r = hitRef.current!.getBoundingClientRect();
    const ax = ((e.clientX - r.left) / r.width) * VIEW_W + cam.current.x;
    const ay = ((e.clientY - r.top) / r.height) * VIEW_H + cam.current.y;
    handleTile({ x: Math.floor(ax / T), y: Math.floor(ay / T) });
  }

  function handleTile(tile: Tile) {
    const ws = useWorld.getState();
    const lay = ws.world!.maps[mapId];
    if (ws.decorating) {
      const sel = ws.decor.sel;
      if (!sel) {
        const it = itemAt(lay, tile.x, tile.y);
        if (it) ws.setDecor({ sel: { from: 'map', uid: it.uid, defId: it.defId }, ghost: { x: it.x, y: it.y } });
        return;
      }
      ws.setDecor({ ghost: ghostFor(sel.defId, tile) });
      return;
    }
    const it = itemAt(lay, tile.x, tile.y, ['floor', 'rug', 'wall']);
    if (it && getDef(it.defId).interact) walkTo(tile, it);
    else if (!me.current.walkTo(tile, blockedNow(), map.w, map.h, clock.current)) {
      // tapped something solid with nothing to use: walk next to it instead
      const blocked = blockedNow();
      const near = [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([dx, dy]) => ({ x: tile.x + dx!, y: tile.y + dy! })).find((t) => !blocked(t.x, t.y));
      if (near) me.current.walkTo(near, blocked, map.w, map.h, clock.current);
    }
  }

  /* ------------------------------------------------ frame */
  const drawFrame = (ctx: CanvasRenderingContext2D, t: number, dt: number) => {
    clock.current = t;
    const ws = useWorld.getState();
    const w = ws.world!;
    const lay = w.maps[mapId];
    const blocked = walkBlocker(lay, map);
    const p = me.current;
    if (!ws.overlay && !ws.decorating && !ws.menuOpen) {
      const entered = p.update(dt, keys.current, t, blocked);
      if (entered) {
        const warp = map.warps.find((wp) => wp.x === entered.x && wp.y === entered.y);
        if (warp) {
          keys.current.clear();
          p.stop();
          if (warp.to === 'village') useGame.getState().openMap();
          else ws.goTo(warp.to, warp.arrive);
        }
      }
    }

    // camera locked on the farmer (whole pixels: no shimmer); centred when the map is smaller than the view
    const mw = map.w * T, mh = map.h * T;
    cam.current.x = mw <= VIEW_W ? -(VIEW_W - mw) / 2 : Math.max(0, Math.min(mw - VIEW_W, Math.round(p.x - VIEW_W / 2)));
    cam.current.y = mh <= VIEW_H ? -(VIEW_H - mh) / 2 : Math.max(0, Math.min(mh - VIEW_H, Math.round(p.y - VIEW_H / 2)));
    ctx.fillStyle = '#1d1622';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(-Math.round(cam.current.x), -Math.round(cam.current.y));
    ctx.drawImage(base, 0, 0);
    const hidden = ws.decorating && ws.decor.sel?.from === 'map' ? ws.decor.sel.uid : undefined;
    const lockedPlots = new Set(lay.items.filter((i) => i.defId === 'plot' && plotLocked(w, i.uid)).map((i) => i.uid));
    const lockedItems = new Set<string>([...(isUnlocked(w, 'coop') ? [] : ['coop']), ...(isUnlocked(w, 'cow') ? [] : ['barn'])]);
    const { under, sorted } = itemDrawables(lay, atlas, t, { eggsReady: w.eggsReady, hidden, lockedPlots, lockedItems, boardNews: boardHasNews(w) });
    under.forEach((d) => d.draw(ctx));
    if (!ws.decorating) p.drawMarker(ctx, t);
    const all: Drawable[] = [...sorted];
    all.push({ y: p.y + 6, draw: (c) => drawFarmer(c, atlas, p) });
    const b = buddy.current;
    const bx = p.x + (p.dir === 'left' ? 12 : p.dir === 'right' ? -12 : -11), by = p.y - 4 + (p.dir === 'up' ? 6 : 0);
    if (reduceMotion()) { b.x = bx; b.y = by; } else {
      b.vx += ((bx - b.x) * 40 - b.vx * 11) * dt; b.vy += ((by - b.y) * 40 - b.vy * 11) * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    all.push({ y: b.y + 11, draw: (c) => draw(c, atlas.get(`ogonek_float_${Math.floor(t * 6) % 4}`), Math.round(b.x), Math.round(b.y + Math.sin(t * 3) * 2)) });
    if (mapId === 'farm') all.push(...animals(lay, t, atlas, lockedItems));
    all.sort((a, b) => a.y - b.y).forEach((d) => d.draw(ctx));
    if (ws.decorating) {
      ctx.strokeStyle = 'rgba(244,234,213,.12)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= map.w; x++) { ctx.beginPath(); ctx.moveTo(x * T + 0.5, 0); ctx.lineTo(x * T + 0.5, mh); ctx.stroke(); }
      for (let y = 0; y <= map.h; y++) { ctx.beginPath(); ctx.moveTo(0, y * T + 0.5); ctx.lineTo(mw, y * T + 0.5); ctx.stroke(); }
      const { sel, ghost } = ws.decor;
      if (sel && ghost) {
        const d = getDef(sel.defId);
        const err = canPlace(lay, sel.defId, ghost.x, ghost.y, sel.from === 'map' ? sel.uid : undefined);
        drawGhostTiles(ctx, ghost.x, ghost.y, d.w, d.h, !err);
        const plot = sel.from === 'map' ? lay.items.find((i) => i.uid === sel.uid)?.plot : undefined;
        drawItem(ctx, atlas, { defId: sel.defId, x: ghost.x, y: ghost.y, plot }, t, false, err ? 0.5 : 0.85);
      }
    }
    ctx.restore();
  };

  if (import.meta.env.DEV) Object.assign(window, { __tapTile: handleTile, __world: useWorld, __me: me });

  const getMe = useCallback(() => me.current.tile, []);
  const near = !decorating && !overlay ? nearby() : null;
  const sel = decor.sel;
  const lockMsg = near ? lockedFeature(world!, near) : null;

  return (
    <Stage draw={drawFrame}>
      <div ref={hitRef} className="hit" onPointerDown={onTap} />
      <div className="hud px-dark">
        Day {world!.day} · <b style={{ color: 'var(--gold)' }}>{world!.coins}</b> coins · 📖 {world!.dictionary.length} word{world!.dictionary.length === 1 ? '' : 's'}
        <span style={{ opacity: 0.7, marginLeft: 6 }}>{mapId === 'room' ? 'My Room · Моя́ ко́мната' : 'My Farm · Моя́ фе́рма'}</span>
      </div>
      <button className={`btn decor-toggle ${decorating ? 'gold' : ''}`} onClick={() => useWorld.getState().setDecorating(!decorating)}>
        {decorating ? '✓ Done' : '✎ Decorate'}
      </button>
      {mapId === 'farm' && !decorating && <Minimap world={world!} getMe={getMe} onWalk={(t) => handleTile(t)} />}
      {decorating ? (
        <DecorPanel atlas={atlas} mapId={mapId} onPlace={tryPlace} onStore={tryStore} ghostFor={ghostFor} camTile={() => me.current.tile} />
      ) : (
        near && (
          <button className={`btn gold prompt ${lockMsg || (near.plot?.crop && near.plot.stage < RIPE && !wateringUnlocked(world!)) ? 'locked' : ''}`} onClick={() => use(near)}>
            {lockMsg ? `🔒 ${getDef(near.defId).name}` : near.defId === 'coop' && !world!.eggsReady ? 'Coop · no eggs until tomorrow' : PROMPT[getDef(near.defId).interact!]}
            {near.plot && !lockMsg ? ` · ${plotLabel(near, wateringUnlocked(world!))}` : ''} <span className="key">E</span>
          </button>
        )
      )}
      {!decorating && !near && !sel && (
        <div className="hint-line">{mapId === 'room' ? 'Tap a tile to walk · the door leads out to the farm' : 'Tap a tile to walk · the gate on the right opens the map'}</div>
      )}
      <Panels atlas={atlas} />
      {toast && <div className="toast px rise">{toast}</div>}
    </Stage>
  );
}

/** Walk frames from the art pack (2 per tile, so the feet alternate tile to tile); idles when still; stand-in as fallback. */
function drawFarmer(c: CanvasRenderingContext2D, atlas: Atlas, p: GridWalker) {
  const x = Math.round(p.x + p.bumpX), y = Math.round(p.y + p.bumpY);
  const frame = Math.floor(p.walked / (T / atlas.farmerWalk.framesPerTile)) % 4;
  const walkName = `farmer_n1_walk_${p.dir}_${frame}`, idleName = `farmer_n1_idle_${p.dir}`;
  c.fillStyle = 'rgba(43,29,42,.28)';
  const step = p.moving ? Math.floor(p.walked / 8) % 2 : 0;
  c.fillRect(x - (step ? 4 : 5), y + 7, step ? 8 : 10, 2);
  if (p.moving && atlas.has(walkName)) return draw(c, atlas.get(walkName), x, y + 8);
  if (!p.moving && atlas.has(idleName)) return draw(c, atlas.get(idleName), x, y + 8);
  draw(c, atlas.get('farmer_standin'), x, y + 8 - step, { flip: p.dir === 'left' });
}

function plotLabel(it: Placed, canWater: boolean) {
  const p = it.plot!;
  if (!p.crop) return 'empty: plant';
  if (p.stage >= RIPE) return 'ripe: harvest';
  if (!canWater) return `🔒 watering needs ${WATERING_UNLOCK_WORDS} words · rain waters it`;
  return p.watered ? 'watered' : 'needs water';
}

/* Chickens near the coop and the cow by the barn, once they've joined the farm. */
function animals(lay: { items: Placed[] }, t: number, atlas: Atlas, locked: Set<string>): Drawable[] {
  const out: Drawable[] = [];
  const coop = lay.items.find((i) => i.defId === 'coop');
  if (coop && !locked.has('coop')) {
    [0, 1].forEach((k) => {
      const x = (coop.x + 2.5) * T + Math.sin(t * 0.6 + k * 2) * 14;
      const y = (coop.y + 2.6) * T + Math.cos(t * 0.5 + k) * 5;
      const s = atlas.get(`npc_chicken${k ? '_brown' : ''}_idle_${Math.floor(t * 2 + k) % 2}`);
      out.push({ y, draw: (c) => draw(c, s, x, y, { flip: Math.cos(t * 0.6 + k * 2) < 0 }) });
    });
  }
  const barn = lay.items.find((i) => i.defId === 'barn');
  if (barn && !locked.has('barn')) {
    const x = (barn.x - 0.8) * T + Math.sin(t * 0.3) * 6, y = (barn.y + 2) * T;
    out.push({ y, draw: (c) => draw(c, atlas.get(`npc_cow_idle_${Math.floor(t * 1.5) % 2}`), x, y, { flip: Math.cos(t * 0.3) > 0 }) });
  }
  return out;
}

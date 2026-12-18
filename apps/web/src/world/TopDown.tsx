import { useEffect, useMemo, useRef, type PointerEvent as RPointerEvent } from 'react';
import {
  MAPS, RIPE, WATERING_UNLOCK_WORDS, wateringUnlocked, canPlace, collectEggs, findPath, getDef, itemAt, moveItem, placeFromBag, storeItem, tilesOf, accessTiles, walkBlocker,
  type Interaction, type MapId, type Placed, type Tile,
} from '@ignoa/engine';
import { draw, type Atlas } from '../art/atlas';
import { Stage } from '../stage/Stage';
import { useGame } from '../game/store';
import { buildFarmBase, buildRoomBase, drawGhostTiles, drawItem, itemDrawables, T, type Drawable } from './render';
import { lockedText, useWorld } from './store';
import { DecorPanel } from './DecorPanel';
import { Panels } from './Panels';

const VIEW_W = 210;
const VIEW_H = 98;
const SPEED = 64; // art px per second

interface Walker {
  x: number; // feet, art px
  y: number;
  dir: 'up' | 'down' | 'left' | 'right';
  moving: boolean;
  path: Tile[];
  /** Use this item when the path ends. */
  then: Placed | null;
  lastTile: string;
}

const tileOf = (p: { x: number; y: number }): Tile => ({ x: Math.floor(p.x / T), y: Math.floor(p.y / T) });
const center = (t: Tile) => ({ x: t.x * T + 8, y: t.y * T + 10 });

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

export function TopDown({ atlas, mapId }: { atlas: Atlas; mapId: MapId }) {
  const map = MAPS[mapId];
  const { world, decorating, decor, overlay, toast, arrive } = useWorld();
  const layout = world!.maps[mapId];
  const base = useMemo(() => (mapId === 'room' ? buildRoomBase(map) : buildFarmBase(map, atlas)), [mapId, map, atlas]);
  const keys = useRef(new Set<string>());
  const me = useRef<Walker>(spawn());
  const hitRef = useRef<HTMLDivElement>(null);
  const cam = useRef({ x: 0, y: 0 });

  function spawn(): Walker {
    let t: Tile = arrive ?? map.spawn;
    if (!arrive && mapId === 'room') {
      // wake up beside the bed
      const bed = layout.items.find((i) => i.defId === 'bed');
      const spot = bed && accessTiles(bed, walkBlocker(layout, map))[0];
      if (spot) t = spot;
    }
    const c = center(t);
    return { ...c, dir: 'down', moving: false, path: [], then: null, lastTile: `${t.x},${t.y}` };
  }

  /* ------------------------------------------------ interacting */
  function use(it: Placed) {
    const ws = useWorld.getState();
    const w = ws.world!;
    const d = getDef(it.defId);
    switch (d.interact) {
      case 'sleep': return ws.open({ kind: 'sleep' });
      case 'board': return ws.open({ kind: 'board' });
      case 'ship': return ws.open({ kind: 'ship' });
      case 'mirror': return ws.say('The wardrobe mirror: choosing N1 / N2 / N3 and your skin tone arrives with the farmer art.');
      case 'well': return ws.say('Cool water. (Your watering can never runs dry.)');
      case 'cow': return ws.say('Му-у! “Feed the cow” comes next: she asks for a crop in Russian.');
      case 'nest': return ws.apply(collectEggs(w), 'You collect 2 eggs (я́йца)!') || undefined;
      case 'plot': {
        const p = it.plot;
        if (!p?.crop) return ws.open({ kind: 'plant', uid: it.uid });
        if (p.stage >= RIPE) return ws.open({ kind: 'plant', uid: it.uid });
        if (!wateringUnlocked(w)) return ws.say(lockedText(w.dictionary.length));
        if (p.watered) return ws.say('Already watered today. It’ll grow overnight.');
        return ws.open({ kind: 'water', uid: it.uid });
      }
    }
  }

  function nearby(): Placed | null {
    const w = useWorld.getState().world!;
    const lay = w.maps[mapId];
    const blocked = walkBlocker(lay, map);
    const here = tileOf(me.current);
    let best: Placed | null = null;
    let bestD = Infinity;
    for (const it of lay.items) {
      const d = getDef(it.defId);
      if (!d.interact) continue;
      if (!accessTiles(it, blocked).some((t) => t.x === here.x && t.y === here.y)) continue;
      const fp = tilesOf(it, d);
      const cx = (fp[0]!.x + d.w / 2) * T, cy = (fp[0]!.y + d.h / 2) * T;
      const dist = Math.hypot(cx - me.current.x, cy - me.current.y) - (it.defId === 'plot' ? 8 : 0);
      if (dist < bestD) { bestD = dist; best = it; }
    }
    return best;
  }

  function walkTo(target: Tile, then: Placed | null = null) {
    const lay = useWorld.getState().world!.maps[mapId];
    const blocked = walkBlocker(lay, map);
    let goal = target;
    if (then) {
      const spots = accessTiles(then, blocked);
      if (!spots.length) return useWorld.getState().say('You can’t reach that.');
      const here = tileOf(me.current);
      goal = spots.reduce((a, b) => (Math.hypot(a.x - here.x, a.y - here.y) <= Math.hypot(b.x - here.x, b.y - here.y) ? a : b));
    }
    const path = findPath(tileOf(me.current), goal, map.w, map.h, blocked);
    if (path === null) return;
    me.current.path = path;
    me.current.then = then;
    if (!path.length && then) { me.current.then = null; use(then); }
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
      if (ws.overlay) return;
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
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keys.current.add(k);
        me.current.path = [];
        me.current.then = null;
      }
      if (k === 'e' || k === ' ') {
        e.preventDefault();
        const it = nearby();
        if (it) use(it);
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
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
    else walkTo(tile);
  }

  /* ------------------------------------------------ frame */
  const drawFrame = (ctx: CanvasRenderingContext2D, t: number, dt: number) => {
    const ws = useWorld.getState();
    const w = ws.world!;
    const lay = w.maps[mapId];
    const blocked = walkBlocker(lay, map);
    const p = me.current;
    if (!ws.overlay && !ws.decorating) step(p, dt, blocked, lay);

    // camera follows the farmer, clamped to the map (centred if the map is smaller than the view)
    const mw = map.w * T, mh = map.h * T;
    cam.current.x = mw <= VIEW_W ? -(VIEW_W - mw) / 2 : Math.max(0, Math.min(mw - VIEW_W, Math.round(p.x - VIEW_W / 2)));
    cam.current.y = mh <= VIEW_H ? -(VIEW_H - mh) / 2 : Math.max(0, Math.min(mh - VIEW_H, Math.round(p.y - VIEW_H / 2)));
    ctx.fillStyle = '#1d1622';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(-Math.round(cam.current.x), -Math.round(cam.current.y));
    ctx.drawImage(base, 0, 0);
    const hidden = ws.decorating && ws.decor.sel?.from === 'map' ? ws.decor.sel.uid : undefined;
    const { under, sorted } = itemDrawables(lay, atlas, t, { eggsReady: w.eggsReady, hidden });
    under.forEach((d) => d.draw(ctx));
    const all: Drawable[] = [...sorted];
    // farmer + Огонёк
    const bob = p.moving ? Math.floor(t * 8) % 2 : 0;
    all.push({ y: p.y + 6, draw: (c) => draw(c, atlas.get('farmer_standin'), p.x, p.y + 8 - bob) });
    all.push({ y: p.y + 7, draw: (c) => draw(c, atlas.get(`ogonek_float_${Math.floor(t * 6) % 4}`), p.x + (p.dir === 'left' ? 12 : -12), p.y - 4 + Math.round(Math.sin(t * 3) * 2)) });
    if (mapId === 'farm') all.push(...animals(lay, t, atlas));
    all.sort((a, b) => a.y - b.y).forEach((d) => d.draw(ctx));
    // decorating: grid + ghost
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

  function step(p: Walker, dt: number, blocked: (x: number, y: number) => boolean, lay: typeof layout) {
    let dx = 0, dy = 0;
    const k = keys.current;
    if (k.has('w') || k.has('arrowup')) dy -= 1;
    if (k.has('s') || k.has('arrowdown')) dy += 1;
    if (k.has('a') || k.has('arrowleft')) dx -= 1;
    if (k.has('d') || k.has('arrowright')) dx += 1;
    if (!dx && !dy && p.path.length) {
      const c = center(p.path[0]!);
      const tx = c.x - p.x, ty = c.y - p.y, dist = Math.hypot(tx, ty);
      if (dist < 1.5) {
        p.x = c.x; p.y = c.y;
        p.path.shift();
        if (!p.path.length && p.then) { const it = p.then; p.then = null; use(it); }
      } else { dx = tx / dist; dy = ty / dist; }
    }
    p.moving = !!(dx || dy);
    if (p.moving) {
      if (Math.abs(dx) > Math.abs(dy)) p.dir = dx < 0 ? 'left' : 'right'; else p.dir = dy < 0 ? 'up' : 'down';
      const len = Math.hypot(dx, dy);
      const nx = p.x + (dx / len) * SPEED * dt, ny = p.y + (dy / len) * SPEED * dt;
      const free = (x: number, y: number) => ![[-5, -2], [5, -2], [-5, 3], [5, 3]].some(([ox, oy]) => blocked(Math.floor((x + ox!) / T), Math.floor((y + oy!) / T)));
      if (free(nx, p.y)) p.x = nx;
      if (free(p.x, ny)) p.y = ny;
    }
    // doors and the farm gate
    const here = tileOf(p);
    const key = `${here.x},${here.y}`;
    if (key !== p.lastTile) {
      p.lastTile = key;
      const warp = map.warps.find((wp) => wp.x === here.x && wp.y === here.y);
      if (warp) {
        keys.current.clear();
        p.path = [];
        if (warp.to === 'village') useGame.getState().fromFarm();
        else useWorld.getState().goTo(warp.to, warp.arrive);
      }
    }
    void lay;
  }

  if (import.meta.env.DEV) Object.assign(window, { __tapTile: handleTile, __world: useWorld, __me: me });

  const near = !decorating && !overlay ? nearby() : null;
  const sel = decor.sel;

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
      {decorating ? (
        <DecorPanel atlas={atlas} mapId={mapId} onPlace={tryPlace} onStore={tryStore} ghostFor={ghostFor} camTile={() => tileOf(me.current)} />
      ) : (
        near && (
          <button className={`btn gold prompt pop ${near.plot?.crop && near.plot.stage < RIPE && !wateringUnlocked(world!) ? 'locked' : ''}`} onClick={() => use(near)}>
            {near.defId === 'coop' && !world!.eggsReady ? 'Coop · no eggs until tomorrow' : PROMPT[getDef(near.defId).interact!]}
            {near.plot ? ` · ${plotLabel(near, wateringUnlocked(world!))}` : ''} <span className="key">E</span>
          </button>
        )
      )}
      {!decorating && !near && !sel && (
        <div className="hint-line">{mapId === 'room' ? 'Tap a spot to walk · the door leads out to the farm' : 'Tap to walk · the gate on the right leads to the village'}</div>
      )}
      <Panels atlas={atlas} />
      {toast && <div className="toast px rise">{toast}</div>}
    </Stage>
  );
}

function plotLabel(it: Placed, canWater: boolean) {
  const p = it.plot!;
  if (!p.crop) return 'empty: plant';
  if (p.stage >= RIPE) return 'ripe: harvest';
  if (!canWater) return `🔒 watering needs ${WATERING_UNLOCK_WORDS} words · rain waters it`;
  return p.watered ? 'watered' : 'needs water';
}

/* Chickens near the coop and the cow by the barn: decoration that follows where you put them. */
function animals(lay: { items: Placed[] }, t: number, atlas: Atlas): Drawable[] {
  const out: Drawable[] = [];
  const coop = lay.items.find((i) => i.defId === 'coop');
  if (coop) {
    [0, 1].forEach((k) => {
      const x = (coop.x + 2.5) * T + Math.sin(t * 0.6 + k * 2) * 14;
      const y = (coop.y + 2.6) * T + Math.cos(t * 0.5 + k) * 5;
      const s = atlas.get(`npc_chicken${k ? '_brown' : ''}_idle_${Math.floor(t * 2 + k) % 2}`);
      out.push({ y, draw: (c) => draw(c, s, x, y, { flip: Math.cos(t * 0.6 + k * 2) < 0 }) });
    });
  }
  const barn = lay.items.find((i) => i.defId === 'barn');
  if (barn) {
    const x = (barn.x - 0.8) * T + Math.sin(t * 0.3) * 6, y = (barn.y + 2) * T;
    out.push({ y, draw: (c) => draw(c, atlas.get(`npc_cow_idle_${Math.floor(t * 1.5) % 2}`), x, y, { flip: Math.cos(t * 0.3) > 0 }) });
  }
  return out;
}

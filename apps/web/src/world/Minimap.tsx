import { useEffect, useRef, useState } from 'react';
import { FARM, FARMHOUSE, FARM_GATE, RIPE, boardHasNews, getDef, plotLocked, tilesOf, type Tile, type World } from '@ignoa/engine';

/**
 * Radar minimap for the farm: 1 canvas pixel per tile, shown big and crisp.
 * Tap it to open the full farm map; tap a spot there to walk to it.
 */
const COL = {
  grass: '#7cab55', path: '#c9a574', hedge: '#3f6e4a', house: '#9a4a3a', item: '#8a5a3b', bin: '#6e4529',
  board: '#f6d04d', soil: '#8a5a3b', locked: '#6d5a6e', growing: '#9cdc7a', ripe: '#f0c85a', gate: '#f4ead5', me: '#f4ead5', ink: '#2b1d2a',
};

function paint(ctx: CanvasRenderingContext2D, w: World, me: Tile, t: number) {
  const lay = w.maps.farm;
  ctx.clearRect(0, 0, FARM.w, FARM.h);
  for (let y = 0; y < FARM.h; y++)
    for (let x = 0; x < FARM.w; x++) {
      const edge = x === 0 || y === 0 || y === FARM.h - 1 || (x === FARM.w - 1 && !FARM_GATE.some((g) => g.y === y));
      const path = (x === 4 && y >= 5 && y <= 8) || (y === 7 && x >= 4);
      ctx.fillStyle = edge ? COL.hedge : path ? COL.path : COL.grass;
      ctx.fillRect(x, y, 1, 1);
    }
  ctx.fillStyle = COL.house;
  ctx.fillRect(FARMHOUSE.x, FARMHOUSE.y, FARMHOUSE.w, FARMHOUSE.h);
  for (const g of FARM_GATE) { ctx.fillStyle = COL.gate; ctx.fillRect(g.x, g.y, 1, 1); }
  for (const it of lay.items) {
    const d = getDef(it.defId);
    let col = COL.item;
    if (it.defId === 'plot') {
      const p = it.plot;
      col = plotLocked(w, it.uid) ? COL.locked : !p?.crop ? COL.soil : p.stage >= RIPE ? COL.ripe : COL.growing;
    } else if (it.defId === 'notice-board') col = boardHasNews(w) && Math.floor(t * 2) % 2 ? COL.ink : COL.board;
    else if (it.defId === 'shipping-bin') col = COL.bin;
    for (const tile of tilesOf(it, d)) { ctx.fillStyle = col; ctx.fillRect(tile.x, tile.y, 1, 1); }
  }
  if (Math.floor(t * 3) % 3 !== 0) { ctx.fillStyle = COL.me; ctx.fillRect(me.x, me.y, 1, 1); }
}

export function Minimap({ world, getMe, onWalk }: { world: World; getMe: () => Tile; onWalk: (t: Tile) => void }) {
  const small = useRef<HTMLCanvasElement>(null);
  const big = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false);
  const worldRef = useRef(world);
  worldRef.current = world;

  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      const t = (now - t0) / 1000;
      for (const c of [small.current, big.current]) if (c) paint(c.getContext('2d')!, worldRef.current, getMe(), t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [open, getMe]);

  return (
    <>
      <button className="minimap" onClick={() => setOpen(true)} aria-label="Open the farm map">
        <canvas ref={small} width={FARM.w} height={FARM.h} />
      </button>
      {open && (
        <div className="over" onPointerDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="px-dark minimap-big pop">
            <div className="mm-title">My Farm · tap a spot to walk there</div>
            <canvas
              ref={big}
              width={FARM.w}
              height={FARM.h}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                onWalk({ x: Math.floor(((e.clientX - r.left) / r.width) * FARM.w), y: Math.floor(((e.clientY - r.top) / r.height) * FARM.h) });
                setOpen(false);
              }}
            />
            <div className="mm-legend">
              <span><i style={{ background: COL.me }} />You</span>
              <span><i style={{ background: COL.board }} />Notice board</span>
              <span><i style={{ background: COL.growing }} />Growing</span>
              <span><i style={{ background: COL.ripe }} />Ripe</span>
              <span><i style={{ background: COL.locked }} />Locked plot</span>
              <span><i style={{ background: COL.gate }} />Gate → map</span>
            </div>
            <button className="btn close-x" onClick={() => setOpen(false)} aria-label="Close">✕</button>
          </div>
        </div>
      )}
    </>
  );
}

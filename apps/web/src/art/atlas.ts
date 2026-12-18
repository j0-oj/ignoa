import { buildPlaceholders } from './placeholders';

export interface Sprite {
  img: CanvasImageSource;
  w: number;
  h: number;
  /** Anchor point (usually the feet), in sprite pixels. */
  ax: number;
  ay: number;
  placeholder?: boolean;
}

export interface BattleLayout {
  enemyFeetAnchor: { x: number; y: number };
  playerBackTopLeft: { x: number; y: number };
  ogonekAnchor: { x: number; y: number };
}

export interface Atlas {
  get(name: string): Sprite;
  has(name: string): boolean;
  battleLayout: BattleLayout;
  /** Farmer walk timing from the art pack: frames shown per tile walked. */
  farmerWalk: { tileMs: number; framesPerTile: number };
  placeholders: string[];
}

interface SpriteFile {
  battleLayout: BattleLayout;
  farmerWalk?: { tileMs: number; framesPerTile: number };
  sprites: Record<string, { file: string; w: number; h: number; ax: number; ay: number }>;
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });

let spriteFiles: Record<string, string> = {};
/** URL of a sprite's PNG for HTML UI (menu icons etc.), or undefined if the pack doesn't have it. */
export const spriteSrc = (name: string): string | undefined => spriteFiles[name];

/** Loads only the sprites a screen needs, plus code-drawn placeholders for art that doesn't exist yet. */
export async function loadAtlas(names: string[]): Promise<Atlas> {
  const base = `${import.meta.env.BASE_URL}art/`;
  const meta = (await (await fetch(`${base}sprites.json`)).json()) as SpriteFile;
  spriteFiles = Object.fromEntries(Object.entries(meta.sprites).map(([n, s]) => [n, base + s.file]));
  const map = new Map<string, Sprite>();
  await Promise.all(
    names
      .filter((n) => meta.sprites[n])
      .map(async (n) => {
        const s = meta.sprites[n]!;
        map.set(n, { img: await loadImage(base + s.file), w: s.w, h: s.h, ax: s.ax, ay: s.ay });
      }),
  );
  const placeholders = buildPlaceholders();
  for (const [n, s] of Object.entries(placeholders)) if (!map.has(n)) map.set(n, { ...s, placeholder: true });
  const missing = names.filter((n) => !map.has(n));
  if (missing.length) console.warn('Missing sprites (no art, no placeholder):', missing);
  return {
    get(name) {
      const s = map.get(name);
      if (!s) throw new Error(`Unknown sprite “${name}”`);
      return s;
    },
    has: (name) => map.has(name),
    battleLayout: meta.battleLayout,
    farmerWalk: meta.farmerWalk ?? { tileMs: 190, framesPerTile: 2 },
    placeholders: [...map.entries()].filter(([, s]) => s.placeholder).map(([n]) => n),
  };
}

/** Draw a sprite with its anchor at (x, y). */
export function draw(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, opts: { flip?: boolean; scale?: number; alpha?: number } = {}) {
  const k = opts.scale ?? 1;
  const dx = Math.round(x - s.ax * k);
  const dy = Math.round(y - s.ay * k);
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  if (opts.flip) {
    ctx.translate(dx + s.w * k, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(s.img, 0, 0, s.w * k, s.h * k);
  } else ctx.drawImage(s.img, dx, dy, s.w * k, s.h * k);
  ctx.restore();
}

const flashCache = new WeakMap<Sprite, Sprite>();

/** The same sprite washed toward cream: hit feedback. */
export function flashed(s: Sprite): Sprite {
  let f = flashCache.get(s);
  if (!f) {
    const c = document.createElement('canvas');
    c.width = s.w;
    c.height = s.h;
    const x = c.getContext('2d')!;
    x.drawImage(s.img, 0, 0);
    x.globalCompositeOperation = 'source-atop';
    x.globalAlpha = 0.75;
    x.fillStyle = '#f4ead5';
    x.fillRect(0, 0, s.w, s.h);
    f = { ...s, img: c };
    flashCache.set(s, f);
  }
  return f;
}

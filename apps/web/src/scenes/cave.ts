/**
 * PLACEHOLDER cave art, drawn in code until the art pack has a cave background.
 * Palette and shapes follow the approved prototype (design/neon4/lesson-trail-battle.html).
 */
const INK = '#2b1d2a';
export const ROCK = ['#1f1830', '#2a2140', '#352a4e', '#43375e', '#56487a'] as const;

const rect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string) => {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
};
const dither = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string) => {
  c.fillStyle = col;
  for (let j = y; j < y + h; j++) for (let i = x + (j % 2); i < x + w; i += 2) c.fillRect(i, j, 1, 1);
};
const blob = (c: CanvasRenderingContext2D, cx: number, cy: number, r: number, col: string) => {
  c.fillStyle = col;
  for (let j = -r; j <= r; j++) {
    const w = Math.round(Math.sqrt(r * r - j * j));
    c.fillRect(cx - w, cy + j, w * 2 + 1, 1);
  }
};
const oval = (c: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, col: string) => {
  c.fillStyle = col;
  for (let j = -ry; j <= ry; j++) {
    const w = Math.round(rx * Math.sqrt(1 - (j * j) / (ry * ry)));
    c.fillRect(cx - w, cy + j, w * 2 + 1, 1);
  }
};
const make = (w: number, h: number, fn: (c: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  fn(cv.getContext('2d')!);
  return cv;
};

export interface CaveLayers {
  far: HTMLCanvasElement;
  mid: HTMLCanvasElement;
  ground: HTMLCanvasElement;
  crystals: Array<{ x: number; y: number; h: number; c: [string, string]; p: number }>;
  shrooms: Array<{ x: number; y: number }>;
}

export function buildCave(worldWidth: number, chasmX: number, exitX: number): CaveLayers {
  const W = worldWidth;
  const far = make(420, 98, (x) => {
    rect(x, 0, 0, 420, 98, ROCK[0]);
    for (let k = 0; k < 26; k++) {
      const cx = (k * 53) % 420, cy = 10 + ((k * 31) % 46), r = 6 + ((k * 7) % 9);
      blob(x, cx, cy, r, ROCK[1]);
      blob(x, cx - 2, cy - 2, Math.max(2, r - 4), k % 3 ? ROCK[1] : '#2e2446');
    }
    for (let k = 0; k < 30; k++) rect(x, (k * 71) % 420, 8 + ((k * 17) % 50), 1, 1, k % 2 ? '#5d8fa8' : '#8a6aa8');
  });
  const mid = make(W, 98, (x) => {
    for (let i = 0; i < W; i += 7) {
      const h = 6 + ((i * 13) % 17);
      for (let j = 0; j < h; j++) {
        const w = Math.max(0, Math.round((h - j) / 3));
        rect(x, i - w, j, w * 2 + 1, 1, j > h - 2 ? INK : ROCK[2]);
      }
    }
    for (let i = 0; i < W; i += 37) {
      const h = 14 + ((i * 7) % 10);
      for (let j = 0; j < h; j++) {
        const w = Math.round(3 + j / 3);
        rect(x, i - w, 62 - h + j, w * 2 + 1, 1, ROCK[2]);
      }
      rect(x, i - 1, 62 - h, 2, h, ROCK[3]);
    }
    rect(x, 0, 56, W, 8, ROCK[1]);
    for (let i = 0; i < W; i += 4) rect(x, i, 56 + ((i * 3) % 4), 2, 1, ROCK[2]);
  });
  const ground = make(W, 98, (x) => {
    rect(x, 0, 62, W, 36, ROCK[2]);
    dither(x, 0, 62, W, 2, ROCK[3]);
    rect(x, 0, 68, W, 9, '#6b5d7e');
    rect(x, 0, 68, W, 1, ROCK[4]);
    rect(x, 0, 76, W, 1, ROCK[1]);
    for (let i = 0; i < W; i += 5) rect(x, i, 70 + ((i * 7) % 5), 2, 1, '#7d6f90');
    for (let k = 0; k < 50; k++) {
      const fx = (k * 67) % W, fy = 80 + ((k * 13) % 16);
      rect(x, fx, fy, 2, 1, ROCK[1]);
      rect(x, fx, fy - 1, 2, 1, ROCK[4]);
    }
    // chasm under the rope bridge
    rect(x, chasmX, 62, 40, 36, '#120c1c');
    dither(x, chasmX, 62, 40, 36, '#1a1228');
    // daylight at the exit
    const glow = ['#3b3150', '#5a4a5e', '#8a7468', '#c9a982', '#f0d9a4', '#f8ecc8', '#fbf4e4', '#fbf4e4', '#fbf4e4'];
    for (let r = 26; r > 0; r -= 3) blob(x, exitX + 8, 58, r, glow[Math.floor((26 - r) / 3)] ?? '#fbf4e4');
  });
  const crystals = Array.from({ length: Math.floor(W / 34) }, (_, k) => ({
    x: 14 + k * 34 + ((k * 11) % 9),
    y: 58 + (k % 3),
    h: 5 + ((k * 5) % 6),
    c: (k % 3 === 2 ? ['#e89ac8', '#fbd0ea'] : ['#8fe0ea', '#d8f7fb']) as [string, string],
    p: k,
  }));
  const shrooms = Array.from({ length: 24 }, (_, k) => ({ x: (k * 97) % W, y: 63 + ((k * 7) % 3) }));
  return { far, mid, ground, crystals, shrooms };
}

export function drawCaveBackground(c: CanvasRenderingContext2D, L: CaveLayers, cam: number, t: number) {
  rect(c, 0, 0, 210, 98, ROCK[0]);
  const fo = -Math.round(cam * 0.15) % 420;
  c.drawImage(L.far, fo, 0);
  c.drawImage(L.far, fo + 420, 0);
  c.drawImage(L.mid, -Math.round(cam * 0.5), 0);
  for (const k of L.crystals) {
    const sx = Math.round(k.x - cam * 0.5);
    if (sx < -8 || sx > 216) continue;
    c.globalAlpha = 0.18 + 0.12 * Math.sin(t * 2 + k.p);
    c.fillStyle = k.c[0];
    c.beginPath();
    c.arc(sx, k.y - k.h / 2, k.h + 2, 0, 7);
    c.fill();
    c.globalAlpha = 1;
    for (let j = 0; j < k.h; j++) {
      const w = Math.max(1, Math.round((k.h - j) / 2.2));
      rect(c, sx - w, k.y - j, w * 2 + 1, 1, j === 0 ? INK : k.c[0]);
    }
    rect(c, sx, k.y - k.h + 2, 1, Math.max(1, k.h - 3), k.c[1]);
  }
  c.drawImage(L.ground, -Math.round(cam), 0);
  for (const f of L.shrooms) {
    const sx = f.x - cam;
    if (sx < -3 || sx > 212) continue;
    const g = Math.sin(t * 1.7 + f.x) > 0;
    rect(c, sx + 1, f.y, 1, 2, '#c9b8d8');
    rect(c, sx, f.y - 1, 3, 1, g ? '#9cf0d0' : '#6fc4a8');
    rect(c, sx + 1, f.y - 2, 1, 1, g ? '#d8fff0' : '#9cf0d0');
  }
}

let darkCanvas: HTMLCanvasElement | null = null;
/**
 * Darkness everywhere except hard-pixel circles of light: Огонёк's glow plus any extra lights
 * (relit lamp niches, daylight at the exit). Draw it BEFORE monsters and the farmer so they're never dimmed.
 */
export function drawLight(c: CanvasRenderingContext2D, lx: number, ly: number, r: number, t: number, extra: Array<[number, number, number]> = []) {
  darkCanvas ??= make(210, 98, () => {});
  const d = darkCanvas.getContext('2d')!;
  d.globalCompositeOperation = 'source-over';
  d.clearRect(0, 0, 210, 98);
  d.fillStyle = 'rgba(10,6,18,.62)';
  d.fillRect(0, 0, 210, 98);
  d.globalCompositeOperation = 'destination-out';
  const flick = Math.round(Math.sin(t * 7) + Math.sin(t * 3.1) * 0.6);
  for (const [x, y, rad] of [[lx, ly, r + flick], ...extra] as Array<[number, number, number]>) {
    for (const [k, a] of [[1, 0.3], [0.8, 0.6], [0.6, 1]] as const) {
      d.fillStyle = `rgba(0,0,0,${a})`;
      blob(d, Math.round(x), Math.round(y), Math.round(rad * k), d.fillStyle);
    }
  }
  c.drawImage(darkCanvas, 0, 0);
}

/** PLACEHOLDER battle arena: cave floor, two stone platforms, glowing crystals. Drawn at half-res, shown at 2×. */
export function buildArena(): HTMLCanvasElement {
  return make(105, 49, (x) => {
    const bands = [ROCK[0], '#251c38', ROCK[1], '#30264a', ROCK[2]];
    bands.forEach((col, k) => rect(x, 0, k * 6, 105, 6, col));
    bands.slice(1).forEach((col, k) => dither(x, 0, k * 6 + 5, 105, 1, col));
    for (let i = 0; i < 105; i += 6) {
      const h = 3 + ((i * 7) % 6);
      for (let j = 0; j < h; j++) {
        const w = Math.max(0, Math.round((h - j) / 3));
        rect(x, i - w, j, w * 2 + 1, 1, j === h - 1 ? INK : ROCK[2]);
      }
    }
    rect(x, 0, 30, 105, 19, ROCK[2]);
    dither(x, 0, 30, 105, 1, ROCK[3]);
    for (let k = 0; k < 9; k++) rect(x, (k * 23) % 105, 33 + ((k * 5) % 14), 6, 1, ROCK[3]);
    oval(x, 76, 21, 21, 5, INK);
    oval(x, 76, 21, 20, 4, '#43375e');
    oval(x, 76, 20, 18, 3, '#6b5d7e');
    oval(x, 75, 19, 14, 2, '#8a7c9c');
    oval(x, 22, 38, 24, 5, INK);
    oval(x, 22, 38, 23, 4, '#43375e');
    oval(x, 22, 37, 21, 3, '#6b5d7e');
    oval(x, 21, 36, 16, 2, '#8a7c9c');
  });
}

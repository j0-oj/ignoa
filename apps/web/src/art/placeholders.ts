import type { Sprite } from './atlas';

/**
 * Stand-in art for things the art pack doesn't have yet.
 * Replace by adding a real sprite with the same name to the pack; the real one wins automatically.
 * Still needed: bear (trail + battle), honey jar, bear claw, bandage, chamomile tea.
 * (The cave backgrounds are drawn in code in scenes/cave.ts for the same reason.)
 */
const PAL: Record<string, string> = {
  o: '#2b1d2a', k: '#3a2838', w: '#f4ead5', r: '#c84b4b', R: '#9a3437', y: '#f0c85a', Y: '#c99a3a',
  n: '#8a5a3b', N: '#5e3b27', u: '#d9b48a', p: '#ec9a8e', l: '#c9c1d8',
};

const BEAR = [
  '..ooo........ooo..', '.onnno......onnno.', '.onNnoooooooonNno.', '..onnnnnnnnnnnno..', '.onnnnnnnnnnnnnno.',
  '.onnnknnnnnnknnno.', '.onnnnnuuuunnnnno.', '.onnnpnukkunpnnno.', '..onnnnuuuunnnno..', '...oonnnnnnnnoo...',
  '..onnnnuuuunnnno..', '.onNnnuuuuunnnNno.', '.onNnnnuuunnnnNno.', '..onnnnnnnnnnnno..', '..oNNNo....oNNNo..', '..ooooo....ooooo..',
];
const HONEY = ['.ooooo.', '.onnno.', 'oyyyyyo', 'oyYyyyo', 'oyyyYyo', 'oYyyyYo', '.ooooo.'];
const CLAW = ['..o.o.o', '.owowow', '.owowow', 'onnnnno', 'onnnnno', '.onnno.', '..ooo..'];
const BANDAGE = ['ooooooo', 'owwrwwo', 'owrrrwo', 'owwrwwo', 'ooooooo'];
const TEA = ['..o.o...', '.o.o....', 'oooooo..', 'owwwwooo', 'owuuwo.o', 'owwwwooo', '.oooo...'];

function paint(rows: string[], scale = 1, pad = 0): HTMLCanvasElement {
  const w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement('canvas');
  c.width = w * scale + pad * 2;
  c.height = rows.length * scale + pad * 2;
  const x = c.getContext('2d')!;
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      const col = PAL[ch];
      if (!col) return;
      x.fillStyle = col;
      x.fillRect(pad + i * scale, pad + j * scale, scale, scale);
    }),
  );
  return c;
}

const sprite = (rows: string[], scale = 1, pad = 0): Sprite => {
  const img = paint(rows, scale, pad);
  return { img, w: img.width, h: img.height, ax: Math.floor(img.width / 2), ay: img.height - 1 - pad };
};

/** Icons are centred, everything else is anchored at the feet. */
const icon = (rows: string[]): Sprite => {
  const s = sprite(rows, 2, 1);
  return { ...s, ax: Math.floor(s.w / 2), ay: Math.floor(s.h / 2) };
};

export function buildPlaceholders(): Record<string, Sprite> {
  return {
    enemy_bear_trail_0: sprite(BEAR),
    enemy_bear_trail_1: sprite(BEAR),
    enemy_bear_battle_idle_0: sprite(BEAR, 2),
    enemy_bear_battle_idle_1: sprite(BEAR, 2),
    enemy_bear_battle_hit_0: sprite(BEAR, 2),
    enemy_bear_battle_poof_0: sprite(BEAR, 2),
    enemy_bear_battle_poof_1: sprite(BEAR, 2),
    drop_honey_jar: icon(HONEY),
    drop_bear_claw: icon(CLAW),
    item_bandage: icon(BANDAGE),
    item_tea: icon(TEA),
  };
}

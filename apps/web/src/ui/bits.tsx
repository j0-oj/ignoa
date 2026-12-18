import { splitEnding } from '@ignoa/engine';
import type { Atlas } from '../art/atlas';

/** "сестра́" with the ending underlined. */
export function Ending({ word }: { word: string }) {
  const [stem, end] = splitEnding(word);
  return (
    <>
      {stem}
      <span className="end">{end}</span>
    </>
  );
}

/** A sprite as a crisp <img>/<canvas> icon for the HTML UI. */
export function Icon({ atlas, name, scale = 2 }: { atlas: Atlas; name: string; scale?: number }) {
  if (!atlas.has(name)) return null;
  const s = atlas.get(name);
  const src = s.img instanceof HTMLImageElement ? s.img.src : (s.img as HTMLCanvasElement).toDataURL();
  return <img className="ico" alt="" src={src} width={s.w * scale} height={s.h * scale} />;
}

export const hpColor = (hp: number, max: number) => (hp / max > 0.5 ? '#7fc25a' : hp / max > 0.25 ? '#f0c85a' : '#d8584e');

/** Floating text ("−4 HP", "+8 HP") over the stage. */
export function floatText(host: HTMLElement | null, x: number, y: number, text: string, cls = '') {
  if (!host) return;
  const d = document.createElement('div');
  d.className = `float ${cls}`;
  d.textContent = text;
  d.style.left = `${x}px`;
  d.style.top = `${y}px`;
  host.appendChild(d);
  setTimeout(() => d.remove(), 950);
}

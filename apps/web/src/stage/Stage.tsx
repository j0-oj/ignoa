import { useEffect, useRef, type ReactNode } from 'react';
import { STAGE } from '@ignoa/ui';

export type DrawFn = (ctx: CanvasRenderingContext2D, t: number, dt: number) => void;

/**
 * One landscape screen: a 210×98 pixel canvas shown at 4× (840×392),
 * with crisp-text HTML UI layered on top in the same 840×392 coordinate space.
 */
export function Stage({ draw, children }: { draw: DrawFn; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawRef = useRef(draw);
  drawRef.current = draw;

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    let raf = 0;
    const start = performance.now();
    let last = start;
    let failed = false;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, STAGE.artWidth, STAGE.artHeight);
      try {
        // rAF timestamps can be a hair earlier than `start`: never hand a negative clock to animations.
        drawRef.current(ctx, Math.max(0, (now - start) / 1000), Math.max(0, dt));
      } catch (e) {
        if (!failed) console.error('Draw error (the loop keeps running):', e);
        failed = true;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="stage">
      <canvas ref={canvas} className="world" width={STAGE.artWidth} height={STAGE.artHeight} />
      <div className="ui">{children}</div>
    </div>
  );
}

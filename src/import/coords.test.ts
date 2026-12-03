import { describe, expect, it } from 'vitest';
import { clientToImage, fitView, imageToStage, inImage, panBy, zoomAbout } from './coords';
import type { View } from './coords';

/** A fake stage: its top-left sits at (120, 80) on the page, and the maker zoomed 3.5x and panned. */
const stage = { left: 120, top: 80 };
const view: View = { scale: 0.35 * 3.5, tx: -210.25, ty: 33.5 };

describe('clientToImage (the one pointer-to-image-px function)', () => {
  it('inverts the display transform exactly under fake zoom and pan', () => {
    for (const p of [{ x: 0, y: 0 }, { x: 640.5, y: 12.25 }, { x: 1999.9, y: 1500.1 }]) {
      const s = imageToStage(p, view);
      const back = clientToImage(stage.left + s.x, stage.top + s.y, stage, view);
      expect(back.x).toBeCloseTo(p.x, 9);
      expect(back.y).toBeCloseTo(p.y, 9);
    }
  });

  it('gives a known value by hand: click at stage (100, 200) with scale 2, offset (20, 40)', () => {
    const p = clientToImage(120 + 100, 80 + 200, stage, { scale: 2, tx: 20, ty: 40 });
    expect(p).toEqual({ x: 40, y: 80 });
  });

  it('does not change when devicePixelRatio changes (the stage is in CSS px, not backing-store px)', () => {
    const w = globalThis as unknown as { devicePixelRatio?: number };
    const before = clientToImage(333, 222, stage, view);
    const saved = w.devicePixelRatio;
    try {
      for (const dpr of [1, 1.5, 2, 3]) {
        w.devicePixelRatio = dpr;
        // A canvas backing store would be (css size x dpr); the maths must not see it.
        const after = clientToImage(333, 222, stage, view);
        expect(after).toEqual(before);
      }
    } finally {
      if (saved === undefined) delete w.devicePixelRatio;
      else w.devicePixelRatio = saved;
    }
  });

  it('browser zoom: stage CSS size and view scale shrink together, and the same image spot is hit', () => {
    // The same on-screen spot under 125% page zoom: every CSS length is 0.8x, dpr is 1.25x.
    const v2: View = { scale: view.scale * 0.8, tx: view.tx * 0.8, ty: view.ty * 0.8 };
    const st2 = { left: stage.left * 0.8, top: stage.top * 0.8 };
    const a = clientToImage(333, 222, stage, view);
    const b = clientToImage(333 * 0.8, 222 * 0.8, st2, v2);
    expect(b.x).toBeCloseTo(a.x, 9);
    expect(b.y).toBeCloseTo(a.y, 9);
  });

  it('zoomAbout keeps the image point under the cursor fixed, and pan then zoom still inverts', () => {
    const v1 = panBy(fitView(800, 600, 2000, 1500), 17, -9);
    const cx = 300, cy = 250;
    const before = clientToImage(cx, cy, { left: 0, top: 0 }, v1);
    const v2 = zoomAbout(v1, 4, cx, cy);
    const after = clientToImage(cx, cy, { left: 0, top: 0 }, v2);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.y).toBeCloseTo(before.y, 9);
    expect(v2.scale).toBeCloseTo(v1.scale * 4, 9);
  });

  it('fitView centres the image; inImage allows edges and refuses outside or non-finite', () => {
    const v = fitView(800, 600, 2000, 500);
    expect(v.scale).toBeCloseTo(0.4, 9);
    expect(v.ty).toBeCloseTo((600 - 200) / 2, 9);
    const img = { widthPx: 100, heightPx: 50 };
    expect(inImage({ x: 0, y: 50 }, img)).toBe(true);
    expect(inImage({ x: 100.01, y: 10 }, img)).toBe(false);
    expect(inImage({ x: -0.01, y: 10 }, img)).toBe(false);
    expect(inImage({ x: NaN, y: 10 }, img)).toBe(false);
  });
});

import type { Pt } from '../geometry/types';

/**
 * Display transform of an image inside its stage element.
 * `scale` = CSS px per image px (fit x zoom). `tx`,`ty` = CSS px offset of the image origin from the stage's top-left.
 * All of it is in CSS px, so devicePixelRatio never enters the maths: a canvas backing store (CSS size x dpr)
 * or a browser zoom changes the pixel grid, not these numbers.
 */
export interface View {
  scale: number;
  tx: number;
  ty: number;
}

export const MIN_SCALE = 0.02;
export const MAX_SCALE = 64;

/**
 * THE one place pointer events become stable image px (unrounded floats, image pixel grid, y down).
 * Inverse of the display transform: image = (client - stageOrigin - translate) / scale.
 */
export function clientToImage(clientX: number, clientY: number, stage: { left: number; top: number }, view: View): Pt {
  return { x: (clientX - stage.left - view.tx) / view.scale, y: (clientY - stage.top - view.ty) / view.scale };
}

/** Forward transform, used only to draw overlays and place focusable markers. */
export function imageToStage(p: Pt, view: View): Pt {
  return { x: p.x * view.scale + view.tx, y: p.y * view.scale + view.ty };
}

/** View that fits the whole image in the stage and centres it. */
export function fitView(stageW: number, stageH: number, imgW: number, imgH: number): View {
  if (!(stageW > 0) || !(stageH > 0) || !(imgW > 0) || !(imgH > 0)) return { scale: 1, tx: 0, ty: 0 };
  const scale = Math.min(stageW / imgW, stageH / imgH);
  return { scale, tx: (stageW - imgW * scale) / 2, ty: (stageH - imgH * scale) / 2 };
}

/** Zoom by `factor` keeping the image point under stage position (cx, cy) fixed. */
export function zoomAbout(view: View, factor: number, cx: number, cy: number): View {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor));
  const k = scale / view.scale;
  return { scale, tx: cx - (cx - view.tx) * k, ty: cy - (cy - view.ty) * k };
}

export function panBy(view: View, dx: number, dy: number): View {
  return { ...view, tx: view.tx + dx, ty: view.ty + dy };
}

/** True when p lies on the image (edges included). */
export function inImage(p: Pt, img: { widthPx: number; heightPx: number }): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.y >= 0 && p.x <= img.widthPx && p.y <= img.heightPx;
}

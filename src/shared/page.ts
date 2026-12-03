export type PaperSize = 'A4' | 'Letter';

/** Physical page sizes, mm (portrait). */
export const PAGE_MM: Record<PaperSize, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  Letter: { width: 215.9, height: 279.4 },
};

export const SLIP = {
  /** Safe area valid on BOTH sizes: the smaller width and height minus 10 mm margins on every side. */
  safeWidthMm: 190,
  safeHeightMm: 255,
  marginMm: 10,
  /** Length of the calibration bar, mm. */
  barMm: 50,
} as const;

/** The safe rectangle for a paper size in page coordinates (mm, origin top-left). Centred on the page. */
export function slipSafeArea(paper: PaperSize): { x: number; y: number; width: number; height: number } {
  const p = PAGE_MM[paper];
  return {
    x: (p.width - SLIP.safeWidthMm) / 2,
    y: (p.height - SLIP.safeHeightMm) / 2,
    width: SLIP.safeWidthMm,
    height: SLIP.safeHeightMm,
  };
}

/**
 * CSS for the print page. A static @page rule cannot switch sizes by class, so the print screen injects this
 * into a <style id="gn-page"> element at runtime and removes it on leaving. Margin 0: layout owns the margins.
 */
export function pageCss(paper: PaperSize): string {
  const keyword = paper === 'A4' ? 'A4' : 'letter';
  return `@page { size: ${keyword} portrait; margin: 0; }`;
}

/** User-facing strings shared by more than one screen. Keep wording here so the screens never disagree. */

export const APP_NAME = 'Ghost Notch';

export const STRINGS = {
  walkTheSeam: 'Walk the seam',
  checkMyPattern: 'Check my pattern',
  printCorrection: 'Print correction',
  startOver: 'Start over',
  /** Label for any measurement made from hand-traced scans. */
  estimate: 'Estimate from your hand trace. Accuracy depends on how carefully the points were placed and on the scale you entered.',
  estimateShort: 'Estimate',
  /** Label when the maker has not confirmed the design intent (ease). */
  observation: 'Observation: the design intent (ease) is not confirmed, so this is a difference, not a fault.',
  observationShort: 'Observation',
  tiltedPhoto:
    'Use a flat scan or a straight-on digital crop at one uniform scale. A tilted or curved photograph is outside the accuracy Ghost Notch can claim.',
  fitToPage: 'Turn off "Fit to page" (set scale to 100%) when printing, or the slip will not be at actual size.',
  calibrationBar: '50 mm check bar: measure it with a ruler. It must read 50 mm.',
  stitchingLine: 'Stitching line',
  cuttingEdge: 'Cutting edge (display only)',
  licence: 'MIT License',
} as const;

/** Link target for the licence footer (relative, works from any static sub-path). */
export const LICENCE_HREF = 'https://opensource.org/license/mit';

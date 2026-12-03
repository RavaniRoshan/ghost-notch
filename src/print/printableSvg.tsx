import { renderToStaticMarkup } from 'react-dom/server';
import { OriginalSheetSvg } from './Sheets';
import { buildOriginal } from './originals';
import type { OriginalId } from './originals';

/** Exact text of public/printables/<file>.svg for an original example piece. */
export function originalSvgText(id: OriginalId): string {
  return `<?xml version="1.0" encoding="UTF-8"?>\n${renderToStaticMarkup(<OriginalSheetSvg sheet={buildOriginal(id)} />)}\n`;
}

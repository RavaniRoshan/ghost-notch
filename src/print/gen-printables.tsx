/**
 * Writes the printable original example pieces to public/printables/ from src/fixtures data.
 * Run from the repo root:  npx vite-node src/print/gen-printables.tsx
 * (scripts/** is frozen, so this generator lives with the print screen. A test checks the committed files are current.)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { ORIGINAL_FILE, ORIGINAL_IDS } from './originals';
import { originalSvgText } from './printableSvg';

const dir = new URL('../../public/printables/', import.meta.url);
mkdirSync(dir, { recursive: true });
for (const id of ORIGINAL_IDS) {
  writeFileSync(new URL(ORIGINAL_FILE[id], dir), originalSvgText(id));
  console.log('wrote', ORIGINAL_FILE[id]);
}

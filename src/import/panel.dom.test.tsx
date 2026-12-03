import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { blankImportedPiece } from '../state';
import { PiecePanel } from './PiecePanel';
import { emptyDraft } from './ops';
import type { Draft } from './ops';

afterEach(cleanup);

const piece = { ...blankImportedPiece('piece-a', 'Reference piece'), image: { name: 'a.png', widthPx: 800, heightPx: 400 } };
const noop = () => undefined;
const mount = (draft: Draft) =>
  render(<PiecePanel id="a" piece={piece} draft={draft} step={1} onActivate={noop} onProblem={noop} onEdit={noop} onFile={noop} onStartsAt={noop} />);

describe('PiecePanel: scale errors show when they happen', () => {
  it('nothing is shown before the person has done anything', () => {
    mount(emptyDraft());
    expect(screen.queryByTestId('scale-error-a')).toBeNull();
  });

  it.each(['0', '-5'])('distance %s shows an inline error with a hint', (mm) => {
    mount({ ...emptyDraft(), scaleA: { x: 10, y: 10 }, scaleB: { x: 410, y: 10 }, mmText: mm });
    const e = screen.getByTestId('scale-error-a');
    expect(e.getAttribute('role')).toBe('alert');
    expect(e.textContent).toMatch(/above 0|millimetres/i);
    expect(screen.getByTestId('scale-mm-a').getAttribute('aria-invalid')).toBe('true');
  });

  it('a distance with missing points says that two points are needed', () => {
    mount({ ...emptyDraft(), scaleA: { x: 10, y: 10 }, mmText: '100' });
    expect(screen.getByTestId('scale-error-a').textContent).toMatch(/two scale points/);
  });

  it('a valid scale shows no error', () => {
    mount({ ...emptyDraft(), scaleA: { x: 10, y: 10 }, scaleB: { x: 410, y: 10 }, mmText: '100' });
    expect(screen.queryByTestId('scale-error-a')).toBeNull();
    fireEvent.change(screen.getByTestId('scale-mm-a'), { target: { value: '100' } });
  });
});
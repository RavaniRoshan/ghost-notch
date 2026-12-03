import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AppStateProvider, initialState, reducer } from '../state';
import type { Action } from '../state';
import { PrintScreen } from './index';
import { BarSvg } from './Sheets';

const stateWith = (...as: Action[]) => as.reduce(reducer, { ...initialState(), screen: 'print' as const });

afterEach(cleanup);

describe('Print screen', () => {
  it('the 50 mm bar is exactly 50 mm: svg width, viewBox and drawn rectangles', () => {
    const { container } = render(<BarSvg />);
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('width')).toBe('50mm');
    expect(svg.getAttribute('viewBox')).toBe('0 0 50 5');
    let maxX = 0;
    let minX = Infinity;
    svg.querySelectorAll('rect').forEach((r) => {
      const x = Number(r.getAttribute('x'));
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x + Number(r.getAttribute('width')));
    });
    expect(minX).toBe(0);
    expect(maxX).toBe(50);
    expect(svg.querySelector('[stroke]')).toBeNull(); // strokes would widen the bar
  });

  it('with no correction it says so and still offers the originals', () => {
    render(
      <AppStateProvider initial={stateWith()}>
        <PrintScreen />
      </AppStateProvider>,
    );
    expect(screen.getByTestId('print-no-correction').textContent).toMatch(/No correction has been applied/);
    expect(screen.queryByTestId('slip')).toBeNull();
    expect((screen.getByTestId('print-now') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('mode-originals'));
    expect(screen.getByTestId('slip')).toBeTruthy();
    expect(screen.getByTestId('printable-link-collar').getAttribute('href')).toMatch(/printables\/collar-actual-size\.svg$/);
  });

  it('shows the slip for an applied correction with every contract test id, and injects the page rule', () => {
    render(
      <AppStateProvider initial={stateWith({ type: 'PREVIEW_CORRECTION' }, { type: 'APPLY_CORRECTION' })}>
        <PrintScreen />
      </AppStateProvider>,
    );
    for (const id of [
      'slip',
      'slip-bar-50mm',
      'slip-old-mark',
      'slip-new-mark',
      'slip-movement',
      'slip-registration-1',
      'slip-registration-2',
      'transfer-instruction',
      'paper-A4',
      'paper-Letter',
      'print-now',
      'fit-to-page-reminder',
      'back-to-workbench',
    ]) {
      expect(screen.getByTestId(id), id).toBeTruthy();
    }
    expect(screen.getByTestId('slip-movement').textContent).toContain('12.0 mm toward center back');
    expect(screen.getByTestId('slip').getAttribute('data-paper')).toBe('A4');
    expect(document.getElementById('gn-page')!.textContent).toContain('A4');

    fireEvent.click(screen.getByTestId('paper-Letter'));
    expect(screen.getByTestId('slip').getAttribute('data-paper')).toBe('Letter');
    expect(document.getElementById('gn-page')!.textContent).toContain('letter');
    expect(screen.getByRole('radio', { name: 'US Letter' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Print or save as PDF' })).toBeTruthy();
  });

  it('removes the page rule when it leaves the screen', () => {
    const { unmount } = render(
      <AppStateProvider initial={stateWith()}>
        <PrintScreen />
      </AppStateProvider>,
    );
    expect(document.getElementById('gn-page')).not.toBeNull();
    unmount();
    expect(document.getElementById('gn-page')).toBeNull();
  });
});

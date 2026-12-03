import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AppStateProvider, initialState, samplePiece } from '../state';
import type { AppState } from '../state';
import { pieces as fx } from '../fixtures';
import { Workbench } from './index';

afterEach(cleanup);

function mount(initial?: AppState) {
  return render(
    <AppStateProvider initial={initial}>
      <Workbench />
    </AppStateProvider>,
  );
}
const text = (id: string) => screen.getByTestId(id).textContent;
const click = (id: string) => fireEvent.click(screen.getByTestId(id));
const setNum = (id: string, v: string) => fireEvent.change(screen.getByTestId(id), { target: { value: v } });
const U = '\u2212';

describe('workbench: signature case', () => {
  it('shows both totals and the first mismatch on load', () => {
    mount();
    expect(text('total-reference')).toBe('180.0 mm');
    expect(text('total-moving')).toBe('180.0 mm');
    expect(screen.getByTestId('verdict').getAttribute('data-verdict')).toBe('mismatch');
    expect(text('mismatch-text')).toBe('On Collar, the shoulder mark is 12.0 mm late, measured from center back.');
    expect(text('residual-0')).toBe('+12.0 mm');
    expect(text('residual-1')).toBe(`${U}12.0 mm`);
    expect(screen.getByTestId('equal-totals-note')).toBeTruthy();
    expect(screen.getByTestId('walk-the-seam').textContent).toBe('Walk the seam');
  });

  it('apply suggestion gives 0/0 and match, undo restores, revert works', () => {
    mount();
    click('preview-correction');
    expect(screen.getByTestId('preview-text')).toBeTruthy();
    click('apply-correction');
    expect(text('residual-0')).toBe('0.0 mm');
    expect(text('residual-1')).toBe('0.0 mm');
    expect(text('total-moving')).toBe('180.0 mm');
    expect(screen.getByTestId('verdict').getAttribute('data-verdict')).toBe('match');
    click('undo');
    expect(text('residual-0')).toBe('+12.0 mm');
    expect(screen.getByTestId('verdict').getAttribute('data-verdict')).toBe('mismatch');
    click('redo');
    expect(text('residual-0')).toBe('0.0 mm');
    click('revert');
    expect(text('residual-0')).toBe('+12.0 mm');
  });

  it('manual mark position 80 gives +8/-8', () => {
    mount();
    setNum('notch-input-0', '80');
    expect(text('residual-0')).toBe('+8.0 mm');
    expect(text('residual-1')).toBe(`${U}8.0 mm`);
    expect(text('total-reference')).toBe('180.0 mm');
  });

  it('step buttons move the mark by 1 mm and out-of-trace edits show an alert', () => {
    mount();
    click('notch-step-minus');
    expect(text('residual-0')).toBe('+11.0 mm');
    setNum('notch-input-0', '500');
    expect(screen.getByRole('alert').textContent).toContain('traced line');
    expect(text('residual-0')).toBe('+11.0 mm');
  });

  it('scrubber moves the playhead from the keyboard', () => {
    mount();
    const sc = screen.getByTestId('scrubber') as HTMLInputElement;
    expect(sc.getAttribute('aria-valuetext')).toBe('72.0 mm'); // opens on the static result
    fireEvent.keyDown(sc, { key: 'Home' });
    expect(sc.getAttribute('aria-valuetext')).toBe('0.0 mm');
    fireEvent.keyDown(sc, { key: 'ArrowRight' });
    expect(sc.getAttribute('aria-valuetext')).toBe('1.0 mm');
    fireEvent.keyDown(sc, { key: 'PageUp' });
    expect(sc.getAttribute('aria-valuetext')).toBe('11.0 mm');
    fireEvent.keyDown(sc, { key: 'End' });
    expect(sc.getAttribute('aria-valuetext')).toBe('180.0 mm');
    fireEvent.keyDown(sc, { key: 'Home' });
    expect(sc.getAttribute('aria-valuetext')).toBe('0.0 mm');
  });

  it('reduced motion jumps to the stop and shows the static result with both marks and the dimension', () => {
    mount();
    fireEvent.click(screen.getByLabelText('Reduce motion'));
    expect(screen.getByTestId('scrubber').getAttribute('aria-valuetext')).toBe('72.0 mm');
    expect(screen.getByTestId('dimension-line')).toBeTruthy();
    expect(text('dimension-label')).toBe('12.0 mm late');
    expect(text('stop-text')).toContain('12.0 mm late');
    // Walking with reduced motion does not animate: it stays at the stop.
    click('walk-the-seam');
    expect(screen.getByTestId('scrubber').getAttribute('aria-valuetext')).toBe('72.0 mm');
  });

  it('walking animates the ghost and stops at the first mismatch', async () => {
    mount();
    click('walk-the-seam');
    await waitFor(() => expect(screen.getByTestId('scrubber').getAttribute('aria-valuetext')).toBe('72.0 mm'), { timeout: 4000 });
    await waitFor(() => expect(screen.getByTestId('pause').textContent).toBe('Play'));
    expect(screen.getByTestId('dimension-line')).toBeTruthy();
  });

  it('a changed input clears the stale correction', () => {
    mount();
    click('apply-correction');
    expect(text('residual-0')).toBe('0.0 mm');
    setNum('tolerance-input', '3');
    expect(text('residual-0')).toBe('+12.0 mm');
    expect((screen.getByTestId('undo') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('workbench: variants', () => {
  it('ease +6 declared: match; clearing it gives a refusal', () => {
    const s = { ...initialState(), pieces: [samplePiece(fx.neckline), samplePiece(fx.collarEase)] as AppState['pieces'], ease: [6, 0] };
    mount(s);
    expect(text('total-moving')).toBe('186.0 mm');
    expect(screen.getByTestId('verdict').getAttribute('data-verdict')).toBe('match');
    setNum('ease-input-0', '0');
    expect(text('residual-0')).toBe('+6.0 mm');
    expect(screen.getByTestId('verdict').getAttribute('data-verdict')).toBe('mismatch');
    expect(text('refusal-text')).toContain('Leave the paper pattern for review.');
  });

  it('192 mm collar: refusal explains in words what still differs', () => {
    const s = { ...initialState(), pieces: [samplePiece(fx.neckline), samplePiece(fx.collarLong)] as AppState['pieces'] };
    mount(s);
    expect(text('total-moving')).toBe('192.0 mm');
    const r = text('refusal-text')!;
    expect(r).toContain('Moving a notch cannot fix a different seam length');
    expect(r).toContain('Leave the paper pattern for review.');
    expect(r).toContain('Still differs:');
    expect((screen.getByTestId('apply-correction') as HTMLButtonElement).disabled).toBe(true);
  });

  it('unconfirmed intent is labelled an observation', () => {
    mount({ ...initialState(), intentConfirmed: false });
    expect(screen.getByTestId('verdict').getAttribute('data-verdict')).toBe('observation');
    expect(screen.getByTestId('observation-label')).toBeTruthy();
    expect(text('refusal-text')).toContain('Leave the paper pattern for review.');
  });

  it('swap reference negates the residuals; reversed walk reads early from front', () => {
    mount();
    click('swap-reference');
    expect(text('mismatch-text')).toBe('On Neckline, the shoulder mark is 12.0 mm early, measured from center back.');
    click('swap-reference');
    click('direction-toggle');
    expect(text('mismatch-text')).toBe('On Collar, the shoulder mark is 12.0 mm early, measured from front.');
  });
});

describe('workbench: fix cycle 1', () => {
  it('opens on the static result: the dimension line and 12 mm tag show before anything is pressed', () => {
    mount();
    expect(screen.getByTestId('dimension-label').textContent).toContain('12.0 mm');
    expect(screen.getByTestId('stop-text')).toBeTruthy();
    expect(screen.getByTestId('walk-the-seam').textContent).toBe('Walk the seam');
  });

  it('edge labels hang inward so "Center back" is not cut off', () => {
    const { container } = mount();
    const first = container.querySelector('.wb-lbl') as HTMLElement;
    expect(first.textContent).toBe('Center back');
    expect(first.style.getPropertyValue('--tx')).toBe('-8%');
  });

  it('keeps the residual and offset columns and drops the status column', () => {
    mount();
    const heads = Array.from(screen.getByTestId('interval-table').querySelectorAll('thead th')).map((h) => h.textContent);
    expect(heads.some((h) => /Interval residual/.test(h!))).toBe(true);
    expect(heads.some((h) => /Offset from/.test(h!))).toBe(true);
    expect(heads).not.toContain('Status');
    expect(screen.getByTestId('totals-status').textContent).toContain('Totals compatible');
    expect(screen.getByTestId('interval-row-0').getAttribute('data-out')).toBe('true');
  });

  it('example picker loads each case with its ease declared', () => {
    mount();
    const pick = (v: string) => fireEvent.change(screen.getByTestId('example-select'), { target: { value: v } });
    pick('ease');
    expect(text('total-moving')).toBe('186.0 mm');
    expect((screen.getByTestId('ease-input-0') as HTMLInputElement).value).toBe('6');
    expect(text('residual-0')).toBe('0.0 mm');
    expect(screen.getByTestId('verdict').getAttribute('data-verdict')).toBe('match');
    click('intent-confirmed');
    expect(screen.getByTestId('verdict').getAttribute('data-verdict')).toBe('match');
    setNum('ease-input-0', '0');
    expect(text('residual-0')).toBe('+6.0 mm');
    pick('totalMismatch');
    expect(text('total-moving')).toBe('192.0 mm');
    expect(text('refusal-text')).toContain('Moving a notch cannot fix a different seam length');
    pick('signature');
    expect(text('total-moving')).toBe('180.0 mm');
    expect(text('residual-0')).toBe('+12.0 mm');
  });

  it('un-confirming intent on the ease example turns the verdict into an observation', () => {
    mount();
    fireEvent.change(screen.getByTestId('example-select'), { target: { value: 'ease' } });
    expect(screen.getByTestId('verdict').getAttribute('data-verdict')).toBe('match');
    setNum('ease-input-0', '0');
    click('intent-confirmed');
    expect(screen.getByTestId('verdict').getAttribute('data-verdict')).toBe('observation');
  });
});
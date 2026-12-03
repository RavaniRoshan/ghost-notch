import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { AppStateProvider, useDispatch } from '../state';
import { ImportScreen } from './index';

function Harness() {
  const dispatch = useDispatch();
  useEffect(() => dispatch({ type: 'START_IMPORT' }), [dispatch]);
  return <ImportScreen />;
}
const mount = () =>
  render(
    <AppStateProvider>
      <Harness />
    </AppStateProvider>,
  );

afterEach(cleanup);

describe('ImportScreen', () => {
  it('exposes the contract test ids, notices and estimate label', () => {
    mount();
    for (const id of [
      'import-file-a', 'import-file-b', 'trace-canvas-a', 'trace-canvas-b', 'scale-mm-a', 'scale-mm-b', 'starts-at-a', 'starts-at-b',
      'place-notch-a', 'place-notch-b', 'trace-undo', 'trace-zoom-in', 'trace-zoom-out', 'trace-step-up', 'trace-step-down', 'trace-step-left',
      'trace-step-right', 'confirm-start', 'tilted-notice', 'estimate-label', 'import-open-workbench', 'import-start-over',
    ]) expect(screen.getByTestId(id), id).toBeTruthy();
    expect(screen.getByLabelText('Choose image for Reference piece')).toBeTruthy();
    expect(screen.getAllByLabelText('Known distance between the scale points (mm)')).toHaveLength(2);
    expect(screen.getByTestId('tilted-notice').textContent).toMatch(/flat scan/i);
    expect(screen.queryByTestId('import-error')).toBeNull();
  });

  it('an unsupported file shows an alert with a recovery hint', () => {
    mount();
    const file = new File(['%PDF'], 'pattern.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByTestId('import-file-a'), { target: { files: [file] } });
    const err = screen.getByTestId('import-error');
    expect(err.getAttribute('role')).toBe('alert');
    expect(err.textContent).toMatch(/pattern\.pdf/);
    expect(err.textContent).toMatch(/jpg or \.png/i);
  });


  it('a step button with no point selected explains what to do', () => {
    mount();
    fireEvent.click(screen.getByTestId('trace-step-left'));
    expect(screen.getByTestId('import-error').textContent).toMatch(/No point is selected/);
  });
});

describe('ImportScreen: scale errors and the Open button', () => {
  it('Open in workbench is disabled with a reason until the checklist is complete', () => {
    mount();
    const open = screen.getByTestId('import-open-workbench') as HTMLButtonElement;
    expect(open.disabled).toBe(true);
    expect(screen.getByTestId('open-disabled-reason').textContent).toMatch(/has no image/);
  });
});
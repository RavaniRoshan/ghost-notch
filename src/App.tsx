import { Workbench } from './workbench';
import { ImportScreen } from './import';
import { PrintScreen } from './print';
import { AppStateProvider, useAppState } from './state';
import { LICENCE_HREF, STRINGS } from './shared';

/** App shell. FROZEN: owns the screen switch and the licence footer. No router, no URL state. */
function Screens() {
  const { screen } = useAppState();
  return (
    <main className="gn-main" data-testid="screen" data-screen={screen}>
      {screen === 'workbench' && <Workbench />}
      {screen === 'import' && <ImportScreen />}
      {screen === 'print' && <PrintScreen />}
    </main>
  );
}

export function App() {
  return (
    <AppStateProvider>
      <div className="gn-app">
        <Screens />
        <footer className="gn-footer">
          Ghost Notch is free software.{' '}
          <a href={LICENCE_HREF} target="_blank" rel="noreferrer" data-testid="licence-link">
            {STRINGS.licence}
          </a>
          {' · '}
          <a href={`${import.meta.env.BASE_URL}LICENSE.txt`} data-testid="licence-text-link">
            Licence text
          </a>
        </footer>
      </div>
    </AppStateProvider>
  );
}

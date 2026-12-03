import { Workbench } from './workbench';
import { ImportScreen } from './import';
import { PrintScreen } from './print';
import { AppStateProvider, useAppState } from './state';
import { APP_NAME, LICENCE_HREF, STRINGS } from './shared';

/** The three steps of the job, in order. The cue is a status, not navigation: each screen has its own buttons. */
const STEPS = [
  { screen: 'import', label: 'Scan and trace' },
  { screen: 'workbench', label: 'Check and correct' },
  { screen: 'print', label: 'Print the fix' },
] as const;

/** Brand mark: a paper piece, its translucent ghost, and the notch that does not line up. */
function BrandMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M3 9c6-4 12-4 18 1v10c-6-5-12-5-18-1z" fill="#f4ead5" />
      <path d="M8 6c6-3 11-2 17 3v10c-6-5-11-6-17-3z" fill="rgba(190,215,255,0.55)" stroke="#cfe1ff" strokeWidth="1.2" />
      <path d="M12 8.5 15 14h-6z" fill="#2b2118" />
      <path d="M19 12.5 22 18h-6z" fill="none" stroke="#e8344f" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function AppBar({ screen }: { screen: (typeof STEPS)[number]['screen'] }) {
  return (
    <header className="gn-appbar gn-nav" data-testid="app-bar">
      <div className="gn-appbar-in">
        <span className="gn-brand">
          <BrandMark />
          {APP_NAME}
        </span>
        <ol className="gn-steps" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s.screen} className="gn-step" aria-current={s.screen === screen ? 'step' : undefined}>
              <span className="gn-step-n" aria-hidden="true">{i + 1}</span>
              <span className="gn-step-l">{s.label}</span>
            </li>
          ))}
        </ol>
      </div>
    </header>
  );
}

/** App shell. Owns the screen switch, the app bar with the step cue, and the licence footer. No router, no URL state. */
function Screens() {
  const { screen, ui } = useAppState();
  return (
    <div className="gn-app" data-reduced={ui.reducedMotion === true ? 'true' : undefined}>
      <a className="gn-skip gn-nav" href="#gn-main">Skip to main content</a>
      <AppBar screen={screen} />
      <main className="gn-main" id="gn-main" tabIndex={-1} data-testid="screen" data-screen={screen}>
        {screen === 'workbench' && <Workbench />}
        {screen === 'import' && <ImportScreen />}
        {screen === 'print' && <PrintScreen />}
      </main>
      <footer className="gn-footer">
        Ghost Notch is free software.{' '}
        <a href={LICENCE_HREF} target="_blank" rel="noreferrer" data-testid="licence-link">
          {STRINGS.licence}
        </a>
        {' \u00B7 '}
        <a href={`${import.meta.env.BASE_URL}LICENSE.txt`} data-testid="licence-text-link">
          Licence text
        </a>
      </footer>
    </div>
  );
}

export function App() {
  return (
    <AppStateProvider>
      <Screens />
    </AppStateProvider>
  );
}

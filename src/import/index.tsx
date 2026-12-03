import { useEffect, useRef, useState } from 'react';
import { STRINGS } from '../shared';
import { selectInput, useAppState, useDispatch } from '../state';
import type { PieceInput } from '../state';
import { PiecePanel } from './PiecePanel';
import type { PanelHandle } from './PiecePanel';
import { checkFile, emptyDraft, readiness, rebuildPiece } from './ops';
import type { Draft, Problem } from './ops';
import './import.css';

/** Drafts (object URLs, scale points, notch spot) outlive the screen so a trip to the workbench keeps the images. */
let stored: Draft[] | null = null;

const SAMPLES = [
  { file: 'sample-scan-a.png', label: 'Download sample scan A (PNG)', id: 'a' },
  { file: 'sample-scan-b.png', label: 'Download sample scan B (PNG)', id: 'b' },
  { file: 'sample-pair.json', label: 'Download the sample answer key (JSON)', id: 'json' },
] as const;

function loadSize(url: string): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im.naturalWidth > 0 && im.naturalHeight > 0 ? { w: im.naturalWidth, h: im.naturalHeight } : null);
    im.onerror = () => resolve(null);
    im.src = url;
  });
}

export function ImportScreen() {
  const state = useAppState();
  const dispatch = useDispatch();
  const [drafts, setDrafts] = useState<Draft[]>(() => state.pieces.map((p, i) => (stored && stored[i] && p.image ? stored[i]! : emptyDraft())));
  const [problem, setProblem] = useState<Problem | null>(null);
  const [startConfirmed, setStartConfirmed] = useState(false);
  const [step, setStep] = useState(1);
  const [active, setActive] = useState<0 | 1>(0);
  const [names, setNames] = useState<string[] | null>(null);
  const refs = [useRef<PanelHandle>(null), useRef<PanelHandle>(null)];
  const live = useRef({ state, drafts });
  live.current = { state, drafts };

  useEffect(() => {
    if (state.pieces[0].source !== 'imported') dispatch({ type: 'START_IMPORT' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    stored = drafts;
  }, [drafts]);

  const edit = (idx: number, dp: Partial<Draft>, pp: Partial<PieceInput>) => {
    const { state: s, drafts: ds } = live.current;
    const r = rebuildPiece(s.pieces[idx]!, { ...ds[idx]!, ...dp }, pp);
    const next = ds.slice();
    next[idx] = r.draft;
    live.current = { state: s, drafts: next };
    setDrafts(next);
    dispatch({ type: 'SET_PIECE', piece: r.piece });
    if (r.notice) setProblem(r.notice);
  };

  const onFile = async (idx: number, file: File) => {
    const bad = checkFile(file);
    if (bad) {
      setProblem(bad);
      return;
    }
    const url = URL.createObjectURL(file);
    const size = await loadSize(url);
    if (!size) {
      URL.revokeObjectURL(url);
      setProblem({ code: 'unreadable_image', message: `"${file.name}" could not be read as an image.`, hint: 'The file may be damaged. Export it again as a JPG or PNG and choose it again.' });
      return;
    }
    const old = live.current.drafts[idx]!.url;
    if (old) URL.revokeObjectURL(old);
    setProblem(null);
    setStartConfirmed(false);
    const piece = live.current.state.pieces[idx]!;
    const r = rebuildPiece(piece, { ...emptyDraft(), url }, { image: { name: file.name, widthPx: size.w, heightPx: size.h }, tracePx: [], startsAt: 'first' });
    const next = live.current.drafts.slice();
    next[idx] = r.draft;
    live.current = { state: live.current.state, drafts: next };
    setDrafts(next);
    dispatch({ type: 'SET_PIECE', piece: r.piece });
  };

  const startOver = () => {
    for (const d of live.current.drafts) if (d.url) URL.revokeObjectURL(d.url);
    stored = null;
    setDrafts([emptyDraft(), emptyDraft()]);
    setProblem(null);
    setStartConfirmed(false);
    setNames(null);
    dispatch({ type: 'START_IMPORT' });
  };

  /** Integration: the way back to the sample workbench without importing anything. */
  const backToSample = () => {
    for (const d of live.current.drafts) if (d.url) URL.revokeObjectURL(d.url);
    stored = null;
    dispatch({ type: 'START_OVER' });
  };

  const missing = readiness(state.pieces, drafts, startConfirmed);

  const openWorkbench = () => {
    if (missing.length > 0) {
      setProblem(missing[0]!);
      return;
    }
    const inp = selectInput(state);
    if (!inp.ok) {
      setProblem({ code: 'not_ready', message: inp.error.message, hint: 'Fix the trace or notch it names, then try again.' });
      return;
    }
    setProblem(null);
    dispatch({ type: 'NAVIGATE', screen: 'workbench' });
  };

  const commitNames = () => {
    if (!names) return;
    const clean = names.map((n, i) => n.trim() || state.landmarks[i]!);
    if (clean.join('\u0000') !== state.landmarks.join('\u0000')) dispatch({ type: 'SET_LANDMARKS', names: clean });
    setNames(null);
  };
  const shownNames = names ?? state.landmarks;
  const act = refs[active]!;
  const base = import.meta.env.BASE_URL;
  const activeName = state.pieces[active]!.name;

  return (
    <div className="im-screen">
      <header className="im-head">
        <button type="button" className="gn-quiet im-back" data-testid="import-back" onClick={backToSample}>Back to the sample</button>
        <h1>{STRINGS.checkMyPattern}</h1>
        <p className="im-lead">
          Load a flat scan or digital crop of each piece (JPG or PNG). Your images stay in this browser and are never uploaded.
        </p>
        <ol className="im-flow" aria-label="For each piece">
          <li><strong>Set the scale</strong><span>Click the two ends of a known distance, such as a ruler.</span></li>
          <li><strong>Trace the line</strong><span>Click along the stitching line, end to end.</span></li>
          <li><strong>Place the notch</strong><span>Click the notch that should meet its partner.</span></li>
        </ol>
        <div className="im-notes">
          <p className="im-notice" data-testid="tilted-notice">{STRINGS.tiltedPhoto}</p>
          <p className="im-notice" data-testid="estimate-label">{STRINGS.estimate}</p>
          <p className="im-notice im-dim">Design intent is unconfirmed on imports: no ease is assumed, so differences are shown as observations until you confirm intent in the workbench.</p>
        </div>
        <p className="im-row im-samples">
          <span className="im-dim">No scan to hand? Try the samples:</span>
          {SAMPLES.map((s) => (
            <a key={s.id} className="im-link" href={`${base}samples/${s.file}`} download data-testid={`download-sample-${s.id}`}>
              {s.label}
            </a>
          ))}
        </p>
      </header>
      {problem && (
        <div className="im-error" role="alert" data-testid="import-error" data-code={problem.code}>
          <p>
            <strong>{problem.message}</strong> <span>{problem.hint}</span>
          </p>
          <button type="button" onClick={() => setProblem(null)}>Dismiss</button>
        </div>
      )}

      <div className="im-toolbar" role="group" aria-label={`Image tools, acting on ${activeName}`}>
        <span className="im-acting">Acting on: <strong>{activeName}</strong></span>
        <span className="im-tool-group"><button type="button" data-testid="trace-undo" onClick={() => act.current?.undoPoint()}>Undo last point</button></span>
        <span className="im-tool-group"><button type="button" data-testid="trace-zoom-in" onClick={() => act.current?.zoomIn()}>Zoom in</button>
        <button type="button" data-testid="trace-zoom-out" onClick={() => act.current?.zoomOut()}>Zoom out</button></span>
        <span className="im-tool-group"><button type="button" data-testid="trace-step-up" aria-label="Move selected point up" onClick={() => act.current?.nudge(0, -1)}>Up</button>
        <button type="button" data-testid="trace-step-down" aria-label="Move selected point down" onClick={() => act.current?.nudge(0, 1)}>Down</button>
        <button type="button" data-testid="trace-step-left" aria-label="Move selected point left" onClick={() => act.current?.nudge(-1, 0)}>Left</button>
        <button type="button" data-testid="trace-step-right" aria-label="Move selected point right" onClick={() => act.current?.nudge(1, 0)}>Right</button></span>
        <span className="im-tool-group im-step"><label htmlFor="im-step">Step (image px)</label>
        <input
          id="im-step"
          type="number"
          min="0.1"
          step="any"
          data-testid="nudge-size"
          value={step}
          onChange={(e) => setStep(Number(e.target.value) > 0 ? Number(e.target.value) : 1)}
        /></span>
      </div>

      <div className="im-panels">
        {state.pieces.map((p, i) => (
          <PiecePanel
            key={p.id}
            ref={refs[i]}
            id={i === 0 ? 'a' : 'b'}
            piece={p}
            draft={drafts[i]!}
            step={step}
            onActivate={() => setActive(i as 0 | 1)}
            onProblem={setProblem}
            onEdit={(dp, pp) => edit(i, dp, pp)}
            onFile={(f) => void onFile(i, f)}
            onStartsAt={(v) => {
              setStartConfirmed(false);
              dispatch({ type: 'SET_STARTS_AT', pieceId: p.id, startsAt: v });
            }}
          />
        ))}
      </div>

      <section className="im-panel im-final" aria-label="Landmarks">
        <h2 className="im-panel-title">Shared landmarks</h2>
        <div className="im-row">
          {shownNames.map((n, i) => (
            <label key={i} className="im-name">
              {i === 0 ? 'Start landmark name' : i === shownNames.length - 1 ? 'End landmark name' : 'Notch landmark name'}
              <input type="text" data-testid={`landmark-name-${i}`} value={n} onChange={(e) => setNames(shownNames.map((x, j) => (j === i ? e.target.value : x)))} onBlur={commitNames} />
            </label>
          ))}
        </div>
        <label className="im-check">
          <input type="checkbox" data-testid="confirm-start" checked={startConfirmed} onChange={(e) => setStartConfirmed(e.target.checked)} />
          Both pieces start at the same landmark
        </label>
        <ul className="im-todo" id="im-checklist" data-testid="import-checklist" aria-live="polite">
          {missing.length === 0 ? <li className="im-ok">Ready: both pieces are set up.</li> : missing.map((m, i) => <li key={i}>{m.message}</li>)}
        </ul>
        <div className="im-row">
          <button type="button" className="gn-primary" data-testid="import-open-workbench" disabled={missing.length > 0} aria-describedby="im-checklist" onClick={openWorkbench}>Open in workbench</button>
          {missing.length > 0 && <span className="im-dim" data-testid="open-disabled-reason">Not ready yet: {missing[0]!.message}</span>}
          <button type="button" data-testid="import-start-over" onClick={startOver}>Start over</button>
        </div>
      </section>
    </div>
  );
}

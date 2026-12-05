import { useEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { describeMismatch, formatMm, formatSignedMm, pathLength } from '../geometry';
import {
  canRedo,
  canUndo,
  isModified,
  movingPiece,
  referencePiece,
  selectDerived,
  useAppState,
  useDispatch,
} from '../state';
import { STRINGS } from '../shared';
import { Figure } from './Figure';
import { NumberField } from './NumberField';
import './workbench.css';

/** Walking speed of the ghost, mm per second. */
const SPEED = 45;

function systemPrefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Phones start with the rules folded away to keep the page short. */
function isNarrow(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 640px)').matches;
}

/** Column header with a short form for mid widths; the full name stays in the text for screen readers. */
function Hd({ full, short }: { full: string; short: string }) {
  return <><span className="wb-h-full">{full}</span><span className="wb-h-short" aria-hidden="true">{short}</span></>;
}

const VERDICT_TEXT = { match: 'Match', mismatch: 'Mismatch', observation: 'Observation' } as const;

export function Workbench() {
  const s = useAppState();
  const dispatch = useDispatch();
  const dv = selectDerived(s);
  const ref = referencePiece(s);
  const mov = movingPiece(s);
  const reduced = s.ui.reducedMotion ?? systemPrefersReducedMotion();
  const input = dv.input.ok ? dv.input.value : null;
  const analysis = dv.analysis;
  const L = input ? pathLength(input.reference.path) : 0;
  const fm = analysis?.firstMismatch ?? null;
  const target = fm ? fm.refD : L;
  const [selected, setSelected] = useState(0);
  const [rulesOpen, setRulesOpen] = useState(() => !isNarrow());
  const [fineOpen, setFineOpen] = useState(() => !isNarrow());

  // One playhead: the animation and the scrubber both write it through SET_PLAYHEAD.
  const playhead = Math.min(s.ui.playhead, L);
  useEffect(() => {
    if (!s.ui.playing) return;
    let pos = Math.min(s.ui.playhead, target);
    let last: number | null = null;
    let raf = 0;
    const tick = (t: number) => {
      if (last !== null) pos = Math.min(pos + (Math.max(t - last, 0) / 1000) * SPEED, target);
      last = t;
      dispatch({ type: 'SET_PLAYHEAD', d: pos });
      if (pos >= target) dispatch({ type: 'SET_PLAYING', playing: false });
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ui.playing, target, dispatch]);

  // Opening frame (and any new measurement): show the static result, the gap and its dimension, at the stop.
  // Walk the seam still restarts at 0 and animates. Reduced motion also stops a running walk.
  useEffect(() => {
    if (!input) return;
    if (reduced) dispatch({ type: 'SET_PLAYING', playing: false });
    if (reduced || !s.ui.playing) dispatch({ type: 'SET_PLAYHEAD', d: target });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, s.revision, target, !!input]);

  const walk = () => {
    if (reduced) {
      dispatch({ type: 'SET_PLAYING', playing: false });
      dispatch({ type: 'SET_PLAYHEAD', d: target });
    } else {
      dispatch({ type: 'SET_PLAYHEAD', d: 0 });
      dispatch({ type: 'SET_PLAYING', playing: true });
    }
  };
  const togglePause = () => {
    if (s.ui.playing) dispatch({ type: 'SET_PLAYING', playing: false });
    else if (reduced) dispatch({ type: 'SET_PLAYHEAD', d: target });
    else {
      if (playhead >= target - 1e-9) dispatch({ type: 'SET_PLAYHEAD', d: 0 });
      dispatch({ type: 'SET_PLAYING', playing: true });
    }
  };
  const scrub = (d: number) => {
    dispatch({ type: 'SET_PLAYING', playing: false });
    dispatch({ type: 'SET_PLAYHEAD', d: Math.min(Math.max(d, 0), L) });
  };
  const onScrubKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const big = e.shiftKey ? 10 : 1;
    const moves: Record<string, number | undefined> = {
      ArrowLeft: playhead - big, ArrowDown: playhead - big, ArrowRight: playhead + big, ArrowUp: playhead + big,
      PageDown: playhead - 10, PageUp: playhead + 10, Home: 0, End: L,
    };
    const next = moves[e.key];
    if (next === undefined) return;
    e.preventDefault();
    scrub(next);
  };

  const anyImport = s.pieces.some((p) => p.source === 'imported');
  const exampleValue = anyImport ? '' : s.pieces.some((p) => p.id === 'collarEase') ? 'ease' : s.pieces.some((p) => p.id === 'collarLong') ? 'totalMismatch' : 'signature';
  const error = s.lastError && (
    <div role="alert" className="wb-alert" data-testid="workbench-error">
      <span>{s.lastError.message}</span>
      <button type="button" onClick={() => dispatch({ type: 'DISMISS_ERROR' })}>Dismiss</button>
    </div>
  );

  const header = (
    <header className="wb-head">
      <h1 className="wb-title">Seam check</h1>
      <div className="wb-head-actions">
        <label className="wb-example">
          <span>Example</span>
          <select
            data-testid="example-select"
            aria-label="Example"
            value={exampleValue}
            onChange={(e) => dispatch({ type: 'LOAD_CASE', caseId: e.target.value as 'signature' | 'ease' | 'totalMismatch' })}
          >
            {exampleValue === '' && <option value="" disabled>Your pattern</option>}
            <option value="signature">Cloak collar, no ease (12 mm late)</option>
            <option value="ease">Cloak collar, +6 ease declared</option>
            <option value="totalMismatch">Collar 12 mm too long</option>
          </select>
        </label>
        <button type="button" data-testid="check-my-pattern" onClick={() => dispatch({ type: 'START_IMPORT' })}>{STRINGS.checkMyPattern}</button>
        <button type="button" className="gn-quiet" data-testid="start-over" onClick={() => dispatch({ type: 'START_OVER' })}>{STRINGS.startOver}</button>
      </div>
    </header>
  );

  if (!input || !analysis) {
    return (
      <div className="wb">
        {header}
        <p className="wb-note" role="status" data-testid="mismatch-text">{dv.input.ok ? '' : dv.input.error.message}</p>
        {error}
        {anyImport && <p data-testid="estimate-label" className="wb-note">{STRINGS.estimate}</p>}
      </div>
    );
  }

  const desc = describeMismatch(input, analysis);
  const sug = dv.suggestion;
  const lm = input.landmarks;
  const start = lm[0]!;
  const end = lm[lm.length - 1]!;
  const rows = analysis.rows;
  const t = analysis.totals;
  const modified = isModified(s);
  const orig = dv.originalAnalysis;
  const showCompare = s.compare && modified && orig;
  const sel = Math.min(selected, Math.max(input.moving.notches.length - 1, 0));
  const refusedText = sug && sug.status === 'refused' ? sug.text : null;
  const mismatchText = desc ? desc.text : refusedText ?? 'Every mark is within tolerance. The pieces meet where they should.';
  const equalTotalsHide = t.compatible && rows.some((r) => !r.withinTolerance || Math.abs(r.cumOffset) > s.tolerance + 1e-9);
  const easeIndex = (i: number) => (s.walkReversed ? rows.length - 1 - i : i);
  const atStop = !!fm && Math.abs(playhead - fm.refD) < 0.5;

  const verdictGlyph = analysis.verdict === 'match' ? '\u25CF ' : analysis.verdict === 'mismatch' ? '\u25B2 ' : '\u25C6 ';

  return (
    <div className="wb">
      {header}
      {error}

        <section className="wb-readout" aria-label="Result" data-testid="readout" data-verdict={analysis.verdict}>
          <p className="wb-verdict" data-testid="verdict" data-verdict={analysis.verdict}>
            <span aria-hidden="true">{verdictGlyph}</span>
            {VERDICT_TEXT[analysis.verdict]}
          </p>
          <p className="wb-mismatch" data-testid="mismatch-text" role="status">{mismatchText}</p>
          <div className="wb-totals">
            <div className="wb-total">
              <span className="wb-total-name">{input.reference.name} seam</span>
              <strong data-testid="total-reference">{formatMm(t.ref)}</strong>
            </div>
            <div className="wb-total">
              <span className="wb-total-name">{input.moving.name} seam</span>
              <strong data-testid="total-moving">{formatMm(t.moving)}</strong>
            </div>
            <div className="wb-total wb-gap" data-state={desc ? desc.direction : 'none'}>
              <span className="wb-total-name">{desc ? `Gap at the ${desc.mark.toLowerCase()} mark` : 'Gap at the marks'}</span>
              <strong data-testid="gap-value">{desc ? formatMm(desc.mm) : 'None'}</strong>
              <span className="wb-total-sub">{desc ? `${desc.piece} is ${desc.direction}` : 'Every mark is within tolerance'}</span>
            </div>
          </div>
          {analysis.verdict === 'observation' && <p className="wb-note" data-testid="observation-label">{STRINGS.observation}</p>}
          {analysis.verdict === 'observation' && !s.intentConfirmed && <p className="wb-note" data-testid="intent-hint">To treat this as a fault, open "Rules, reference and direction" and tick "I confirm this ease is intended".</p>}
          {anyImport && <p className="wb-note" data-testid="estimate-label">{STRINGS.estimate}</p>}
          <button type="button" className="gn-primary wb-walk" data-testid="walk-the-seam" onClick={walk}>{STRINGS.walkTheSeam}</button>
        </section>

      <div className="wb-main">
        <section className="wb-stage" aria-label="Walk">
          <Figure
            input={input}
            original={dv.original.ok ? dv.original.value : input}
            analysis={analysis}
            refPiece={ref}
            movPiece={mov}
            refFlipped={(ref.startsAt === 'last') !== s.walkReversed}
            movFlipped={(mov.startsAt === 'last') !== s.walkReversed}
            playhead={playhead}
            pendingNewD={s.pending ? s.pending.newD : null}
            modified={modified}
            compare={s.compare}
            mismatch={desc}
          />
          <div className="wb-controls">
            <div className="wb-transport">
              <button type="button" data-testid="pause" onClick={togglePause}>{s.ui.playing ? 'Pause' : 'Play'}</button>
              <button type="button" data-testid="replay" onClick={walk}>Replay</button>
              <button type="button" data-testid="show-results" onClick={() => scrub(target)}>Show results</button>
              <label className="wb-check">
                <input type="checkbox" data-testid="reduced-motion" checked={reduced} onChange={(e) => dispatch({ type: 'SET_REDUCED_MOTION', value: e.target.checked })} />
                Reduce motion
              </label>
            </div>
            <label className="wb-scrub">
              <span className="wb-scrub-name">Travel along the seam</span>
              <input
                type="range"
                data-testid="scrubber"
                aria-label="Travel along the seam"
                min={0}
                max={L}
                step={0.1}
                value={playhead}
                aria-valuetext={formatMm(playhead)}
                onChange={(e) => scrub(Number(e.target.value))}
                onKeyDown={onScrubKey}
              />
              <output data-testid="playhead-value">{formatMm(playhead)}</output>
            </label>
          </div>
          {atStop && desc && (
            <p className="wb-stop" data-testid="stop-text">
              <span aria-hidden="true">{'\u25B2 '}</span>
              Stopped at the {desc.mark.toLowerCase()} mark of {input.reference.name}: {desc.piece} is {formatMm(desc.mm)} {desc.direction} here.
            </p>
          )}
        </section>

        <section className="wb-panel wb-intervals" aria-label="Intervals between marks">
          <h2 className="wb-h2">Intervals between marks</h2>
          {equalTotalsHide && (
            <p className="wb-note wb-hide" data-testid="equal-totals-note">
              The two seam totals agree ({formatMm(t.ref)} and {formatMm(t.moving)}), so a length check passes. The intervals do not:{' '}
              {rows.map((r) => `${r.name} ${formatSignedMm(r.residual)}`).join(', ')}. The error cancels out over the whole seam.
            </p>
          )}
          <div className="wb-table-wrap" role="region" aria-label="Intervals table" tabIndex={0}>
            <table data-testid="interval-table" aria-label="Intervals" className="wb-table">
              <thead>
                <tr>
                  <th scope="col">Interval</th>
                  <th scope="col">{input.reference.name} (mm)</th>
                  <th scope="col">{input.moving.name} (mm)</th>
                  <th scope="col"><Hd full="Intended ease (mm)" short="Ease (mm)" /></th>
                  <th scope="col" title="Moving length minus reference length minus ease, for this interval only"><Hd full="Interval residual" short="Residual" /></th>
                  <th scope="col" title="Where the moving mark sits against the reference mark, measured from the start"><Hd full={`Offset from ${start}`} short="Offset" /></th>
                  {showCompare && <th scope="col"><Hd full="Original residual" short="Orig. resid." /></th>}
                  {showCompare && <th scope="col"><Hd full="Original offset" short="Orig. offset" /></th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const out = !r.withinTolerance || Math.abs(r.cumOffset) > s.tolerance + 1e-9;
                  return (
                    <tr key={i} data-testid={`interval-row-${i}`} data-out={out}>
                      <th scope="row">{r.name}<span className="gn-sr-only">{out ? ' (outside tolerance)' : ' (within tolerance)'}</span></th>
                      <td data-label={input.reference.name}>{formatMm(r.refLen)}</td>
                      <td data-label={input.moving.name}>{formatMm(r.movLen)}</td>
                      <td data-label="Intended ease (mm)">
                        <NumberField
                          testId={`ease-input-${i}`}
                          label={`Intended ease, ${r.name} (mm)`}
                          value={r.ease}
                          onCommit={(v) => dispatch({ type: 'SET_EASE', index: easeIndex(i), value: v })}
                        />
                      </td>
                      <td data-label="Interval residual" data-testid={`residual-${i}`}>{formatSignedMm(r.residual)}</td>
                      <td data-label={`Offset from ${start}`} data-testid={`offset-${i}`}>{formatSignedMm(r.cumOffset)}</td>
                      {showCompare && <td>{formatSignedMm(orig!.rows[i]!.residual)}</td>}
                      {showCompare && <td>{formatSignedMm(orig!.rows[i]!.cumOffset)}</td>}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr data-testid="totals-row">
                  <th scope="row">Total</th>
                  <td data-label={input.reference.name}>{formatMm(t.ref)}</td>
                  <td data-label={input.moving.name}>{formatMm(t.moving)}</td>
                  <td data-label="Intended ease (mm)">{formatSignedMm(t.ease)}</td>
                  <td data-label="Interval residual" data-testid="total-residual">{formatSignedMm(t.residual)}</td>
                  <td />
                  {showCompare && <td>{formatSignedMm(orig!.totals.residual)}</td>}
                  {showCompare && <td />}
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="wb-note" data-testid="totals-status">{t.compatible ? '\u25CF Totals compatible' : '\u25B2 Totals differ'}. {'\u25B2'} marks an interval outside tolerance.</p>
        </section>
      </div>
      <div className="wb-side">
        <section className="wb-panel wb-correct" aria-label="Correct the mark">
          <h2 className="wb-h2">Correct the {input.moving.name} mark</h2>
          {sug?.status === 'suggested' && (
            <p data-testid="suggestion-text" className="wb-suggest">
              <span aria-hidden="true">{'\u25CF '}</span>
              {sug.text} After the move: {sug.after.rows.map((r) => formatSignedMm(r.residual)).join(' and ')}.
            </p>
          )}
          {sug?.status === 'nothing_to_correct' && (
            <div className="wb-done">
              <p data-testid="suggestion-text" className="wb-suggest wb-suggest-ok">Nothing to correct.</p>
              {modified ? (
                <p className="wb-note">The marks now meet. Next: print the correction at actual size and mark it on your paper piece.</p>
              ) : (
                <>
                  <p className="wb-note">The marks meet where they should. Next: print the original pieces to repeat the paper test, or check your own pattern.</p>
                  <div className="wb-buttons">
                    <button type="button" onClick={() => dispatch({ type: 'START_IMPORT' })}>Try your own pattern</button>
                    <button type="button" onClick={() => dispatch({ type: 'NAVIGATE', screen: 'print' })}>Open the print page</button>
                  </div>
                </>
              )}
            </div>
          )}
          {sug?.status === 'refused' && (
            <div data-testid="refusal-text" role="status" className="wb-refusal">
              <p>{sug.text}{sug.reason === 'intent_unconfirmed' ? ' Leave the paper pattern for review.' : ''}</p>
              <p>Still differs: {sug.stillDiffers.map((r) => `${r.name} ${formatSignedMm(r.residual)}`).join(', ')}.</p>
            </div>
          )}
          {s.pending && sug?.status === 'suggested' && (
            <p className="wb-note" data-testid="preview-text">
              Preview only: the new mark is drawn at {formatMm(s.pending.newD)} from {start}. Nothing has changed yet.
            </p>
          )}

          <div className="wb-group" role="group" aria-label="Decide">
            <div className="wb-buttons">
              <button type="button" data-testid="preview-correction" disabled={sug?.status !== 'suggested'} onClick={() => dispatch({ type: 'PREVIEW_CORRECTION' })}>Preview correction</button>
              <button type="button" className="gn-primary" data-testid="apply-correction" disabled={sug?.status !== 'suggested'} onClick={() => dispatch({ type: 'APPLY_CORRECTION' })}>Apply correction</button>
            </div>
          </div>

          <details className="wb-group wb-fine" open={fineOpen} onToggle={(e) => setFineOpen(e.currentTarget.open)}>
            <summary className="wb-group-name">Fine-tune by hand</summary>
            <div className="wb-fields">
              {input.moving.notches.length > 1 && (
                <label className="wb-field">
                  <span>Mark to move</span>
                  <select value={sel} onChange={(e) => setSelected(Number(e.target.value))}>
                    {input.moving.notches.map((_, i) => <option key={i} value={i}>{lm[i + 1]}</option>)}
                  </select>
                </label>
              )}
              {input.moving.notches.map((d, i) => (
                <label key={i} className="wb-field">
                  <span>{input.moving.name} {lm[i + 1]} mark (mm from {start})</span>
                  <NumberField
                    testId={`notch-input-${i}`}
                    label={`${input.moving.name} ${lm[i + 1]} mark position (mm from ${start})`}
                    value={d}
                    onCommit={(v) => dispatch({ type: 'SET_NOTCH', index: i, d: v })}
                  />
                </label>
              ))}
              <div className="wb-step-pair">
                <button type="button" data-testid="notch-step-minus" aria-label={`Move mark 1 mm toward ${start}`} onClick={() => dispatch({ type: 'MOVE_NOTCH_BY', index: sel, delta: -1 })}>{'\u2212'}1 mm</button>
                <button type="button" data-testid="notch-step-plus" aria-label={`Move mark 1 mm toward ${end}`} onClick={() => dispatch({ type: 'MOVE_NOTCH_BY', index: sel, delta: 1 })}>+1 mm</button>
              </div>
            </div>
          </details>

          <div className="wb-group" role="group" aria-label="History and review">
            <p className="wb-group-name">History and review</p>
            <div className="wb-buttons">
              <button type="button" data-testid="undo" disabled={!canUndo(s)} onClick={() => dispatch({ type: 'UNDO' })}>Undo</button>
              <button type="button" data-testid="redo" disabled={!canRedo(s)} onClick={() => dispatch({ type: 'REDO' })}>Redo</button>
              <button type="button" data-testid="revert" disabled={!modified} onClick={() => dispatch({ type: 'REVERT' })}>Revert to original</button>
              <button type="button" data-testid="compare" aria-pressed={s.compare} onClick={() => dispatch({ type: 'SET_COMPARE', on: !s.compare })}>Compare with original</button>
              <button type="button" data-testid="rewalk" onClick={walk}>Walk again</button>
            </div>
            {s.compare && !modified && <p className="wb-note">Nothing has changed yet, so the working copy equals the original.</p>}
            {s.compare && modified && orig && (
              <p className="wb-note" data-testid="compare-text">
                Original: {orig.rows.map((r) => formatSignedMm(r.residual)).join(' and ')}. Working copy: {rows.map((r) => formatSignedMm(r.residual)).join(' and ')}.
              </p>
            )}
          </div>

          <div className="wb-next">
            <button type="button" className="gn-primary" data-testid="print-correction" disabled={!modified} onClick={() => dispatch({ type: 'NAVIGATE', screen: 'print' })}>{STRINGS.printCorrection}</button>
            {!modified && <span className="wb-note">Apply a correction first, then print it at actual size.</span>}
          </div>
        </section>

        <details className="wb-panel wb-setup" aria-label="Setup" open={rulesOpen} onToggle={(e) => setRulesOpen(e.currentTarget.open)}>
          <summary className="wb-h2 wb-summary">Rules, reference and direction</summary>
          <div className="wb-fields">
            <label className="wb-field">
              <span>Tolerance (mm)</span>
              <NumberField testId="tolerance-input" label="Tolerance (mm)" value={s.tolerance} min={0} onCommit={(v) => dispatch({ type: 'SET_TOLERANCE', value: v })} />
            </label>
            <label className="wb-check">
              <input type="checkbox" data-testid="intent-confirmed" checked={s.intentConfirmed} onChange={(e) => dispatch({ type: 'SET_INTENT_CONFIRMED', value: e.target.checked })} />
              I confirm this ease is intended
            </label>
          </div>
          <div className="wb-fields wb-fields-rule">
            <label className="wb-field">
              <span>Reference piece</span>
              <select data-testid="reference-select" aria-label="Reference piece" value={ref.id} onChange={(e) => dispatch({ type: 'SET_REFERENCE', pieceId: e.target.value })}>
                {s.pieces.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <button type="button" data-testid="swap-reference" onClick={() => dispatch({ type: 'SET_REFERENCE', pieceId: mov.id })}>Swap reference</button>
            <button
              type="button"
              role="switch"
              aria-checked={s.walkReversed}
              aria-label="Walk direction"
              aria-describedby="wb-dir"
              data-testid="direction-toggle"
              onClick={() => dispatch({ type: 'SET_WALK_REVERSED', reversed: !s.walkReversed })}
            >
              Walk direction: <span id="wb-dir">{start} to {end}</span>
            </button>
          </div>
        </details>      </div>
    </div>
  );
}

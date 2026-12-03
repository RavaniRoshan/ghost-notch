import { useEffect, useMemo, useState } from 'react';
import { SLIP, STRINGS, formatMm, pageCss, slipSafeArea } from '../shared';
import { PAGE_MM } from '../shared/page';
import type { PaperSize } from '../shared';
import { useAppState, useDispatch } from '../state';
import { BarSvg, DrawingSvg, OriginalSheetSvg } from './Sheets';
import { ORIGINAL_FILE, ORIGINAL_IDS, buildOriginal } from './originals';
import type { OriginalId } from './originals';
import { planSlip } from './slip';
import type { SlipPlan } from './slip';
import './print.css';

type Mode = 'slip' | 'originals';

/** Page frame: the paper at actual size with the safe area inside it. Slightly under the page height so it never spills to a 2nd sheet. */
function Page({ paper, testid, children }: { paper: PaperSize; testid?: string; children: React.ReactNode }) {
  const p = PAGE_MM[paper];
  const a = slipSafeArea(paper);
  return (
    <div
      className="pr-page"
      data-testid={testid}
      data-paper={paper}
      style={{ width: `${p.width}mm`, height: `${p.height - 1}mm` }}
    >
      <div
        className="pr-safe"
        data-testid={testid ? `${testid}-safe` : undefined}
        style={{ left: `${a.x}mm`, top: `${a.y}mm`, width: `${a.width}mm`, height: `${a.height}mm` }}
      >
        {children}
      </div>
    </div>
  );
}

const STEPS = [
  'Print this page at 100% (actual size). Turn off "Fit to page" or "Shrink to fit".',
  'Measure the 50 mm bar with a ruler. If it does not read 50 mm, do not use this slip: check the print scale and print again.',
  'Lay the original paper piece on the slip. Match its stitching line to the printed line, so the Reg 1 and Reg 2 references sit on the same points of the paper.',
  'Mark the new notch on the paper at the NEW mark (solid circle in a ring). Cross out the OLD mark (open square with a cross).',
  'Walk the seam again in Ghost Notch, or fit the two pieces together: the marks should now meet.',
];

function SlipSheet({ plan, paper }: { plan: Extract<SlipPlan, { kind: 'slip' }>; paper: PaperSize }) {
  const mv = plan.changes;
  return (
    <Page paper={paper} testid="slip">
      <h2 className="pr-title">Correction slip: {plan.piece}</h2>
      <p className="pr-sub">
        Moving piece: {plan.piece}. Reference piece: {plan.reference}. Marks measured along the stitching line from{' '}
        {plan.start}.
      </p>
      {plan.estimate && <p className="pr-note-line">{STRINGS.estimate}</p>}
      {plan.observation && <p className="pr-note-line">{STRINGS.observation}</p>}
      {plan.drawing && (
        <DrawingSvg
          d={plan.drawing}
          label={`${plan.piece} stitching line at actual size, ${plan.mode === 'full' ? 'whole line' : 'local patch around the repair'}, with old and new marks and two registration references`}
        />
      )}
      <div className="pr-bar-row">
        <BarSvg />
        <span>{STRINGS.calibrationBar}</span>
      </div>
      <div className="pr-move" data-testid="slip-movement">
        {mv.map((c) => (
          <p key={c.index}>
            <strong>
              Move the {c.landmark} mark {c.movement}
            </strong>{' '}
            (from {formatMm(c.oldD)} to {formatMm(c.newD)}, measured along the stitching line from {plan.start}).
          </p>
        ))}
      </div>
      {plan.limit && (
        <p className="pr-limit" data-testid="print-limit">
          {plan.limit}
        </p>
      )}
      <div className="pr-transfer" data-testid="transfer-instruction">
        <strong>{plan.mode === 'transfer' ? 'Transfer by measuring' : 'Or transfer by measuring'}</strong>
        {plan.transfer.map((t, i) => (
          <p key={i}>{t}</p>
        ))}
      </div>
      <ol className="pr-steps">
        {STEPS.map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ol>
    </Page>
  );
}

function OriginalPage({ id, paper }: { id: OriginalId; paper: PaperSize }) {
  const sheet = useMemo(() => buildOriginal(id), [id]);
  return (
    <Page paper={paper} testid="slip">
      <OriginalSheetSvg sheet={sheet} />
      <div className="pr-bar-row">
        <span>{STRINGS.calibrationBar}</span>
      </div>
      <ol className="pr-steps">
        <li>Print at 100% (actual size) with "Fit to page" off. Measure the 50 mm bar.</li>
        <li>Print both originals (neckline and collar) and cut each along its dashed cutting edge.</li>
        <li>Put the two stitching lines together at their Start (Center back) ends. Walk along the seam with a thumb on each.</li>
        <li>The collar notch (open square with a cross) is 84.0 mm from Center back and the neckline notch (solid triangle) is 72.0 mm. They are 12.0 mm apart.</li>
      </ol>
    </Page>
  );
}

export function PrintScreen() {
  const state = useAppState();
  const dispatch = useDispatch();
  const [mode, setMode] = useState<Mode>('slip');
  const [original, setOriginal] = useState<OriginalId>('collar');
  const paper = state.paper;

  useEffect(() => {
    let el = document.getElementById('gn-page');
    if (!el) {
      el = document.createElement('style');
      el.id = 'gn-page';
      document.head.appendChild(el);
    }
    el.textContent = pageCss(paper);
    return () => {
      document.getElementById('gn-page')?.remove();
    };
  }, [paper]);

  const plan = useMemo(() => planSlip(state), [state]);
  const base = import.meta.env.BASE_URL;
  const printable = mode === 'originals' || plan.kind === 'slip';

  return (
    <div className="pr-screen">
      <div className="pr-noprint pr-head">
        <div>
          <h1>Print the correction</h1>
          <p className="pr-lead">Print the slip at actual size, then use it to mark the new notch on your paper piece.</p>
        </div>
        <button type="button" className="gn-quiet" data-testid="back-to-workbench" onClick={() => dispatch({ type: 'NAVIGATE', screen: 'workbench' })}>
          Back to workbench
        </button>
      </div>

      <div className="pr-layout">
        <div className="pr-side">
          <ol className="pr-noprint pr-flow" aria-label="Three steps">
            <li><strong>Print at 100%</strong><span>Actual size. "Fit to page" off.</span></li>
            <li><strong>Measure 50 mm</strong><span>The bar on the slip must read 50 mm.</span></li>
            <li><strong>Mark your paper</strong><span>Lay the piece on the slip. Mark the new notch.</span></li>
          </ol>

          <p className="pr-noprint pr-reminder" data-testid="fit-to-page-reminder" role="note">
            {STRINGS.fitToPage}
          </p>

          <div className="pr-noprint pr-controls">
            <fieldset className="pr-fieldset">
              <legend>Paper size</legend>
              {(['A4', 'Letter'] as const).map((p) => (
                <label key={p} className="pr-radio">
                  <input
                    type="radio"
                    name="pr-paper"
                    data-testid={`paper-${p}`}
                    checked={paper === p}
                    onChange={() => dispatch({ type: 'SET_PAPER', paper: p })}
                  />
                  {p === 'A4' ? 'A4' : 'US Letter'}
                </label>
              ))}
            </fieldset>
            <fieldset className="pr-fieldset">
              <legend>What to print</legend>
              <label className="pr-radio">
                <input type="radio" name="pr-mode" checked={mode === 'slip'} onChange={() => setMode('slip')} data-testid="mode-slip" />
                Correction slip
              </label>
              <label className="pr-radio">
                <input type="radio" name="pr-mode" checked={mode === 'originals'} onChange={() => setMode('originals')} data-testid="mode-originals" />
                Original example pieces
              </label>
            </fieldset>
            {mode === 'originals' && (
              <fieldset className="pr-fieldset">
                <legend>Example piece</legend>
                {ORIGINAL_IDS.map((id) => (
                  <label key={id} className="pr-radio">
                    <input type="radio" name="pr-original" checked={original === id} onChange={() => setOriginal(id)} data-testid={`original-pick-${id}`} />
                    {id === 'neckline' ? 'Neckline' : 'Collar'}
                  </label>
                ))}
              </fieldset>
            )}
            <button type="button" className="gn-primary pr-go" data-testid="print-now" disabled={!printable} onClick={() => window.print()}>
              Print or save as PDF
            </button>
          </div>

          {mode === 'originals' && (
            <p className="pr-noprint pr-files">
              Files for printing anywhere (SVG, actual size, 50 mm bar):{' '}
              {ORIGINAL_IDS.map((id, i) => (
                <span key={id}>
                  {i > 0 && ' \u00B7 '}
                  <a href={`${base}printables/${ORIGINAL_FILE[id]}`} download data-testid={`printable-link-${id}`}>
                    {id === 'neckline' ? 'Neckline' : 'Collar'} ({ORIGINAL_FILE[id]})
                  </a>
                </span>
              ))}
            </p>
          )}

          {mode === 'slip' && plan.kind === 'unavailable' && (
            <div className="pr-noprint pr-empty" role="alert" data-testid="print-unavailable">
              <p>{plan.message}</p>
            </div>
          )}
          {mode === 'slip' && plan.kind === 'none' && (
            <div className="pr-noprint pr-empty" data-testid="print-no-correction">
              <p>
                <strong>{plan.message}</strong>
              </p>
              <p>{plan.hint}</p>
              <p>You can still print the original example pieces to repeat the paper test.</p>
            </div>
          )}
        </div>

        <div className="pr-main">
          {printable && (
            <>
              <p className="pr-noprint pr-previewlabel" id="pr-preview-label">
                Print preview, actual size ({paper === 'A4' ? 'A4, 210 x 297 mm' : 'US Letter, 215.9 x 279.4 mm'}). Scroll to see all of the page.
                Safe area {SLIP.safeWidthMm} x {SLIP.safeHeightMm} mm.
              </p>
              <div className="pr-preview" tabIndex={0} role="region" aria-labelledby="pr-preview-label">
                {mode === 'originals' ? (
                  <OriginalPage id={original} paper={paper} />
                ) : plan.kind === 'slip' ? (
                  <SlipSheet plan={plan} paper={paper} />
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
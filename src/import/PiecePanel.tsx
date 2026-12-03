import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { Pt } from '../geometry/types';
import type { PieceInput } from '../state';
import { clientToImage, fitView, imageToStage, panBy, zoomAbout } from './coords';
import type { View } from './coords';
import { addTracePoint, computeNotch, deriveScale, moveTracePoint, setScalePoint } from './ops';
import type { Draft, Problem, Res } from './ops';

export type Tool = 'scale' | 'trace' | 'notch';
type Sel = { kind: 'scale1' | 'scale2' | 'trace' | 'notch'; index: number } | null;

export interface PanelHandle {
  zoomIn(): void;
  zoomOut(): void;
  undoPoint(): void;
  nudge(dx: number, dy: number): void;
}

interface Props {
  id: 'a' | 'b';
  piece: PieceInput;
  draft: Draft;
  /** Image px per nudge step. */
  step: number;
  onActivate(): void;
  onProblem(p: Problem | null): void;
  /** Apply a draft patch and/or piece patch. The screen rebuilds scale and notch and dispatches. */
  onEdit(draft: Partial<Draft>, piece: Partial<PieceInput>): void;
  onFile(file: File): void;
  onStartsAt(v: 'first' | 'last'): void;
  /** Image tools for this piece, shown under its canvas. Only the active piece gets them, so each control exists once. */
  tools?: ReactNode;
}

export const PiecePanel = forwardRef<PanelHandle, Props>(function PiecePanel(props, ref) {
  const { id, piece, draft, step, onActivate, onProblem, onEdit, onFile, onStartsAt, tools } = props;
  const stageRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [userView, setUserView] = useState<View | null>(null);
  const [tool, setTool] = useState<Tool>('scale');
  const [sel, setSel] = useState<Sel>(null);
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean } | null>(null);
  const img = piece.image;

  useEffect(() => setUserView(null), [img?.name, img?.widthPx, img?.heightPx]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view: View = userView ?? (img ? fitView(size.w, size.h, img.widthPx, img.heightPx) : { scale: 1, tx: 0, ty: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;

  // Wheel zoom about the cursor. Native listener: React's onWheel is passive and cannot stop page scroll.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!img) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      setUserView(zoomAbout(viewRef.current, Math.pow(1.0015, -e.deltaY), e.clientX - r.left, e.clientY - r.top));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [img]);

  const sc = deriveScale(draft);
  const marker = useMemo(() => {
    if (!draft.notchRaw || piece.notches.length !== 1) return null;
    const n = computeNotch(piece, draft.notchRaw);
    return n.ok ? n.value.markerPx : null;
  }, [piece, draft.notchRaw]);

  const fail = (r: Res<unknown>): boolean => {
    if (r.ok) return false;
    onProblem(r.problem);
    return true;
  };

  /** Place or move the notch: refuse (with a specific reason) when it cannot be projected onto the trace. */
  const putNotch = (p: Pt) => {
    const tmp: PieceInput = { ...piece, scale: sc.ok ? sc.value : null };
    const n = computeNotch(tmp, p);
    if (fail(n)) return;
    if (n.ok) {
      onProblem(null);
      onEdit({ notchRaw: n.value.markerPx }, {});
      setSel({ kind: 'notch', index: 0 });
    }
  };

  const putScale = (which: 1 | 2, p: Pt) => {
    const r = setScalePoint(piece, p);
    if (fail(r)) return;
    onProblem(null);
    onEdit(which === 1 ? { scaleA: p } : { scaleB: p }, {});
    setSel({ kind: which === 1 ? 'scale1' : 'scale2', index: 0 });
  };

  const click = (p: Pt) => {
    if (!img) {
      onProblem({ code: 'no_image', message: 'There is no image yet.', hint: 'Choose a JPG or PNG for this piece first.' });
      return;
    }
    if (tool === 'scale') {
      let which: 1 | 2 = !draft.scaleA ? 1 : !draft.scaleB ? 2 : 1;
      if (draft.scaleA && draft.scaleB) {
        const da = Math.hypot(p.x - draft.scaleA.x, p.y - draft.scaleA.y);
        const db = Math.hypot(p.x - draft.scaleB.x, p.y - draft.scaleB.y);
        which = da <= db ? 1 : 2;
      }
      putScale(which, p);
    } else if (tool === 'trace') {
      const r = addTracePoint(piece, p);
      if (fail(r)) return;
      if (r.ok) {
        onProblem(null);
        onEdit({}, { tracePx: r.value });
        setSel({ kind: 'trace', index: r.value.length - 1 });
      }
    } else {
      putNotch(p);
    }
  };

  const nudgeSel = (s: Sel, dx: number, dy: number) => {
    if (!s) {
      onProblem({ code: 'not_ready', message: 'No point is selected.', hint: 'Click or Tab to a point marker on the image, then use the step buttons or the arrow keys.' });
      return;
    }
    const d = { x: dx * step, y: dy * step };
    if (s.kind === 'scale1' || s.kind === 'scale2') {
      const cur = s.kind === 'scale1' ? draft.scaleA : draft.scaleB;
      if (cur) putScale(s.kind === 'scale1' ? 1 : 2, { x: cur.x + d.x, y: cur.y + d.y });
    } else if (s.kind === 'trace') {
      const cur = piece.tracePx[s.index];
      if (!cur) return;
      const r = moveTracePoint(piece, s.index, { x: cur.x + d.x, y: cur.y + d.y });
      if (fail(r)) return;
      if (r.ok) {
        onProblem(null);
        onEdit({}, { tracePx: r.value });
      }
    } else if (marker) {
      putNotch({ x: marker.x + d.x, y: marker.y + d.y });
    }
  };

  useImperativeHandle(ref, () => ({
    zoomIn: () => setUserView(zoomAbout(viewRef.current, 1.5, size.w / 2, size.h / 2)),
    zoomOut: () => setUserView(zoomAbout(viewRef.current, 1 / 1.5, size.w / 2, size.h / 2)),
    undoPoint: () => {
      if (piece.tracePx.length === 0) {
        onProblem({ code: 'not_ready', message: 'There is no trace point to undo.', hint: 'Choose "Trace line" and click along the stitching line.' });
        return;
      }
      onProblem(null);
      onEdit({}, { tracePx: piece.tracePx.slice(0, -1) });
      setSel(null);
    },
    nudge: (dx, dy) => nudgeSel(sel, dx, dy),
  }));

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    onActivate();
    drag.current = { x: e.clientX, y: e.clientY, view: viewRef.current, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) > 5) d.moved = true;
    if (d.moved) setUserView(panBy(d.view, dx, dy));
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved || !stageRef.current) return;
    click(clientToImage(e.clientX, e.clientY, stageRef.current.getBoundingClientRect(), viewRef.current));
  };
  const onStageKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const pan: Record<string, [number, number]> = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] };
    const p = pan[e.key];
    if (p) {
      e.preventDefault();
      setUserView(panBy(viewRef.current, p[0], p[1]));
    } else if (e.key === '+' || e.key === '=') setUserView(zoomAbout(viewRef.current, 1.25, size.w / 2, size.h / 2));
    else if (e.key === '-') setUserView(zoomAbout(viewRef.current, 0.8, size.w / 2, size.h / 2));
  };

  const markerKey = (s: Exclude<Sel, null>) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const dir: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const v = dir[e.key];
    if (!v) return;
    e.preventDefault();
    e.stopPropagation();
    const k = e.shiftKey ? 10 : 1;
    setSel(s);
    nudgeSel(s, v[0] * k, v[1] * k);
  };

  const markerProps = (s: Exclude<Sel, null>, p: Pt, testid: string, label: string, cls: string) => {
    const q = imageToStage(p, view);
    const on = !!sel && sel.kind === s.kind && sel.index === s.index;
    return (
      <button
        key={testid}
        type="button"
        data-testid={testid}
        className={`im-marker ${cls}${on ? ' im-marker-on' : ''}`}
        style={{ left: q.x, top: q.y }}
        aria-label={label}
        aria-pressed={on}
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onFocus={() => {
          onActivate();
          setSel(s);
        }}
        onClick={() => setSel(s)}
        onKeyDown={markerKey(s)}
      />
    );
  };

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) onFile(f);
  };

  const poly = piece.tracePx.map((p) => imageToStage(p, view)).map((q) => `${q.x},${q.y}`).join(' ');
  const hasScale = sc.ok;

  return (
    <section className="im-panel" aria-label={piece.name} onFocusCapture={onActivate}>
      <h2 className="im-panel-title">{piece.name}</h2>
      <div className="im-row">
        <label className={img ? 'gn-sr-only' : 'im-file'}>
          Choose image for {piece.name}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg" data-testid={`import-file-${id}`} onChange={onPick} />
        </label>
        {img && (
          <button type="button" data-testid={`replace-image-${id}`} onClick={() => fileRef.current?.click()}>
            Replace image
          </button>
        )}
        {img && <span className="im-dim">{img.name} ({img.widthPx} x {img.heightPx} px)</span>}
      </div>

      <div className="im-row im-tools" role="group" aria-label={`Tools for ${piece.name}`}>
        <button type="button" data-testid={`tool-scale-${id}`} aria-pressed={tool === 'scale'} onClick={() => setTool('scale')}>Set scale</button>
        <button type="button" data-testid={`tool-trace-${id}`} aria-pressed={tool === 'trace'} onClick={() => setTool('trace')}>Trace line</button>
        <button type="button" data-testid={`place-notch-${id}`} aria-pressed={tool === 'notch'} onClick={() => setTool('notch')}>Place internal notch</button>
      </div>

      <div className="im-hint" aria-live="polite">
        {tool === 'scale' && 'Click the two ends of a known distance, such as a ruler or printed scale bar, then type its length in mm.'}
        {tool === 'trace' && 'Click along the stitching line from one end to the other. Use more points on a curve.'}
        {tool === 'notch' && 'Click the matching notch. It snaps to the nearest spot on your traced line.'}
      </div>

      <div
        ref={stageRef}
        className="im-stage"
        data-empty={img && draft.url ? undefined : 'true'}
        data-testid={`trace-canvas-${id}`}
        tabIndex={0}
        role="group"
        aria-label={`Image of ${piece.name}. Click to place points. Drag to pan. Arrow keys pan, plus and minus zoom.`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onKeyDown={onStageKey}
      >
        {img && draft.url ? (
          <img
            src={draft.url}
            alt={`Scan of ${piece.name}`}
            draggable={false}
            className="im-img"
            style={{ width: img.widthPx, height: img.heightPx, transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})` }}
          />
        ) : (
          <p className="im-empty">No image yet. Choose a JPG or PNG above.</p>
        )}
        {img && (
          <svg className="im-overlay" aria-hidden="true">
            {piece.tracePx.length > 1 && <polyline points={poly} className="im-trace" />}
            {draft.scaleA && draft.scaleB && (
              <line
                className="im-scaleline"
                x1={imageToStage(draft.scaleA, view).x}
                y1={imageToStage(draft.scaleA, view).y}
                x2={imageToStage(draft.scaleB, view).x}
                y2={imageToStage(draft.scaleB, view).y}
              />
            )}
          </svg>
        )}
        {img && draft.scaleA && markerProps({ kind: 'scale1', index: 0 }, draft.scaleA, `scale-point-${id}-1`, 'Scale point 1', 'im-m-scale')}
        {img && draft.scaleB && markerProps({ kind: 'scale2', index: 0 }, draft.scaleB, `scale-point-${id}-2`, 'Scale point 2', 'im-m-scale')}
        {img && piece.tracePx.map((p, i) => markerProps({ kind: 'trace', index: i }, p, `trace-point-${id}-${i}`, `Trace point ${i + 1}`, 'im-m-trace'))}
        {img && marker && markerProps({ kind: 'notch', index: 0 }, marker, `notch-marker-${id}`, 'Internal notch', 'im-m-notch')}
      </div>
      {tools}
      <p className="im-dim" aria-hidden="true">Zoom {Math.round((view.scale / (img ? fitView(size.w, size.h, img.widthPx, img.heightPx).scale || 1 : 1)) * 100)}% of fit</p>

      <div className="im-row">
        <label htmlFor={`im-mm-${id}`}>Known distance between the scale points (mm)</label>
        <input
          id={`im-mm-${id}`}
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          aria-invalid={!!img && !sc.ok && draft.mmText.trim() !== ''}
          data-testid={`scale-mm-${id}`}
          value={draft.mmText}
          onChange={(e) => {
            onProblem(null);
            onEdit({ mmText: e.target.value }, {});
          }}
        />
      </div>
      {img && !sc.ok && (draft.mmText.trim() !== '' || draft.scaleA || draft.scaleB) && (
        <p className="im-inline-error" role="alert" data-testid={`scale-error-${id}`}>
          <strong>{sc.problem.message}</strong> <span>{sc.problem.hint}</span>
        </p>
      )}
      <div className="im-row">
        <label htmlFor={`im-start-${id}`}>Start of line is at</label>
        <select id={`im-start-${id}`} data-testid={`starts-at-${id}`} value={piece.startsAt} onChange={(e) => onStartsAt(e.target.value as 'first' | 'last')}>
          <option value="first">The first point I traced</option>
          <option value="last">The last point I traced</option>
        </select>
      </div>
      <p className="im-dim" data-testid={`status-${id}`}>
        Scale: {hasScale ? 'set' : 'not set'}. Trace points: {piece.tracePx.length}. Notch: {piece.notches.length === 1 ? 'placed' : 'not placed'}.
      </p>
    </section>
  );
});

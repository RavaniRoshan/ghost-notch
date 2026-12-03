import { LANDMARKS, DEFAULT_TOLERANCE_MM, cases, pieces as fx } from '../fixtures';
import type { Action, AppState, PieceInput } from './types';
import { movingPiece, selectDerived, selectInput, walkToStored } from './selectors';

export function samplePiece(p: (typeof fx)[keyof typeof fx]): PieceInput {
  return {
    id: p.id,
    name: p.name,
    source: 'sample',
    estimate: false,
    analytic: p.path,
    tracePx: [],
    scale: null,
    image: null,
    cutEdge: p.cutEdge,
    startsAt: 'first',
    notches: p.notches.slice(),
    endsIdentifiable: true,
  };
}

export function blankImportedPiece(id: string, name: string): PieceInput {
  return {
    id, name, source: 'imported', estimate: true, analytic: null, tracePx: [], scale: null, image: null,
    cutEdge: null, startsAt: 'first', notches: [], endsIdentifiable: false,
  };
}

const baseUi = { playhead: 0, playing: false } as const;

/** The prepared example: neckline (reference) and collar, zero ease, 2 mm tolerance, intent confirmed. */
export function initialState(): AppState {
  return {
    screen: 'workbench',
    revision: 0,
    pieces: [samplePiece(fx.neckline), samplePiece(fx.collar)],
    referenceId: fx.neckline.id,
    landmarks: LANDMARKS.slice(),
    walkReversed: false,
    ease: [0, 0],
    tolerance: DEFAULT_TOLERANCE_MM,
    intentConfirmed: true,
    working: null,
    past: [],
    future: [],
    pending: null,
    compare: false,
    paper: 'A4',
    ui: { ...baseUi, reducedMotion: null },
    lastError: null,
  };
}

/** Apply a change to a measurement input: clears working copy, history, pending correction and playhead. */
function inputEdit(s: AppState, patch: Partial<AppState>): AppState {
  return {
    ...s,
    ...patch,
    revision: s.revision + 1,
    working: null,
    past: [],
    future: [],
    pending: null,
    compare: false,
    ui: { ...s.ui, ...baseUi },
    lastError: null,
  };
}

function mapPiece(s: AppState, id: string, f: (p: PieceInput) => PieceInput): AppState['pieces'] {
  return [s.pieces[0].id === id ? f(s.pieces[0]) : s.pieces[0], s.pieces[1].id === id ? f(s.pieces[1]) : s.pieces[1]];
}

const fail = (s: AppState, code: string, message: string): AppState => ({ ...s, lastError: { code, message } });

/** Commit a new walk-order position for one moving notch as a history step. */
function editNotch(s: AppState, index: number, d: number): AppState {
  const inp = selectInput(s);
  if (!inp.ok) return fail(s, inp.error.code, inp.error.message);
  const m = inp.value.moving;
  if (!Number.isInteger(index) || index < 0 || index >= m.notches.length) return fail(s, 'no_such_notch', 'That notch does not exist.');
  if (!Number.isFinite(d)) return fail(s, 'invalid_number', 'Enter a number of millimetres.');
  const b = [0, ...m.notches, m.length];
  if (!(d > b[index]! && d < b[index + 2]!)) {
    return fail(s, 'out_of_trace', `A mark must stay on the traced line between its neighbours (${b[index]!.toFixed(1)} to ${b[index + 2]!.toFixed(1)} mm from the start).`);
  }
  const target = walkToStored(s, index, d);
  if (!target) return fail(s, 'unresolved', 'The piece geometry is not ready.');
  const next = movingPiece(s).notches.slice();
  const cur = s.working ?? next;
  const out = cur.slice();
  out[target.index] = target.d;
  return {
    ...s,
    revision: s.revision + 1,
    past: [...s.past, s.working],
    future: [],
    working: out,
    pending: null,
    ui: { ...s.ui, ...baseUi },
    lastError: null,
  };
}

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'NAVIGATE':
      return { ...s, screen: a.screen, lastError: null };
    case 'LOAD_SAMPLE':
      return { ...initialState(), revision: s.revision + 1, screen: s.screen, paper: s.paper, ui: { ...baseUi, reducedMotion: s.ui.reducedMotion } };
    case 'LOAD_CASE': {
      // A named fixture case, with the ease its maker intended already declared.
      const c = cases[a.caseId];
      if (!c) return fail(s, 'unknown_case', 'That example does not exist.');
      return {
        ...initialState(),
        revision: s.revision + 1,
        paper: s.paper,
        pieces: [samplePiece(c.reference), samplePiece(c.moving)],
        referenceId: c.reference.id,
        ease: c.ease.slice(),
        tolerance: c.tolerance,
        intentConfirmed: c.intentConfirmed,
        ui: { ...baseUi, reducedMotion: s.ui.reducedMotion },
      };
    }
    case 'START_OVER':
      return { ...initialState(), revision: s.revision + 1, paper: s.paper, ui: { ...baseUi, reducedMotion: s.ui.reducedMotion } };
    case 'START_IMPORT':
      return inputEdit(s, {
        screen: 'import',
        pieces: [blankImportedPiece('piece-a', 'Reference piece'), blankImportedPiece('piece-b', 'Second piece')],
        referenceId: 'piece-a',
        landmarks: ['Start', 'Match', 'End'],
        walkReversed: false,
        ease: [0, 0],
        intentConfirmed: false,
      });
    case 'DISMISS_ERROR':
      return { ...s, lastError: null };

    case 'SET_PIECE':
      return inputEdit(s, { pieces: mapPiece(s, a.piece.id, () => a.piece) });
    case 'SET_SCALE':
      return inputEdit(s, { pieces: mapPiece(s, a.pieceId, (p) => ({ ...p, scale: a.scale })) });
    case 'SET_TRACE':
      return inputEdit(s, { pieces: mapPiece(s, a.pieceId, (p) => ({ ...p, tracePx: a.tracePx })) });
    case 'SET_PIECE_NOTCHES':
      return inputEdit(s, { pieces: mapPiece(s, a.pieceId, (p) => ({ ...p, notches: a.notches.slice() })) });
    case 'SET_STARTS_AT':
      // Physical notch positions do not move; only their landmark order reverses.
      return inputEdit(s, { pieces: mapPiece(s, a.pieceId, (p) => (p.startsAt === a.startsAt ? p : { ...p, startsAt: a.startsAt, notches: p.notches.slice().reverse() })) });
    case 'SET_ENDS_IDENTIFIABLE':
      return inputEdit(s, { pieces: mapPiece(s, a.pieceId, (p) => ({ ...p, endsIdentifiable: a.value })) });
    case 'SET_WALK_REVERSED':
      return inputEdit(s, { walkReversed: a.reversed });
    case 'SET_LANDMARKS': {
      const c = a.names.length - 2;
      const fit = (p: PieceInput): PieceInput => (p.notches.length === c ? p : { ...p, notches: [] });
      return inputEdit(s, {
        landmarks: a.names.slice(),
        ease: a.names.slice(1).map(() => 0),
        pieces: [fit(s.pieces[0]), fit(s.pieces[1])],
      });
    }
    case 'SET_REFERENCE':
      if (a.pieceId === s.referenceId || !s.pieces.some((p) => p.id === a.pieceId)) return s;
      // Ease is stated as moving minus reference, so swapping roles negates it: residuals negate, intent is kept.
      return inputEdit(s, { referenceId: a.pieceId, ease: s.ease.map((e) => (e === 0 ? 0 : -e)) });
    case 'SET_EASE': {
      if (!Number.isInteger(a.index) || a.index < 0 || a.index >= s.ease.length || !Number.isFinite(a.value)) {
        return fail(s, 'invalid_ease', 'Ease must be a number of millimetres for an existing interval.');
      }
      const ease = s.ease.slice();
      ease[a.index] = a.value;
      return inputEdit(s, { ease });
    }
    case 'SET_INTENT_CONFIRMED':
      return inputEdit(s, { intentConfirmed: a.value });
    case 'SET_TOLERANCE':
      if (!Number.isFinite(a.value) || a.value < 0) return fail(s, 'invalid_tolerance', 'Tolerance must be 0 mm or more.');
      return inputEdit(s, { tolerance: a.value });

    case 'SET_NOTCH':
      return editNotch(s, a.index, a.d);
    case 'MOVE_NOTCH_BY': {
      const inp = selectInput(s);
      if (!inp.ok) return fail(s, inp.error.code, inp.error.message);
      const cur = inp.value.moving.notches[a.index];
      if (cur === undefined) return fail(s, 'no_such_notch', 'That notch does not exist.');
      return editNotch(s, a.index, cur + a.delta);
    }
    case 'PREVIEW_CORRECTION': {
      const sug = selectDerived(s).suggestion;
      if (!sug || sug.status !== 'suggested') return { ...s, pending: null };
      const pending = { notchIndex: sug.notchIndex, landmark: sug.landmark, delta: sug.delta, fromD: sug.fromD, newD: sug.newD };
      return { ...s, pending, lastError: null };
    }
    case 'CLEAR_PENDING':
      return { ...s, pending: null };
    case 'APPLY_CORRECTION': {
      const sug = selectDerived(s).suggestion;
      if (!sug || sug.status !== 'suggested') return fail(s, 'no_correction', sug && sug.status === 'refused' ? sug.text : 'There is nothing to correct.');
      return editNotch(s, sug.notchIndex, sug.newD);
    }
    case 'UNDO': {
      if (s.past.length === 0) return s;
      const past = s.past.slice();
      const prev = past.pop() as number[] | null;
      return { ...s, revision: s.revision + 1, working: prev, past, future: [...s.future, s.working], pending: null, ui: { ...s.ui, ...baseUi } };
    }
    case 'REDO': {
      if (s.future.length === 0) return s;
      const future = s.future.slice();
      const next = future.pop() as number[] | null;
      return { ...s, revision: s.revision + 1, working: next, past: [...s.past, s.working], future, pending: null, ui: { ...s.ui, ...baseUi } };
    }
    case 'REVERT':
      if (s.working === null) return s;
      return { ...s, revision: s.revision + 1, working: null, past: [...s.past, s.working], future: [], pending: null, ui: { ...s.ui, ...baseUi } };
    case 'SET_COMPARE':
      return { ...s, compare: a.on };

    case 'SET_PLAYHEAD':
      return { ...s, ui: { ...s.ui, playhead: Number.isFinite(a.d) ? Math.max(0, a.d) : 0 } };
    case 'SET_PLAYING':
      return { ...s, ui: { ...s.ui, playing: a.playing } };
    case 'SET_REDUCED_MOTION':
      return { ...s, ui: { ...s.ui, reducedMotion: a.value } };
    case 'SET_PAPER':
      return { ...s, paper: a.paper };
  }
}

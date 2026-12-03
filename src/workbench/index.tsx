import { useAppState } from '../state';

/** STUB. Replaced by the workbench worker. Owned by src/workbench/**. Must export `Workbench`. */
export function Workbench() {
  const s = useAppState();
  return <div data-testid="workbench-stub">Workbench stub (revision {s.revision})</div>;
}

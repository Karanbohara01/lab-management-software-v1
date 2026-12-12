import { useRef } from 'react';

/**
 * True once a modal form's values differ from what they were when it opened.
 *
 * <p>For `Modal`'s `confirmClose`, so a stray click on the backdrop stops silently discarding a
 * half-filled case entry or analyzer config. "Has anything been typed" is the wrong test for these
 * forms — several open prefilled for editing and would then prompt every time — so the baseline is
 * taken at open and compared against.
 *
 * <p>Pass a cheap stable serialisation of the fields that matter, e.g.
 * `JSON.stringify([name, code, notes])`.
 */
export function useFormDirty(open: boolean, snapshot: string): boolean {
  const baseline = useRef(snapshot);
  const wasOpen = useRef(open);

  // Rebaselined during render rather than in an effect. An effect runs after the render that
  // opened the form, so that first render still compares against the previous baseline — a form
  // opened prefilled for editing reported itself dirty immediately, and since nothing re-rendered
  // it stayed that way and prompted on every close.
  if (open && !wasOpen.current) {
    baseline.current = snapshot;
  }
  wasOpen.current = open;

  return open && snapshot !== baseline.current;
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { printThenClear } from './print';

describe('printThenClear', () => {
  let print: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    // jsdom has no print implementation and logs "Not implemented" without one.
    print = vi.fn();
    vi.stubGlobal('print', print);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('prints after giving the document time to lay out', () => {
    printThenClear(vi.fn(), 180);

    expect(print).not.toHaveBeenCalled();
    vi.advanceTimersByTime(180);
    expect(print).toHaveBeenCalledOnce();
  });

  it('takes the document down again once printing finishes', () => {
    const clear = vi.fn();
    printThenClear(clear);

    vi.runAllTimers();
    expect(clear).not.toHaveBeenCalled();

    window.dispatchEvent(new Event('afterprint'));
    expect(clear).toHaveBeenCalledOnce();
  });

  // Cancelling the print dialog fires afterprint too. Leaving the document mounted in that case is
  // the same leak: the next print from anywhere on the page would emit it as well.
  it('takes it down when the dialog is cancelled as well', () => {
    const clear = vi.fn();
    printThenClear(clear);
    vi.runAllTimers();

    window.dispatchEvent(new Event('afterprint'));

    expect(clear).toHaveBeenCalledOnce();
  });

  it('does not clear a later document when an earlier print is finished', () => {
    const clearFirst = vi.fn();
    const clearSecond = vi.fn();

    printThenClear(clearFirst);
    vi.runAllTimers();
    window.dispatchEvent(new Event('afterprint'));

    printThenClear(clearSecond);
    vi.runAllTimers();
    window.dispatchEvent(new Event('afterprint'));

    // Each listener is `once`, so the first is long gone rather than firing again on the second
    // print — which is what would clear a document the user is still looking at.
    expect(clearFirst).toHaveBeenCalledOnce();
    expect(clearSecond).toHaveBeenCalledOnce();
  });
});

/**
 * Prints a document that was just mounted, then takes it down again.
 *
 * <p>The pattern across the app was to set some state that mounts a `PrintPortal`, call
 * `window.print()` on a timeout, and stop — leaving the document mounted for the life of the page.
 * It is invisible on screen, so nothing looks wrong; the cost arrives later, when the next print
 * from anywhere on that page emits the stale document as well as, or instead of, the intended one.
 * On the B2B desk that meant printing a tube label could produce a client's financial statement.
 *
 * <p>The timeout before printing is not decoration: the portal has to be mounted and laid out
 * before the print dialog captures the page, and `window.print()` blocks. Callers that already
 * render their document permanently (a dedicated print route, where the page IS the document)
 * have nothing to clear and should not use this.
 *
 * @param clear   takes the document back down — usually a setState back to null
 * @param delayMs how long to let the portal mount and lay out first
 */
export function printThenClear(clear: () => void, delayMs = 180): void {
  // `once` so a caller that prints repeatedly does not accumulate listeners. afterprint fires on
  // both paths out of the dialog — printed and cancelled — and cancelling should clear up too.
  window.addEventListener('afterprint', clear, { once: true });
  window.setTimeout(() => window.print(), delayMs);
}

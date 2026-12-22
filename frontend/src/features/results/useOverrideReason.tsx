import { useCallback, useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useT } from '@/i18n';
import type { AskForOverrideReason, OverrideRequest } from './overrides';

/**
 * Supplies {@link verifyWithPrompts}/{@link approveWithPrompts} with the override question as a
 * real in-app dialog instead of `window.prompt`.
 *
 * <p>Returns an `ask` to hand to those helpers and a `dialog` to render anywhere in the component.
 * `ask` hands back a promise that settles when the person confirms (with their reason) or
 * dismisses (with `null`), so the helpers' retry loop is unchanged — only the way the question is
 * put has changed.
 *
 * <p>Why it had to change: result verify/approve are the most-repeated actions in the app, and
 * after two native prompts Chrome offers "prevent this page from creating additional dialogs".
 * Once a technician ticks that, `window.prompt` returns `null` instantly for the rest of the
 * session, the helpers resolve `{ok: false}`, and the callers only toast on success — so Verify
 * became a button that did nothing, silently, until the tab was closed.
 *
 * @param onAsk run just before the dialog opens. A caller that already has a ConfirmDialog open
 *   (ResultEntryPage's incomplete-panel challenge) uses it to close that one first: two stacked
 *   Modals fight over the same focus trap, so only one is ever open at a time.
 */
export function useOverrideReason({ onAsk }: { onAsk?: () => void } = {}) {
  const t = useT();
  const [pending, setPending] = useState<OverrideRequest | null>(null);
  const resolveRef = useRef<((reason: string | null) => void) | null>(null);

  /** Settles the outstanding question exactly once and takes the dialog down. */
  const settle = useCallback((reason: string | null) => {
    const resolve = resolveRef.current;
    resolveRef.current = null;
    setPending(null);
    resolve?.(reason);
  }, []);

  const ask = useCallback<AskForOverrideReason>(
    (request) =>
      new Promise<string | null>((resolve) => {
        onAsk?.();
        resolveRef.current = resolve;
        setPending(request);
      }),
    [onAsk],
  );

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      onClose={() => settle(null)}
      onConfirm={(reason) => settle(reason)}
      title={
        pending?.kind === 'incomplete'
          ? t('Report this panel as partial?')
          : t('This needs a documented override')
      }
      // The server's message names exactly what is wrong — which parameters are blank, or that
      // this is your own entry — so it leads, with the caller's question after it.
      message={pending ? `${pending.serverMessage} ${pending.question}` : ''}
      confirmLabel={t('Confirm override')}
      tone="danger"
      reason="required"
    />
  );

  return { ask, dialog };
}

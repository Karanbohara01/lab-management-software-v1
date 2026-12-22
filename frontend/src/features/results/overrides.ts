import { ApiError } from '@/types/api';
import { resultsApi, type ApproveOverrides, type VerifyOverrides } from './api';

/** The error code the backend uses for "parameters still blank" — distinct from the other 409s these endpoints raise. */
export const RESULT_INCOMPLETE = 'RESULT_INCOMPLETE';

export type OverrideOutcome = { ok: true; overridden: boolean } | { ok: false };

/** Which 409 the server raised, and so which decision the person is being asked to document. */
export type OverrideKind = 'incomplete' | 'other';

export interface OverrideRequest {
  kind: OverrideKind;
  /** The server's own message. It names the blank parameters, or the exact conflict. */
  serverMessage: string;
  /** The caller's sentence for this specific conflict, from {@link Prompts}. */
  question: string;
}

/**
 * Asks the person to document an override, resolving to their reason or to `null` if they decline.
 *
 * <p>This used to be `window.prompt` inside this module, which broke the most-repeated action in
 * the app: after two prompts Chrome offers "prevent this page from creating additional dialogs",
 * and once that is ticked `prompt` returns `null` immediately and forever. The loop below then
 * resolved `{ok: false}`, and `runVerify` only toasts on `ok` — so Verify silently did nothing at
 * all for the rest of the session, with no error, no toast, and no way to tell why. The question
 * is now asked by the caller's own dialog (see `useOverrideReason`), the way the report release
 * flow was migrated off `window.prompt` before it (see `SignAndReleaseModal`).
 */
export type AskForOverrideReason = (request: OverrideRequest) => Promise<string | null>;

export interface Prompts {
  /** Asked when the result is incomplete; the server's message (which names the blank parameters) is prepended. */
  incomplete: string;
  /** Asked for the endpoint's other 409 (self-verification, or an out-of-control QC lock). */
  other: string;
}

/**
 * Verifies a result, and for each 409 the server raises, asks the person the question that
 * specific conflict calls for — a blank panel and verifying one's own entry are different
 * decisions and must not share one question — then retries with the documented reason. Resolves
 * {@code ok: false} if they decline either question; any non-409 error is rethrown for the
 * caller's own toast.
 */
export async function verifyWithPrompts(
  id: number,
  prompts: Prompts,
  ask: AskForOverrideReason,
  initial: VerifyOverrides = {},
): Promise<OverrideOutcome> {
  const overrides: VerifyOverrides = { ...initial };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await resultsApi.verify(id, overrides);
      return { ok: true, overridden: !!(overrides.incompleteOverrideReason || overrides.selfVerifyOverrideReason) };
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 409) throw err;
      const incomplete = err.code === RESULT_INCOMPLETE;
      const reason = await ask({
        kind: incomplete ? 'incomplete' : 'other',
        serverMessage: err.message,
        question: incomplete ? prompts.incomplete : prompts.other,
      });
      if (!reason || !reason.trim()) return { ok: false };
      if (incomplete) overrides.incompleteOverrideReason = reason.trim();
      else overrides.selfVerifyOverrideReason = reason.trim();
    }
  }
  return { ok: false };
}

export async function approveWithPrompts(
  id: number,
  prompts: Prompts,
  ask: AskForOverrideReason,
  initial: ApproveOverrides = {},
): Promise<OverrideOutcome> {
  const overrides: ApproveOverrides = { ...initial };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await resultsApi.approve(id, overrides);
      return { ok: true, overridden: !!(overrides.incompleteOverrideReason || overrides.qcOverrideReason) };
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 409) throw err;
      const incomplete = err.code === RESULT_INCOMPLETE;
      const reason = await ask({
        kind: incomplete ? 'incomplete' : 'other',
        serverMessage: err.message,
        question: incomplete ? prompts.incomplete : prompts.other,
      });
      if (!reason || !reason.trim()) return { ok: false };
      if (incomplete) overrides.incompleteOverrideReason = reason.trim();
      else overrides.qcOverrideReason = reason.trim();
    }
  }
  return { ok: false };
}

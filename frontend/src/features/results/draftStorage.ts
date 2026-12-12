/**
 * Keeps a copy of in-progress result entry in this browser, so a crash, a power cut or a closed
 * tab doesn't lose everything typed since the last save.
 *
 * <p>There was a route blocker and a tab-close prompt, but nothing was ever persisted — and a
 * dialog the user can dismiss is no defence against the machine going down. A technician part-way
 * through a forty-parameter panel had the work only in volatile memory.
 *
 * <p>A recovered draft is never applied silently. It may be stale, the result may have moved on,
 * and another technician may have entered values in the meantime; quietly overwriting a clinical
 * form with whatever a browser remembered is worse than losing it. The page offers it and the
 * user chooses.
 */

const PREFIX = 'lims.result.draft.';

/** Dropped after this long — a week-old draft is almost certainly abandoned, not interrupted. */
const MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

export interface StoredDraft {
  savedAt: number;
  snapshot: string;
}

function key(resultId: number): string {
  return `${PREFIX}${resultId}`;
}

export function readDraft(resultId: number): StoredDraft | null {
  try {
    const raw = window.localStorage.getItem(key(resultId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      typeof (parsed as StoredDraft).snapshot !== 'string' ||
      typeof (parsed as StoredDraft).savedAt !== 'number'
    ) {
      return null;
    }
    const draft = parsed as StoredDraft;
    if (Date.now() - draft.savedAt > MAX_AGE_MS) {
      clearDraft(resultId);
      return null;
    }
    return draft;
  } catch {
    // Private windows and blocked site data throw outright on access, not just return null.
    return null;
  }
}

export function writeDraft(resultId: number, snapshot: string): void {
  try {
    const payload: StoredDraft = { savedAt: Date.now(), snapshot };
    window.localStorage.setItem(key(resultId), JSON.stringify(payload));
  } catch {
    // Out of quota, or storage denied. Losing the safety net must never break data entry itself.
  }
}

export function clearDraft(resultId: number): void {
  try {
    window.localStorage.removeItem(key(resultId));
  } catch {
    /* see writeDraft */
  }
}

/**
 * Drops drafts past {@link MAX_AGE_MS}. Called on entry so a busy bench doesn't accumulate a
 * key per result it ever opened until the origin's quota runs out.
 */
export function pruneExpiredDrafts(now: number = Date.now()): number {
  let removed = 0;
  try {
    const stale: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k?.startsWith(PREFIX)) continue;
      try {
        const parsed = JSON.parse(window.localStorage.getItem(k) ?? '') as StoredDraft;
        if (typeof parsed?.savedAt !== 'number' || now - parsed.savedAt > MAX_AGE_MS) stale.push(k);
      } catch {
        stale.push(k); // unreadable: no use to anyone
      }
    }
    for (const k of stale) {
      window.localStorage.removeItem(k);
      removed++;
    }
  } catch {
    /* see writeDraft */
  }
  return removed;
}

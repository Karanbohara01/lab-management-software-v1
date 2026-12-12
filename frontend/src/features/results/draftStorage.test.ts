import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { clearDraft, pruneExpiredDrafts, readDraft, writeDraft } from './draftStorage';

const DAY = 24 * 60 * 60 * 1000;

describe('result draft storage', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('round-trips a draft for one result', () => {
    writeDraft(7, '{"draft":{"1":"13.4"}}');

    expect(readDraft(7)?.snapshot).toBe('{"draft":{"1":"13.4"}}');
  });

  it('keeps drafts for different results apart', () => {
    writeDraft(7, 'seven');
    writeDraft(8, 'eight');

    expect(readDraft(7)?.snapshot).toBe('seven');
    expect(readDraft(8)?.snapshot).toBe('eight');
  });

  it('returns nothing for a result that has no draft', () => {
    expect(readDraft(99)).toBeNull();
  });

  it('forgets a draft once it is cleared', () => {
    writeDraft(7, 'seven');
    clearDraft(7);

    expect(readDraft(7)).toBeNull();
  });

  it('ignores — and removes — a draft older than the retention window', () => {
    // A week-old draft is abandoned work, not an interruption. Offering it back would invite
    // someone to restore values that predate whatever has happened to the result since.
    writeDraft(7, 'stale');
    const stored = JSON.parse(window.localStorage.getItem('lims.result.draft.7')!) as {
      savedAt: number;
      snapshot: string;
    };
    window.localStorage.setItem(
      'lims.result.draft.7',
      JSON.stringify({ ...stored, savedAt: Date.now() - 5 * DAY }),
    );

    expect(readDraft(7)).toBeNull();
    expect(window.localStorage.getItem('lims.result.draft.7')).toBeNull();
  });

  it('ignores a corrupt entry rather than throwing into the page', () => {
    window.localStorage.setItem('lims.result.draft.7', 'not json');

    expect(readDraft(7)).toBeNull();
  });

  it('ignores an entry that is JSON but not a draft', () => {
    window.localStorage.setItem('lims.result.draft.7', '{"something":"else"}');

    expect(readDraft(7)).toBeNull();
  });

  it('prunes expired drafts without touching live ones or other keys', () => {
    writeDraft(1, 'fresh');
    window.localStorage.setItem(
      'lims.result.draft.2',
      JSON.stringify({ savedAt: Date.now() - 5 * DAY, snapshot: 'stale' }),
    );
    window.localStorage.setItem('lims.sidebar.collapsed', '1');

    const removed = pruneExpiredDrafts();

    expect(removed).toBe(1);
    expect(readDraft(1)?.snapshot).toBe('fresh');
    expect(window.localStorage.getItem('lims.result.draft.2')).toBeNull();
    expect(window.localStorage.getItem('lims.sidebar.collapsed')).toBe('1');
  });

  it('survives storage being unavailable', () => {
    // Private windows and blocked site data throw on access rather than returning null. Losing the
    // safety net must never take data entry down with it.
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('access denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('access denied');
    });

    expect(() => writeDraft(7, 'x')).not.toThrow();
    expect(readDraft(7)).toBeNull();
  });
});

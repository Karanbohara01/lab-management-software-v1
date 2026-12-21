import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getStorageScope,
  readScoped,
  readScopedJson,
  removeScoped,
  setStorageScope,
  writeScoped,
  writeScopedJson,
} from './userScopedStorage';

/**
 * The bug this module exists for: `localStorage` is scoped to the browser origin and every clinic
 * here is served from one origin, so a preference stored under a fixed key was read back by the
 * next account to sign in — a user's pinned sidebar items showed up in a different lab's sidebar.
 *
 * The bar is therefore that two user ids never see each other's values, that nothing is persisted
 * before a user owns it, that pre-namespace values are dropped rather than inherited, and that no
 * access throws — some of this runs inside the axios request interceptor.
 */
describe('userScopedStorage', () => {
  afterEach(() => {
    setStorageScope(null);
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('namespaces the key with the signed-in user id', () => {
    setStorageScope(42);

    writeScoped('lims.demo', 'on');

    expect(window.localStorage.getItem('lims.demo.u42')).toBe('on');
    expect(window.localStorage.getItem('lims.demo')).toBeNull();
  });

  it('reports the current scope', () => {
    expect(getStorageScope()).toBeNull();
    setStorageScope(42);
    expect(getStorageScope()).toBe(42);
  });

  /** The reported bleed, stated directly. */
  it('keeps two users out of each other\'s values', () => {
    setStorageScope(1);
    writeScopedJson('lims.sidebar.pinned', ['/app/orders']);

    setStorageScope(2);
    expect(readScopedJson('lims.sidebar.pinned', [])).toEqual([]);
    writeScopedJson('lims.sidebar.pinned', ['/app/billing']);

    setStorageScope(1);
    expect(readScopedJson('lims.sidebar.pinned', [])).toEqual(['/app/orders']);
  });

  /**
   * User id, not organization id: two staff sharing a reception PC at the *same* clinic must not
   * overwrite each other either, which an organization-scoped key would allow.
   */
  it('separates two users who belong to the same clinic', () => {
    setStorageScope(11);
    writeScoped('lims.sidebar.collapsed', '1');

    setStorageScope(12);

    expect(readScoped('lims.sidebar.collapsed')).toBeNull();
  });

  describe('while signed out', () => {
    it('reads the fallback', () => {
      expect(readScoped('lims.demo', 'fallback')).toBe('fallback');
      expect(readScopedJson('lims.demo', { a: 1 })).toEqual({ a: 1 });
    });

    /** Nothing may persist before we know whose preference it is. */
    it('writes nothing', () => {
      writeScoped('lims.demo', 'on');
      writeScopedJson('lims.demo.json', [1]);
      removeScoped('lims.demo');

      expect(window.localStorage.length).toBe(0);
    });
  });

  it('removes only the scoped key', () => {
    setStorageScope(5);
    writeScoped('lims.demo', 'on');
    window.localStorage.setItem('lims.demo.u6', 'theirs');

    removeScoped('lims.demo');

    expect(window.localStorage.getItem('lims.demo.u5')).toBeNull();
    expect(window.localStorage.getItem('lims.demo.u6')).toBe('theirs');
  });

  it('falls back when the stored JSON is malformed', () => {
    setStorageScope(5);
    window.localStorage.setItem('lims.demo.u5', '{not json');

    expect(readScopedJson('lims.demo', ['safe'])).toEqual(['safe']);
  });

  /**
   * Legacy values are deleted, not migrated: adopting one would hand whoever signs in first the
   * previous clinic's state, which is the complaint itself. All six are preferences that cost a
   * click to re-set.
   */
  it('drops every pre-namespace key when a session is established', () => {
    const legacy = [
      'lims.sidebar.pinned',
      'lims.sidebar.collapsedSections',
      'lims.sidebar.collapsed',
      'labos.activeBranchId',
      'lims:recent_referrers',
      'lims:signer_credentials',
    ];
    for (const key of legacy) window.localStorage.setItem(key, 'left over');
    window.localStorage.setItem('lims.accessToken', 'keep me');

    setStorageScope(5);

    for (const key of legacy) expect(window.localStorage.getItem(key)).toBeNull();
    expect(readScoped('lims.sidebar.pinned')).toBeNull();
    // Only the preference keys: the session's own tokens and the result drafts are untouched.
    expect(window.localStorage.getItem('lims.accessToken')).toBe('keep me');
  });

  /**
   * A private window or blocked site data throws on access itself, and `getActiveBranchId` runs in
   * the axios request interceptor — a throw here would take down every API call in the app.
   */
  it('survives storage being unavailable', () => {
    const boom = () => {
      throw new Error('access denied');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(boom);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(boom);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(boom);

    expect(() => setStorageScope(5)).not.toThrow();
    expect(() => writeScoped('lims.demo', 'on')).not.toThrow();
    expect(() => writeScopedJson('lims.demo', [1])).not.toThrow();
    expect(() => removeScoped('lims.demo')).not.toThrow();
    expect(readScoped('lims.demo', 'fallback')).toBe('fallback');
    expect(readScopedJson('lims.demo', [2])).toEqual([2]);
  });
});

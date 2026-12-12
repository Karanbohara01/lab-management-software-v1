import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useFormDirty } from './useFormDirty';

describe('useFormDirty', () => {
  it('is clean the moment a form opens', () => {
    const { result } = renderHook(({ open, snap }) => useFormDirty(open, snap), {
      initialProps: { open: true, snap: 'a' },
    });

    expect(result.current).toBe(false);
  });

  it('is clean for a form that opened already filled in', () => {
    // Several of these modals open prefilled for editing. "Has anything been typed" would make
    // them prompt on every close, which is why the baseline is taken at open instead.
    const { result, rerender } = renderHook(({ open, snap }) => useFormDirty(open, snap), {
      initialProps: { open: false, snap: '' },
    });

    rerender({ open: true, snap: 'existing values' });

    expect(result.current).toBe(false);
  });

  it('goes dirty once a value changes', () => {
    const { result, rerender } = renderHook(({ open, snap }) => useFormDirty(open, snap), {
      initialProps: { open: true, snap: 'a' },
    });

    rerender({ open: true, snap: 'ab' });

    expect(result.current).toBe(true);
  });

  it('stays dirty while editing continues', () => {
    // The baseline must not creep forward with each keystroke, or nothing would ever read dirty.
    const { result, rerender } = renderHook(({ open, snap }) => useFormDirty(open, snap), {
      initialProps: { open: true, snap: 'a' },
    });

    rerender({ open: true, snap: 'ab' });
    rerender({ open: true, snap: 'abc' });

    expect(result.current).toBe(true);
  });

  it('goes clean again if the value is typed back to what it was', () => {
    const { result, rerender } = renderHook(({ open, snap }) => useFormDirty(open, snap), {
      initialProps: { open: true, snap: 'a' },
    });

    rerender({ open: true, snap: 'ab' });
    rerender({ open: true, snap: 'a' });

    expect(result.current).toBe(false);
  });

  it('is never dirty while closed', () => {
    const { result, rerender } = renderHook(({ open, snap }) => useFormDirty(open, snap), {
      initialProps: { open: true, snap: 'a' },
    });

    rerender({ open: true, snap: 'ab' });
    rerender({ open: false, snap: 'ab' });

    expect(result.current).toBe(false);
  });

  it('rebaselines when the form is reopened with different contents', () => {
    const { result, rerender } = renderHook(({ open, snap }) => useFormDirty(open, snap), {
      initialProps: { open: true, snap: 'first case' },
    });

    rerender({ open: false, snap: 'first case' });
    rerender({ open: true, snap: 'second case' });

    expect(result.current).toBe(false);
  });
});

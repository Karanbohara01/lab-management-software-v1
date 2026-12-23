import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { setStorageScope } from '@/lib/userScopedStorage';
import { setTableDensity, useTableDensity } from './useTableDensity';

describe('useTableDensity', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setStorageScope(42);
    setTableDensity('comfortable');
  });

  it('defaults to comfortable and persists compact toggle per user', () => {
    const { result } = renderHook(() => useTableDensity());
    expect(result.current.density).toBe('comfortable');
    expect(result.current.isCompact).toBe(false);

    act(() => {
      result.current.toggle();
    });

    expect(result.current.density).toBe('compact');
    expect(result.current.isCompact).toBe(true);

    // Switching users isolates density preference.
    setStorageScope(99);
    const { result: otherUser } = renderHook(() => useTableDensity());
    expect(otherUser.current.density).toBe('comfortable');
  });

  it('syncs density changes live across mounted hooks', () => {
    const hookA = renderHook(() => useTableDensity());
    const hookB = renderHook(() => useTableDensity());

    act(() => {
      hookA.result.current.setDensity('compact');
    });

    expect(hookB.result.current.isCompact).toBe(true);
  });
});

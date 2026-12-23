import { useCallback, useEffect, useState } from 'react';
import { readScoped, writeScoped } from '@/lib/userScopedStorage';

export type TableDensity = 'comfortable' | 'compact';

const STORAGE_KEY = 'lims.table.density';
const CHANGE_EVENT = 'lims:table-density-change';

function readDensity(): TableDensity {
  return readScoped(STORAGE_KEY) === 'compact' ? 'compact' : 'comfortable';
}

export function setTableDensity(next: TableDensity): void {
  writeScoped(STORAGE_KEY, next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<TableDensity>(CHANGE_EVENT, { detail: next }));
  }
}

export function toggleTableDensity(): TableDensity {
  const next: TableDensity = readDensity() === 'compact' ? 'comfortable' : 'compact';
  setTableDensity(next);
  return next;
}

/**
 * User-scoped table row density preference (`comfortable` vs `compact`), synced live across all
 * mounted DataTables via a lightweight window event so toggling takes effect immediately.
 */
export function useTableDensity() {
  const [density, setDensityState] = useState<TableDensity>(readDensity);

  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<TableDensity>).detail;
      setDensityState(detail === 'compact' ? 'compact' : 'comfortable');
    };
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => window.removeEventListener(CHANGE_EVENT, onChange);
  }, []);

  const setDensity = useCallback((next: TableDensity) => {
    setTableDensity(next);
    setDensityState(next);
  }, []);

  const toggle = useCallback(() => {
    const next = toggleTableDensity();
    setDensityState(next);
    return next;
  }, []);

  return { density, isCompact: density === 'compact', setDensity, toggle };
}

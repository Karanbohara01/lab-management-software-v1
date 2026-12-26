import { useCallback, useEffect, useMemo, useState } from 'react';
import { inventoryApi } from './api';

export const STANDARD_INVENTORY_UNITS = [
  'KIT',
  'mL',
  'TESTS',
  'PCS',
  'BOX',
  'BOTTLE',
  'VIAL',
  'TUBE',
  'PACK',
  'STRIP',
  'SLIDE',
  'CARTRIDGE',
  'L',
  'g',
];

export const STANDARD_MANUFACTURERS = [
  'Erba Mannheim',
  'Roche Diagnostics',
  'Mindray',
  'Abbott',
  'Siemens Healthineers',
  'Sysmex',
  'Beckman Coulter',
  'bioMérieux',
  'Transasia',
  'Coral Clinical Systems',
  'Tulip Diagnostics',
  'Snibe',
  'Agappe',
  'Arkray',
  'Becton Dickinson (BD)',
  'Nihon Kohden',
  'Span Diagnostics',
  'SD Biosensor',
  'Meril Diagnostics',
  'Randox',
  'Horiba',
];

const CUSTOM_UNITS_KEY = 'lims.inventory.customUnits';
const CUSTOM_MFRS_KEY = 'lims.inventory.customManufacturers';

function readStoredList(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0) : [];
  } catch {
    return [];
  }
}

function appendStoredValue(key: string, val: string): string[] {
  const clean = val.trim();
  const prev = readStoredList(key);
  if (!clean || prev.some((x) => x.toLowerCase() === clean.toLowerCase())) return prev;
  const next = [...prev, clean];
  try {
    window.localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

function dedupePreserveCase(lists: string[][]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    for (const raw of list) {
      const clean = raw.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

/**
 * Provides searchable, creatable option lists for Inventory Units & Manufacturers by merging:
 *  1) Existing distinct values from the lab's live inventory catalog
 *  2) Standard diagnostic units / OEMs
 *  3) Custom entries the user adds inline (persisted locally so they remain selectable)
 */
export function useInventoryFieldOptions(enabled: boolean) {
  const [catalogUnits, setCatalogUnits] = useState<string[]>([]);
  const [catalogMfrs, setCatalogMfrs] = useState<string[]>([]);
  const [customUnits, setCustomUnits] = useState<string[]>(() => readStoredList(CUSTOM_UNITS_KEY));
  const [customMfrs, setCustomMfrs] = useState<string[]>(() => readStoredList(CUSTOM_MFRS_KEY));

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    inventoryApi
      .listAll({ activeOnly: false })
      .then((items) => {
        if (!active) return;
        setCatalogUnits(items.map((i) => i.unit).filter((u): u is string => Boolean(u && u.trim())));
        setCatalogMfrs(
          items.map((i) => i.manufacturer).filter((m): m is string => Boolean(m && m.trim())),
        );
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [enabled]);

  const unitOptions = useMemo(
    () =>
      dedupePreserveCase([customUnits, catalogUnits, STANDARD_INVENTORY_UNITS]).map((u) => ({
        value: u,
        label: u,
      })),
    [customUnits, catalogUnits],
  );

  const manufacturerOptions = useMemo(
    () =>
      dedupePreserveCase([customMfrs, catalogMfrs, STANDARD_MANUFACTURERS]).map((m) => ({
        value: m,
        label: m,
      })),
    [customMfrs, catalogMfrs],
  );

  const addUnit = useCallback((val: string) => {
    setCustomUnits(appendStoredValue(CUSTOM_UNITS_KEY, val));
  }, []);

  const addManufacturer = useCallback((val: string) => {
    setCustomMfrs(appendStoredValue(CUSTOM_MFRS_KEY, val));
  }, []);

  return { unitOptions, manufacturerOptions, addUnit, addManufacturer };
}

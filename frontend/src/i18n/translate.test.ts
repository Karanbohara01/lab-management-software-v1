import { describe, expect, it } from 'vitest';
import { hasTranslation, isDictionaryLoaded, loadDictionary, translate } from './translate';

// Module state is per test file, and these cases run in order: the first observes the registry
// before any Nepali load, the rest after.
describe('lazy Nepali dictionary', () => {
  it('needs no load for English and falls back to the key', () => {
    expect(isDictionaryLoaded('en')).toBe(true);
    expect(translate('en', 'Patients')).toBe('Patients');
    expect(translate('en', 'Page {n}', { n: 3 })).toBe('Page 3');
  });

  it('shows English for Nepali until the dictionary has loaded', () => {
    expect(isDictionaryLoaded('ne')).toBe(false);
    expect(hasTranslation('ne', 'Patients')).toBe(false);
    expect(translate('ne', 'Patients')).toBe('Patients');
  });

  it('translates once loadDictionary resolves, and loading again is a no-op', async () => {
    const first = loadDictionary('ne');
    expect(loadDictionary('ne')).toBe(first); // one in-flight promise, not two fetches
    await first;
    expect(isDictionaryLoaded('ne')).toBe(true);
    expect(hasTranslation('ne', 'Patients')).toBe(true);
    expect(translate('ne', 'Patients')).not.toBe('Patients');
    await expect(loadDictionary('ne')).resolves.toBeUndefined();
  });
});

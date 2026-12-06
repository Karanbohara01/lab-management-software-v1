import type { Dictionary } from './translate';
import { ne } from './ne';
import { common } from './dictionaries/common';
import { pharmacy } from './dictionaries/pharmacy';
import { pharmacyPages } from './dictionaries/pharmacyPages';
import { opd } from './dictionaries/opd';
import { ipd } from './dictionaries/ipd';
import { dental } from './dictionaries/dental';
import { dermatology } from './dictionaries/dermatology';
import { radiology } from './dictionaries/radiology';
import { billing } from './dictionaries/billing';
import { pathology } from './dictionaries/pathology';
import { dashboard } from './dictionaries/dashboard';

/**
 * The whole Nepali dictionary, assembled from the original `ne.ts` and one file per feature under
 * `dictionaries/`. This module is never imported statically — `translate.ts` pulls it in with a
 * dynamic `import()` the first time Nepali is needed, so an English-speaking clinic never downloads
 * it. Later spreads win: a feature file may deliberately override a phrase from `ne.ts`, so keep
 * `ne` first.
 */
export const neDictionary: Dictionary = {
  ...ne,
  ...common,
  ...pharmacy,
  ...pharmacyPages,
  ...opd,
  ...ipd,
  ...dental,
  ...dermatology,
  ...radiology,
  ...billing,
  ...pathology,
  ...dashboard,
};

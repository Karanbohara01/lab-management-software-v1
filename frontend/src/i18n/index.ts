export { LocaleProvider, useT, useTRich, useLocale } from './LocaleProvider';
export type { Translate, TranslateRich } from './LocaleProvider';
export { getLocale, LOCALES, LOCALE_TAG, type Locale } from './locale';
export {
  translate,
  interpolate,
  hasTranslation,
  loadDictionary,
  isDictionaryLoaded,
  registerDictionary,
  type Dictionary,
} from './translate';
export { tOpts, type Opt } from './tOpts';
export { setCurrentLocale } from './locale';

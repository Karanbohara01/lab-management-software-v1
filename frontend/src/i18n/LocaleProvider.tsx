import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  LOCALE_STORAGE_KEY,
  readStoredLocale,
  setCurrentLocale,
  type Locale,
} from './locale';
import { isDictionaryLoaded, loadDictionary, translate, translateRich, type Vars } from './translate';

export type Translate = (key: string, vars?: Vars) => string;
export type TranslateRich = (key: string, vars: Record<string, ReactNode>) => ReactNode[];

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Translate;
  tRich: TranslateRich;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

/**
 * Start fetching the stored language's dictionary the moment this module is evaluated — before the
 * provider mounts, before the router has loaded a page — so on a Nepali desk the chunk is usually
 * in by the first paint. English needs no load, so this is a no-op for everyone else.
 *
 * <p>The provider below renders its children whether or not the load has finished: on a slow link
 * the first frame may show English for a few milliseconds before the dictionary lands and the
 * tree re-renders. That brief flash is accepted over a blank screen — English is what every key
 * falls back to anyway, and the stored language is a per-device setting, so a desk that has
 * switched to Nepali once has the chunk in the browser cache for every later visit.
 */
void loadDictionary(readStoredLocale()).catch(() => undefined);

/**
 * The language in force, and how many dictionary loads have landed since mount. `t` closes over
 * both, so a dictionary arriving after the first paint hands every consumer a fresh `t` — which is
 * the only signal they have that their text should be re-read.
 */
interface ActiveLanguage {
  locale: Locale;
  generation: number;
}

/**
 * Holds the language the app is showing and hands every component its `t`.
 *
 * <p>Mounted above the router, so the sign-in page is covered as well as the shell. Changing the
 * language re-renders everything beneath it, which is the whole of the app; the cost is paid once
 * per switch, which is to say almost never.
 */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ActiveLanguage>(() => ({ locale: readStoredLocale(), generation: 0 }));
  const { locale } = active;

  useEffect(() => {
    setCurrentLocale(locale);
    // Screen readers, spell-checkers and the browser's own font fallback all read this.
    document.documentElement.lang = locale;
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      /* Private browsing or storage disabled: the language still applies for this tab. */
    }
  }, [locale]);

  useEffect(() => {
    if (isDictionaryLoaded(locale)) return;
    let current = true;
    loadDictionary(locale)
      .then(() => {
        // Only the language still in force gets the bump; a switch back to English mid-load is left alone.
        if (current) setActive((a) => (a.locale === locale ? { ...a, generation: a.generation + 1 } : a));
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [locale]);

  const setLocale = useCallback(
    (next: Locale) => setActive((a) => (a.locale === next ? a : { locale: next, generation: a.generation })),
    [],
  );
  const t = useCallback<Translate>((key, vars) => translate(active.locale, key, vars), [active]);
  const tRich = useCallback<TranslateRich>((key, vars) => translateRich(active.locale, key, vars), [active]);

  const value = useMemo(() => ({ locale, setLocale, t, tRich }), [locale, setLocale, t, tRich]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

/**
 * The translation function. Outside a provider — a unit test rendering one component — it
 * returns English, so a component never needs the provider just to show its own text.
 */
export function useT(): Translate {
  const ctx = useContext(LocaleContext);
  return ctx ? ctx.t : (key, vars) => translate('en', key, vars);
}

export function useTRich(): TranslateRich {
  const ctx = useContext(LocaleContext);
  return ctx ? ctx.tRich : (key, vars) => translateRich('en', key, vars);
}

export function useLocale(): { locale: Locale; setLocale: (locale: Locale) => void } {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    return { locale: 'en', setLocale: () => undefined };
  }
  return { locale: ctx.locale, setLocale: ctx.setLocale };
}

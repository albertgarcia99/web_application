import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { contentFor, DEFAULT_LANGUAGE, LANGUAGES } from './newContent';

const STORAGE_KEY = 'agc-new-language';

const isKnown = (code) => LANGUAGES.some((lang) => lang.code === code);

const readStored = () => {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isKnown(stored) ? stored : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
};

const NewLanguageContext = createContext({
  code: DEFAULT_LANGUAGE,
  setCode: () => {},
  t: contentFor(DEFAULT_LANGUAGE),
});

export const NewLanguageProvider = ({ children }) => {
  const [code, setCodeState] = useState(readStored);

  const setCode = useCallback((next) => {
    if (!isKnown(next)) return;
    setCodeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Private mode: the choice lasts for this visit only.
    }
  }, []);

  useEffect(() => {
    const previous = document.documentElement.lang;
    document.documentElement.lang = code.toLowerCase();
    return () => {
      document.documentElement.lang = previous;
    };
  }, [code]);

  const value = useMemo(() => ({ code, setCode, t: contentFor(code) }), [code, setCode]);

  return <NewLanguageContext.Provider value={value}>{children}</NewLanguageContext.Provider>;
};

export const useNewLanguage = () => useContext(NewLanguageContext);

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { translate, type Language, type Theme, type TranslationKey } from "@/lib/i18n";

type PreferencesContextValue = {
  language: Language;
  theme: Theme;
  setLanguage: (next: Language) => void;
  setTheme: (next: Theme) => void;
  t: (key: TranslationKey) => string;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function writeCookie(name: string, value: string) {
  const host = typeof window !== "undefined" ? window.location.hostname : "";
  const domainPart = host.endsWith(".daviandrade.dev") || host === "daviandrade.dev"
    ? "; domain=.daviandrade.dev"
    : "";
  document.cookie = `${name}=${value}; path=/; max-age=31536000; SameSite=Lax${domainPart}`;
}

export function PreferencesProvider({
  initialLanguage = "pt",
  initialTheme = "light",
  children,
}: {
  initialLanguage?: Language;
  initialTheme?: Theme;
  children: ReactNode;
}) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);
  const [theme, setThemeState] = useState<Theme>(initialTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = language === "pt" ? "pt-BR" : "en";
    root.classList.toggle("dark", theme === "dark");
    root.style.colorScheme = theme;
  }, [language, theme]);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    writeCookie("language", next);
  }, []);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    writeCookie("theme", next);
  }, []);

  const t = useCallback((key: TranslationKey) => translate(language, key), [language]);

  return (
    <PreferencesContext.Provider value={{ language, theme, setLanguage, setTheme, t }}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    return {
      language: "pt",
      theme: "light",
      setLanguage: () => undefined,
      setTheme: () => undefined,
      t: (key) => translate("pt", key),
    };
  }
  return ctx;
}

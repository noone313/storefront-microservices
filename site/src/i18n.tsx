import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Bi, Lang } from "./content";

interface LangContextValue {
  lang: Lang;
  toggle: () => void;
  t: (value: Bi) => string;
}

const LangContext = createContext<LangContextValue>({
  lang: "en",
  toggle: () => undefined,
  t: (value) => value.en,
});

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => {
    const stored = window.localStorage.getItem("storefront-lang");
    return stored === "ar" ? "ar" : "en";
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    window.localStorage.setItem("storefront-lang", lang);
  }, [lang]);

  return (
    <LangContext.Provider
      value={{
        lang,
        toggle: () => setLang((current) => (current === "en" ? "ar" : "en")),
        t: (value) => value[lang],
      }}
    >
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}

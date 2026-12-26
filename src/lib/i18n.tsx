import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { VehicleType } from '../types';

export type Language = 'en' | 'am';

const LANG_STORAGE_KEY = 'foliishsho_lang_v1';

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: (en: string, am: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'en',
  setLang: () => {},
  toggleLang: () => {},
  t: (en) => en,
});

function readStoredLang(): Language {
  try {
    if (typeof window === 'undefined') return 'en';
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'am' ? 'am' : 'en';
  } catch {
    return 'en';
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => readStoredLang());

  useEffect(() => {
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore restricted storage environments
    }
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'en' ? 'am' : 'en'));
  }, []);

  const t = useCallback(
    (en: string, am: string) => (lang === 'am' ? am : en),
    [lang],
  );

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export const ALL_VEHICLE_TYPES: VehicleType[] = [
  'bajaj',
  'sedan',
  'suv',
  'minibus',
  'pickup',
  'motorcycle',
];

export function getVehicleTypeLabel(type: VehicleType, lang: Language): string {
  switch (type) {
    case 'bajaj':
      return lang === 'am' ? 'ባጃጅ' : 'Bajaj';
    case 'sedan':
      return lang === 'am' ? 'ሴዳን' : 'Sedan';
    case 'suv':
      return lang === 'am' ? 'ኤስዩቪ' : 'SUV';
    case 'minibus':
      return lang === 'am' ? 'ሚኒባስ' : 'Minibus';
    case 'pickup':
      return lang === 'am' ? 'ፒክአፕ' : 'Pickup';
    case 'motorcycle':
      return lang === 'am' ? 'ሞተር ሳይክል' : 'Motorcycle';
  }
}

export function formatAllowedVehiclesText(
  allowed: VehicleType[] | undefined,
  lang: Language,
): string {
  if (!allowed || allowed.length === 0 || allowed.length === ALL_VEHICLE_TYPES.length) {
    return lang === 'am' ? 'ሁሉም ተሽከርካሪዎች' : 'All vehicles';
  }
  return allowed.map((v) => getVehicleTypeLabel(v, lang)).join(', ');
}

export function LanguageToggle({ className = '' }: { className?: string }) {
  const { lang, setLang } = useLanguage();
  return (
    <div
      role="group"
      aria-label="Language switcher"
      className={`inline-flex items-center p-0.5 rounded-xl bg-[#111E19] border border-[#243E34] shrink-0 ${className}`}
    >
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
          lang === 'en'
            ? 'bg-[#10B981] text-[#041A12]'
            : 'text-[#A6BEB4] hover:text-[#F1F7F4]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang('am')}
        className={`min-h-[32px] px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
          lang === 'am'
            ? 'bg-[#10B981] text-[#041A12]'
            : 'text-[#A6BEB4] hover:text-[#F1F7F4]'
        }`}
      >
        አማ
      </button>
    </div>
  );
}

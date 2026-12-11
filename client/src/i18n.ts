import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import enCommon from './locales/en/common.json';
import enAuth from './locales/en/auth.json';
import enPurpose from './locales/en/purpose.json';
import enDashboard from './locales/en/dashboard.json';
import enErp from './locales/en/erp.json';

import knCommon from './locales/kn/common.json';
import knAuth from './locales/kn/auth.json';
import knPurpose from './locales/kn/purpose.json';
import knDashboard from './locales/kn/dashboard.json';
import knErp from './locales/kn/erp.json';

import hiCommon from './locales/hi/common.json';
import hiAuth from './locales/hi/auth.json';
import hiPurpose from './locales/hi/purpose.json';
import hiDashboard from './locales/hi/dashboard.json';
import hiErp from './locales/hi/erp.json';

export const LANGUAGE_STORAGE_KEY = 'hexora_lang';
export const SUPPORTED_LANGUAGES = ['en', 'kn', 'hi'] as const;

const getInitialLanguage = (): string => {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && (SUPPORTED_LANGUAGES as readonly string[]).includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return 'en';
};

const initialLang = getInitialLanguage();

i18n.use(initReactI18next).init({
  resources: {
    en: {
      common: enCommon,
      auth: enAuth,
      purpose: enPurpose,
      dashboard: enDashboard,
      erp: enErp,
    },
    kn: {
      common: knCommon,
      auth: knAuth,
      purpose: knPurpose,
      dashboard: knDashboard,
      erp: knErp,
    },
    hi: {
      common: hiCommon,
      auth: hiAuth,
      purpose: hiPurpose,
      dashboard: hiDashboard,
      erp: hiErp,
    },
  },
  lng: initialLang,
  fallbackLng: 'en',
  ns: ['common', 'auth', 'purpose', 'dashboard', 'erp'],
  defaultNS: 'common',
  interpolation: {
    escapeValue: false,
  },
});

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLang;
}

i18n.on('languageChanged', (lng) => {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lng);
  } catch {
    // Ignore storage errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lng;
  }
});

export default i18n;

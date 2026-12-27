import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import vi from '../locales/vi.json';
import en from '../locales/en.json';
import fr from '../locales/fr.json';
import ja from '../locales/ja.json';
import ko from '../locales/ko.json';

export const SUPPORTED_LANGUAGES = ['vi', 'en', 'fr', 'ja', 'ko'];

export function normalizeLanguage(raw) {
  const code = String(raw || '').split('-')[0].toLowerCase();
  return SUPPORTED_LANGUAGES.includes(code) ? code : 'vi';
}

function getInitialLanguage() {
  try {
    const saved = localStorage.getItem('language');
    if (saved) return normalizeLanguage(saved);
  } catch {
    /* ignore storage restrictions (e.g. private browsing) */
  }
  return 'vi';
}

const initialLng = getInitialLanguage();

i18n
  .use(initReactI18next)
  .init({
    resources: {
      vi: { translation: vi },
      en: { translation: en },
      fr: { translation: fr },
      ja: { translation: ja },
      ko: { translation: ko },
    },
    lng: initialLng,
    fallbackLng: 'en',
    supportedLngs: SUPPORTED_LANGUAGES,
    nonExplicitSupportedLngs: true,
    interpolation: {
      escapeValue: false,
    },
  });

if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLng;
}

i18n.on('languageChanged', (lng) => {
  const normalized = normalizeLanguage(lng);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = normalized;
  }
  try {
    localStorage.setItem('language', normalized);
  } catch {
    /* ignore storage restrictions */
  }
});

export default i18n;

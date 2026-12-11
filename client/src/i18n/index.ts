import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './en.json'
import hi from './hi.json'

export const SUPPORTED_LANGUAGES = ['en', 'hi'] as const
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number]

// Strip file-level review metadata before passing translation keys to i18next
const { _meta: _hindiReviewMeta, ...hiTranslations } = hi
void _hindiReviewMeta

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    hi: { translation: hiTranslations },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
})

export default i18n

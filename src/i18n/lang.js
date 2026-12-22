// Выбранный язык. Отдельно от React, чтобы его могли читать и обычные модули.
const STORAGE_KEY = 'mm_lang'

export const LANGUAGES = ['ru', 'en']

export function readStoredLang() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return LANGUAGES.includes(stored) ? stored : null
  } catch {
    return null
  }
}

export function storeLang(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang)
  } catch {
    // ignore
  }
}

// Язык по умолчанию — язык браузера: русский или английский для всех остальных
export function getInitialLang() {
  return readStoredLang() ?? (navigator.language?.toLowerCase().startsWith('ru') ? 'ru' : 'en')
}

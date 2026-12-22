import { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { getInitialLang, LANGUAGES, storeLang } from '../i18n/lang'
import { translate } from '../i18n/translate'
import { clearDemoPageCache } from '../utils/demoMode'

// eslint-disable-next-line react-refresh/only-export-components
export const LanguageContext = createContext(null)

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(getInitialLang)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const setLang = useCallback((next) => {
    if (!LANGUAGES.includes(next)) return
    storeLang(next)
    // Демо-профили написаны на двух языках: убираем сохранённые на прежнем
    clearDemoPageCache()
    setLangState(next)
  }, [])

  const value = useMemo(
    () => ({ lang, setLang, t: (key, params) => translate(lang, key, params) }),
    [lang, setLang],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

import { useEffect } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { useLanguage } from '../context/useLanguage'
import { LANGUAGES, readStoredLang } from '../i18n/lang'

// Прямая ссылка /demo: включает демо и сразу открывает ленту.
// Язык: из ссылки (/demo?lang=ru), иначе выбранный раньше, иначе английский.
export default function DemoPage() {
  const { isDemo, startDemo } = useAuth()
  const { setLang } = useLanguage()
  const [searchParams] = useSearchParams()
  const linkLang = searchParams.get('lang')

  useEffect(() => {
    if (LANGUAGES.includes(linkLang)) setLang(linkLang)
    else if (!isDemo) setLang(readStoredLang() ?? 'en')
    if (!isDemo) startDemo()
  }, [isDemo, startDemo, setLang, linkLang])

  return isDemo ? <Navigate to="/swipe" replace /> : null
}

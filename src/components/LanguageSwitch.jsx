import { useLanguage } from '../context/useLanguage'

const OPTIONS = [
  { value: 'ru', label: 'RU', name: 'Русский' },
  { value: 'en', label: 'EN', name: 'English' },
]

export default function LanguageSwitch() {
  const { lang, setLang, t } = useLanguage()

  return (
    <div className="lang-switch" role="group" aria-label={t('common.language')}>
      {OPTIONS.map(({ value, label, name }) => (
        <button
          key={value}
          type="button"
          lang={value}
          aria-label={name}
          aria-pressed={lang === value}
          className={'lang-switch__btn' + (lang === value ? ' lang-switch__btn--active' : '')}
          onClick={() => setLang(value)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

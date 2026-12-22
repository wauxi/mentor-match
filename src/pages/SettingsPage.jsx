import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Globe, LogOut, Moon, Trash2, User } from 'lucide-react'
import { deleteMyAccount } from '../utils/api'
import LanguageSwitch from '../components/LanguageSwitch'
import { useAuth } from '../context/useAuth'
import { useLanguage } from '../context/useLanguage'
import { useTheme } from '../context/useTheme'

export default function SettingsPage() {
  const navigate = useNavigate()
  const { signOut, isDemo } = useAuth()
  const { t } = useLanguage()
  const { isDark, toggleTheme } = useTheme()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const onEditProfile = () => navigate('/onboarding')

  const onSignOut = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  const onDeleteAccount = async () => {
    const confirmed = window.confirm(t('settings.deleteConfirm'))
    if (!confirmed) return

    setLoading(true)
    setError('')

    try {
      await deleteMyAccount()
      await signOut()
      navigate('/login', { replace: true })
    } catch (deleteError) {
      console.error(deleteError)
      setError(
        deleteError?.message === 'session_expired'
          ? 'settings.sessionExpired'
          : 'settings.deleteFailed',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="settings-page">
      <div className="settings-page__header">
        <h1 className="settings-page__title">{t('nav.settings')}</h1>
      </div>

      <div className="settings-page__scroll">
        {/* Аккаунт */}
        <div>
          <h2 className="settings-group__title">{t('settings.account')}</h2>
          <div className="glass settings-group__card">
            <button type="button" className="settings-item" onClick={onEditProfile}>
              <span className="settings-item__icon settings-item__icon--profile">
                <User size={16} strokeWidth={2.2} />
              </span>
              <span className="settings-item__label">{t('settings.editProfile')}</span>
              <ChevronRight size={16} className="settings-item__chevron" />
            </button>
          </div>
        </div>

        {/* Приложение */}
        <div>
          <h2 className="settings-group__title">{t('settings.app')}</h2>
          <div className="glass settings-group__card">
            <button
              type="button"
              className="settings-item"
              onClick={toggleTheme}
              aria-pressed={isDark}
            >
              <span className="settings-item__icon settings-item__icon--theme">
                <Moon fill="#fff" size={14} strokeWidth={1} />
              </span>
              <span className="settings-item__label">{t('settings.darkTheme')}</span>
              <span className={'settings-toggle' + (isDark ? ' settings-toggle--on' : '')}>
                <span className="settings-toggle__thumb" />
              </span>
            </button>

            <div className="settings-item settings-item--static">
              <span className="settings-item__icon settings-item__icon--lang">
                <Globe size={16} strokeWidth={2.2} />
              </span>
              <span className="settings-item__label">{t('common.language')}</span>
              <LanguageSwitch />
            </div>
          </div>
        </div>

        {/* Опасная зона */}
        <div>
          <div className="glass settings-group__card">
            <button type="button" className="settings-item" onClick={onSignOut}>
              <span className="settings-item__icon settings-item__icon--logout">
                <LogOut size={16} strokeWidth={2.2} />
              </span>
              <span className="settings-item__label">{t(isDemo ? 'settings.exitDemo' : 'settings.signOut')}</span>
            </button>

            {!isDemo && <button
              type="button"
              className="settings-item"
              onClick={onDeleteAccount}
              disabled={loading}
            >
              <span className="settings-item__icon settings-item__icon--delete">
                <Trash2 size={16} strokeWidth={2.2} />
              </span>
              <span className="settings-item__label settings-item__label--danger">
                {t(loading ? 'settings.deleting' : 'settings.delete')}
              </span>
            </button>}
          </div>
          {error && <p className="settings-page__error">{t(error)}</p>}
        </div>

        <div className="settings-page__version">Mentor Match v1.0.0</div>
      </div>
    </div>
  )
}

import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { useLanguage } from '../context/useLanguage'

export default function ProfileRoute({ children }) {
  const { user, loading, profileComplete } = useAuth()
  const { t } = useLanguage()

  if (loading) return <div className="page-shell">{t('common.loading')}</div>
  if (!user) return <Navigate to="/login" replace />
  if (profileComplete === null) return <div className="page-shell">{t('common.loading')}</div>
  if (profileComplete === false) return <Navigate to="/onboarding" replace />
  return children
}

import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { useLanguage } from '../context/useLanguage'

export default function DemoBar() {
  const { signOut } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()

  const onExit = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="demo-bar">
      <span>{t('demo.bar')}</span>
      <button type="button" className="demo-bar__exit" onClick={onExit}>
        {t('demo.exit')}
      </button>
    </div>
  )
}

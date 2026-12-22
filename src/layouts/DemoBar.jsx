import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'

export default function DemoBar() {
  const { signOut } = useAuth()
  const navigate = useNavigate()

  const onExit = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="demo-bar">
      <span>Демо: люди вымышлены</span>
      <button type="button" className="demo-bar__exit" onClick={onExit}>
        Выйти
      </button>
    </div>
  )
}

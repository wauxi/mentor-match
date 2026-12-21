import { useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'

// Прямая ссылка /demo: включает демо и сразу открывает ленту
export default function DemoPage() {
  const { isDemo, startDemo } = useAuth()

  useEffect(() => {
    if (!isDemo) startDemo()
  }, [isDemo, startDemo])

  return isDemo ? <Navigate to="/swipe" replace /> : null
}

import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/auth'

export default function OnboardingGate({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (!loading && user?.needsOnboarding === true && !user.roles?.includes('Admin') && !location.pathname.startsWith('/admin') && !['/onboarding', '/profile'].includes(location.pathname)) return <Navigate to="/onboarding" replace/>
  return children
}

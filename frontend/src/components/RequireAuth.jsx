import { Alert, CircularProgress } from '@mui/material'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/auth'

export default function RequireAuth({ children, admin = false }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="empty-state"><CircularProgress size={24}/></div>
  if (admin && !user) return <Navigate to="/admin/login" replace/>
  if (!user) return <div className="empty-state"><h2>Your own little reading world.</h2><p>Sign in to keep your reading progress, reviews, and private journals together.</p><Link className="button primary" to="/login">Sign in or create an account</Link></div>
  if (admin && !user.roles.includes('Admin')) return <div className="empty-state"><h1>403 · Administrator access required</h1><Alert severity="warning">This page is for administrators.</Alert><Link to="/admin/login">Administrator sign in</Link></div>
  return children
}

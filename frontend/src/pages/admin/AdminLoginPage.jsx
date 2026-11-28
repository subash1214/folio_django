import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Alert, Button, CircularProgress, TextField } from '@mui/material'
import { useAuth } from '../../hooks/auth'

export default function AdminLoginPage() {
  const { user, loading, signIn, signOut } = useAuth()
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [message, setMessage] = useState(''), [pending, setPending] = useState(false)
  if (loading) return <CircularProgress aria-label="Checking session"/>
  if (user?.roles.includes('Admin')) return <Navigate to="/admin" replace/>
  async function submit(event) {
    event.preventDefault(); setPending(true); setMessage('')
    try {
      const signedIn = await signIn({ email, password })
      if (!signedIn.roles.includes('Admin')) { await signOut(); setMessage('This sign-in is for administrators.') }
    } catch (error) { setMessage(error.message) }
    finally { setPending(false); setPassword('') }
  }
  return <section className="paper-panel"><div className="page-intro"><span className="eyebrow">FOLIO ADMINISTRATION</span><h1>Administrator sign in</h1><p>Care for your library and its readers.</p></div><form className="account-form" onSubmit={submit}>
    <TextField label="Email address" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)}/><TextField label="Password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)}/>
    <div aria-live="polite">{message && <Alert severity="warning">{message}</Alert>}</div><Button type="submit" variant="contained" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</Button></form><div className="auth-links"><Link to="/admin/register">Create an administrator account</Link><Link to="/forgot-password">Forgot password?</Link></div></section>
}

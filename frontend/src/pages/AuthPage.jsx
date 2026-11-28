import { useState } from 'react'
import { Alert, Button, TextField } from '@mui/material'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/auth'
import { api } from '../services/api'

export default function AuthPage({ kind = 'login' }) {
  const [params] = useSearchParams()
  const [email, setEmail] = useState(params.get('email') || '')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const register = kind === 'register', forgot = kind === 'forgot', reset = kind === 'reset'
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      if (forgot) { const result = await api('/auth/forgot-password', { method: 'POST', body: { email }, retryAuth: false }); setSuccess(result.message) }
      else if (reset) { const result = await api('/auth/reset-password', { method: 'POST', body: { email, password, token: params.get('token') || '' }, retryAuth: false }); setSuccess(result.message) }
      else { const reader = await signIn({ email, password, displayName: name }, register); navigate(reader.needsOnboarding ? '/onboarding' : '/for-you') }
    } catch (failure) { setError(failure.message) } finally { setBusy(false) }
  }
  return <div className="auth-page"><span className="eyebrow">A PLACE FOR YOUR READING LIFE</span><h1>{register ? 'Your next chapter starts here.' : forgot ? 'Let’s get you back in.' : reset ? 'A fresh start.' : 'Welcome back, book lover.'}</h1><p>{register ? 'Save stories. Leave thoughts. Find your people between the pages.' : 'Your bookshelf is waiting for you.'}</p><form className="account-form" onSubmit={submit}>{error && <Alert severity="error">{error}</Alert>}{success && <Alert severity="success">{success}<Link to="/login"> Sign in</Link></Alert>}{register && <TextField label="Display name" value={name} onChange={event => setName(event.target.value)} required autoComplete="nickname" slotProps={{ htmlInput: { minLength: 2, maxLength: 80 } }}/>}<TextField label="Email address" type="email" value={email} onChange={event => setEmail(event.target.value)} required autoComplete="email"/>{!forgot && <TextField label="Password" type="password" value={password} onChange={event => setPassword(event.target.value)} required autoComplete={register || reset ? 'new-password' : 'current-password'} slotProps={{ htmlInput: { minLength: register || reset ? 12 : 1, maxLength: 128 } }} helperText={register || reset ? 'At least 12 characters, including uppercase, lowercase, a number, and a symbol.' : undefined}/>}<Button variant="contained" type="submit" disabled={busy}>{busy ? 'One moment…' : register ? 'Create my account' : forgot ? 'Send reset link' : reset ? 'Update password' : 'Sign in'}</Button></form><div className="auth-links">{kind === 'login' ? <><Link to="/register">New here? Create an account</Link><Link to="/forgot-password">Forgot password?</Link></> : <Link to="/login">Back to sign in</Link>}</div></div>
}

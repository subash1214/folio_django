import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert, Button, TextField } from '@mui/material'
import { api } from '../../services/api'

export default function AdminRegisterPage() {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  async function submit(event) {
    event.preventDefault(); setError('')
    if (password !== confirmation) { setError('Passwords do not match.'); return }
    setPending(true)
    try {
      const result = await api('/auth/admin-register', { method: 'POST', retryAuth: false, body: { email: email.trim(), displayName: name.trim(), password } })
      setSuccess(result.message); setPassword(''); setConfirmation('')
    } catch (failure) { setError(failure.message) }
    finally { setPending(false) }
  }
  return <section className="paper-panel"><div className="page-intro"><span className="eyebrow">FOLIO ADMINISTRATION</span><h1>Create an administrator account</h1><p>Join the team caring for your library and its readers.</p></div>
    {success ? <Alert severity="success">{success}</Alert> : <>
      <form className="account-form" onSubmit={submit}>
        {error && <Alert severity="error">{error}</Alert>}
        <TextField label="Display name" autoComplete="nickname" required value={name} onChange={event => setName(event.target.value)} slotProps={{ htmlInput: { minLength: 2, maxLength: 80 } }}/>
        <TextField label="Email address" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} slotProps={{ htmlInput: { maxLength: 254 } }}/>
        <TextField label="Password" type="password" autoComplete="new-password" required value={password} onChange={event => setPassword(event.target.value)} helperText="At least 12 characters, including uppercase, lowercase, a number, and a symbol." slotProps={{ htmlInput: { minLength: 12, maxLength: 128 } }}/>
        <TextField label="Confirm password" type="password" autoComplete="new-password" required value={confirmation} onChange={event => setConfirmation(event.target.value)} slotProps={{ htmlInput: { minLength: 12, maxLength: 128 } }}/>
        <Button type="submit" variant="contained" disabled={pending}>{pending ? 'Creating account…' : 'Create administrator account'}</Button>
      </form>
    </>}
    <div className="auth-links"><Link to="/admin/login">Back to administrator sign in</Link></div>
  </section>
}

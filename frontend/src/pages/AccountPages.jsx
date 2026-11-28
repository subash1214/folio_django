import { useState } from 'react'
import { Alert, Button, Checkbox, FormControlLabel, TextField } from '@mui/material'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/auth'
import { useShelf, useStats } from '../hooks/queries'
import { Icon } from '../UI'
import { loadLibrary } from '../lib'
import DailyQuote from '../components/DailyQuote'

export function DashboardPage() {
  const { user } = useAuth()
  const stats = useStats(), shelf = useShelf()
  const [localCount] = useState(() => { try { return Object.keys(loadLibrary().shelf).length } catch { return 0 } })
  return <><div className="page-intro"><span className="eyebrow">A LITTLE, EVERY DAY</span><h1>{user ? `${user.displayName}’s reading life.` : 'Your next chapter, all in one place.'}</h1><p>Your stories, small milestones, and thoughts worth keeping.</p></div>
    {!user && <section className="dashboard-welcome"><div><span className="eyebrow">MAKE ROOM FOR READING</span><h2>A bookshelf that follows you.</h2><p>Sign in to keep your progress and private notes together. Your existing browser library is still available.</p><div className="action-row"><Link className="button primary" to="/register">Create an account<Icon name="arrow" size={16}/></Link><Link className="button secondary" to="/login">Sign in</Link></div></div><Icon name="book" size={100}/></section>}
    {stats.error && <Alert severity="error">{stats.error.message}</Alert>}
    {user && <div className="action-row"><Link className="button primary" to="/for-you">Books for you</Link><Link className="text-button" to="/onboarding">Edit reading interests</Link></div>}
    {user && <div className="shelf-stats">{[['saved', 'books saved'], ['reading', 'currently reading'], ['finished', 'books finished'], ['pagesRead', 'pages explored']].map(([key, label]) => <div key={key}><strong>{stats.data ? stats.data[key] : '—'}</strong><span>{label}</span></div>)}</div>}
    <div className="dashboard-cards">{[['shelf', 'Your bookshelf', 'Make room for the books you want to read next.', '/shelf'], ['search', 'Book Detective', 'Find a title from the scene you still remember.', '/detective'], ['leaf', 'A book for your mood', 'Let your day guide your next reading choice.', '/mood'], ['capsule', 'A letter to later', 'Leave a thought for your future reading self.', '/capsules']].map(([icon, title, copy, url]) => <Link className="dashboard-card" to={url} key={url}><Icon name={icon} size={26}/><h2>{title}</h2><p>{copy}</p><span className="text-button">Open<Icon name="arrow" size={15}/></span></Link>)}</div>
    {shelf.error && <Alert severity="error">{shelf.error.message}</Alert>}
    {shelf.data?.filter(item => item.status === 'reading').map(item => <Link className="continue-row" key={item.book.bookId} to={item.book.canRead ? `/read/${item.book.bookId}` : `/books/${item.book.bookId}`}><Icon name="bookmark"/><span><strong>{item.book.title}</strong><small>Continue from page {item.currentPage}</small></span><Icon name="arrow"/></Link>)}
    <DailyQuote/>
    <section className="local-library-card"><div><h2>Your browser library is safe.</h2><p>{localCount ? `${localCount} saved ${localCount === 1 ? 'book' : 'books'} in this browser. ` : ''}Open your previous shelf, imported books, and notes.</p></div><Link className="button secondary" to="/local-library">Open local library</Link></section>
  </>
}

export function ProfilePage() {
  const { user, updateProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const [name, setName] = useState(user.displayName)
  const [goal, setGoal] = useState(user.readingGoal)
  const [shield, setShield] = useState(user.spoilerShield)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [success, setSuccess] = useState('')
  async function save(event) { event.preventDefault(); setBusy(true); setError(''); setSuccess(''); try { await updateProfile({ displayName: name, readingGoal: Number(goal), spoilerShield: shield }); setSuccess('Your reading preferences are saved.') } catch (failure) { setError(failure.message) } finally { setBusy(false) } }
  async function logout() { setError(''); try { await signOut(); navigate('/') } catch (failure) { setError(failure.message) } }
  return <div className="auth-page"><span className="eyebrow">YOUR READING LIFE</span><h1>Make yourself at home.</h1><p>{user.email}</p><form className="account-form" onSubmit={save}>{error && <Alert severity="error">{error}</Alert>}{success && <Alert severity="success">{success}</Alert>}<TextField label="Display name" required value={name} onChange={e => setName(e.target.value)} slotProps={{ htmlInput: { minLength: 2, maxLength: 80 } }}/><TextField label="Annual reading goal" type="number" required value={goal} onChange={e => setGoal(e.target.value)} slotProps={{ htmlInput: { min: 1, max: 1000 } }}/><FormControlLabel control={<Checkbox checked={shield} onChange={e => setShield(e.target.checked)}/>} label="Hide notes beyond my reading progress"/><Button type="submit" variant="contained" disabled={busy}>Save preferences</Button><Button onClick={logout}>Sign out</Button></form></div>
}

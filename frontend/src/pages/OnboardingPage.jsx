import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Autocomplete, Button, Chip, TextField } from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { api, queryString } from '../services/api'
import { useAuth } from '../hooks/auth'
import { useDebounced } from '../hooks/queries'

function PreferenceForm({ initial }) {
  const [step, setStep] = useState(0), [genres, setGenres] = useState(initial.genreIds)
  const [authors, setAuthors] = useState(initial.authors), [books, setBooks] = useState(initial.bookIds)
  const [search, setSearch] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const term = useDebounced(search), navigate = useNavigate(), cache = useQueryClient(), { reloadUser } = useAuth()
  const options = useQuery({ queryKey: ['preference-options', term], queryFn: () => api(`/me/preferences/options?${queryString({ search: term })}`) })
  function toggle(value, selected, setSelected, maximum) {
    setSelected(selected.includes(value) ? selected.filter(item => item !== value) : selected.length < maximum ? [...selected, value] : selected)
  }
  async function save(skip = false) {
    setBusy(true); setError('')
    try {
      await api('/me/preferences', { method: 'PUT', body: skip ? { genreIds: [], authors: [], bookIds: [] } : { genreIds: genres, authors, bookIds: books } })
      await reloadUser()
      await cache.invalidateQueries({ queryKey: ['for-you'] })
      await cache.invalidateQueries({ queryKey: ['reading-preferences'] })
      navigate('/for-you', { replace: true })
    } catch (failure) { setError(failure.message) } finally { setBusy(false) }
  }
  return <section className="paper-panel onboarding-panel">
    <p className="eyebrow">Step {step + 1} of 3</p>
    {error && <Alert severity="error">{error}</Alert>}
    {options.error && <Alert severity="error" action={<Button onClick={() => options.refetch()}>Retry</Button>}>{options.error.message}</Alert>}
    {options.isPending && <p role="status">Loading your catalog choices…</p>}
    {step === 0 && <><h2>Which genres draw you in?</h2><p>Choose up to five. You can leave any step empty.</p><div className="preference-chips">{options.data?.genres.map(g => <Chip key={g.genreId} component="button" type="button" label={g.name} clickable aria-pressed={genres.includes(g.genreId)} color={genres.includes(g.genreId) ? 'primary' : 'default'} disabled={busy || (!genres.includes(g.genreId) && genres.length >= 5)} onClick={() => toggle(g.genreId, genres, setGenres, 5)}/>)}</div></>}
    {step === 1 && <><h2>Any favorite authors?</h2><p>Optional: choose up to three from the collection.</p><Autocomplete multiple options={options.data?.authors || []} value={authors} disabled={busy} onChange={(_, next) => { if (next.length <= 3) setAuthors(next) }} getOptionDisabled={option => authors.length >= 3 && !authors.includes(option)} renderInput={params => <TextField {...params} label="Preferred authors"/>}/></>}
    {step === 2 && <><h2>Choose a few books.</h2><p>Pick up to three you enjoyed or want to try. This expresses interest; it does not mark them as read or rate them.</p><TextField fullWidth label="Find a book for your preferences" value={search} onChange={e => setSearch(e.target.value)} slotProps={{ htmlInput: { maxLength: 120 } }}/><p aria-live="polite">{books.length} of 3 selected. <Button size="small" disabled={busy || books.length === 0} onClick={() => setBooks([])}>Clear book choices</Button></p><div className="preference-books">{options.data?.books.map(book => <button type="button" key={book.bookId} aria-pressed={books.includes(book.bookId)} disabled={busy || (!books.includes(book.bookId) && books.length >= 3)} onClick={() => toggle(book.bookId, books, setBooks, 3)}><strong>{book.title}</strong><span>{book.author}</span></button>)}</div>{options.data?.books.length === 0 && <p>No catalog books match that search. Try another title or continue without books.</p>}</>}
    <div className="action-row"><Button disabled={busy || step === 0} onClick={() => setStep(step - 1)}>Back</Button>{step < 2 ? <Button variant="contained" disabled={busy} onClick={() => setStep(step + 1)}>Continue</Button> : <Button variant="contained" disabled={busy} onClick={() => save()}>{busy ? 'Saving…' : 'Save and find books'}</Button>}
      {!initial.completed && <Button disabled={busy} onClick={() => save(true)}>Skip for now</Button>}
    </div>
  </section>
}

export default function OnboardingPage() {
  const { user } = useAuth()
  const preferences = useQuery({ queryKey: ['reading-preferences', user.id], queryFn: () => api('/me/preferences') })
  return <><div className="page-intro"><span className="eyebrow">YOUR FIRST CHAPTER</span><h1>Make your next read feel like you.</h1><p>A few optional choices help us suggest books before you build a reading history. You can change them anytime.</p></div>{preferences.error && <Alert severity="error" action={<Button onClick={() => preferences.refetch()}>Retry</Button>}>{preferences.error.message}</Alert>}{preferences.isPending && <p role="status">Loading preferences…</p>}{preferences.data && <PreferenceForm initial={preferences.data}/>}</>
}

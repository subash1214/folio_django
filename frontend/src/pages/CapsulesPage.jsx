import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, Autocomplete, Button, TextField } from '@mui/material'
import { Link, useLocation } from 'react-router-dom'
import { api } from '../services/api'
import { useBooks, useDebounced } from '../hooks/queries'
import useNotes from '../hooks/useNotes'
import RequireAuth from '../components/RequireAuth'
import { Icon } from '../UI'

export default function CapsulesPage() {
  const location = useLocation()
  const cache = useQueryClient()
  const [search, setSearch] = useState('')
  const [book, setBook] = useState(location.state?.book || null)
  const [body, setBody] = useState('')
  const [page, setPage] = useState(1)
  const [date, setDate] = useState('')
  const books = useBooks({ search: useDebounced(search), pageSize: 30 })
  const notes = useNotes()
  const save = useMutation({ mutationFn: () => {
    if (!book || !body.trim()) throw new Error('Choose a book and write a thought.')
    if (date && (!Number.isFinite(Date.parse(date)) || Date.parse(date) <= Date.now())) throw new Error('Choose a future time for your capsule.')
    return api('/me/notes', { method: 'POST', body: { bookId: book.bookId, body: body.trim(), page: Number(page), unlockAt: date ? new Date(date).toISOString() : null } })
  }, onSuccess: () => { setBody(''); setDate(''); cache.invalidateQueries({ queryKey: ['notes'] }) } })
  const remove = useMutation({ mutationFn: id => api(`/me/notes/${id}`, { method: 'DELETE' }), onSuccess: () => cache.invalidateQueries({ queryKey: ['notes'] }) })
  return <><div className="page-intro"><span className="eyebrow">A LETTER TO YOUR FUTURE SELF</span><h1>Some thoughts deserve a little time.</h1><p>Leave a note in the margins. Meet yourself here again someday.</p></div><RequireAuth>
    <div className="capsule-layout"><section className="paper-panel"><Icon name="capsule" size={28}/><h2>Time Capsule Marginalia</h2>
      <form className="account-form" onSubmit={e => { e.preventDefault(); save.mutate() }}>
        <Autocomplete options={books.data?.items || []} value={book} getOptionLabel={option => option.title} isOptionEqualToValue={(a, b) => a.bookId === b.bookId} filterOptions={options => options} onChange={(_, value) => setBook(value)} onInputChange={(_, value) => setSearch(value)} renderInput={params => <TextField {...params} label="Find a book" required/>}/>
        <TextField label="Your thought" multiline minRows={4} required value={body} onChange={e => setBody(e.target.value)} slotProps={{ htmlInput: { maxLength: 3000 } }}/>
        <TextField label="Page" type="number" required value={page} onChange={e => setPage(e.target.value)} slotProps={{ htmlInput: { min: 1, max: 100000 } }}/>
        <TextField label="Open after (optional)" type="datetime-local" slotProps={{ inputLabel: { shrink: true }, htmlInput: { step: 1 } }} value={date} onChange={e => setDate(e.target.value)}/>
        <p className="form-hint">Choose a time in your device’s local timezone. A capsule appears in its book when it opens, or when you next visit the book. Spoiler Shield keeps its text hidden until you reach the saved page.</p>
        {save.error && <Alert severity="error">{save.error.message}</Alert>}
        {save.isSuccess && <Alert severity="success">Your moment is saved to this book.</Alert>}
        <Button variant="contained" type="submit" disabled={save.isPending || !book}>{date ? 'Seal this moment' : 'Save marginalia'}</Button>
      </form>
    </section><section><div className="section-heading"><h2>Your moments in the margins</h2><span className="count-pill">{notes.data?.length || 0}</span></div>
      {(notes.error || remove.error) && <Alert severity="error">{(notes.error || remove.error).message}</Alert>}
      {notes.data?.map(note => <article className={`note-card ${note.state === 'open' ? '' : 'note-locked'}`} key={note.id}>
        <div className="note-meta"><span><Icon name={note.state === 'sealed' ? 'capsule' : note.state === 'spoiler' ? 'shield' : 'bookmark'} size={17}/>{note.state === 'sealed' ? 'SEALED FOR LATER' : note.state === 'spoiler' ? 'SPOILER SHIELD' : 'A MOMENT IN THE MARGINS'}</span></div>
        <h3><Link to={`/books/${note.bookId}`}>{note.bookTitle}</Link></h3>
        <p className="note-body">{note.state === 'open' ? note.body : note.state === 'sealed' ? `Opens ${new Date(note.unlockAt).toLocaleString()}` : `Reach page ${note.page} to reveal this thought.`}</p>
        <footer><span>Page {note.page}</span><Button component={Link} to={`/books/${note.bookId}`}>View book</Button><Button size="small" color="error" disabled={remove.isPending} onClick={() => { if (window.confirm('Delete this note permanently?')) remove.mutate(note.id) }}>Delete note</Button></footer>
      </article>)}
      {notes.data?.length === 0 && <p className="section-description">Your first thought belongs right here.</p>}
    </section></div>
  </RequireAuth></>
}

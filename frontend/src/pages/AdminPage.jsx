import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Checkbox, FormControlLabel, MenuItem, TextField } from '@mui/material'
import { api, queryString } from '../services/api'
import { genres } from '../data'

const blank = () => ({ title: '', author: '', description: '', genreType: 1, isbn: '', publishedDate: new Date().toISOString().slice(0, 10), isActive: true, isFree: false, license: '', coverColor: '#244c3d', readTimeMinutes: 0, chapterCount: 0, storyStructureTags: [] })

export default function AdminPage() {
  const cache = useQueryClient()
  const [form, setForm] = useState(blank), [editing, setEditing] = useState(null)
  const [search, setSearch] = useState(''), [page, setPage] = useState(1), [success, setSuccess] = useState('')
  const catalog = useQuery({ queryKey: ['admin-books', search, page], queryFn: () => api(`/books/manage?${queryString({ search, page, pageSize: 12 })}`) })
  function refresh() {
    for (const key of ['books', 'book', 'admin-books', 'featured', 'for-you', 'shelf', 'status', 'admin']) cache.invalidateQueries({ queryKey: [key] })
  }
  function field(name, value) { setForm(current => ({ ...current, [name]: value })); setSuccess('') }
  function edit(book) {
    setEditing(book.bookId)
    setForm({ ...blank(), ...book, publishedDate: book.publishedDate.slice(0, 10), license: book.license || '', isbn: book.isbn || '' })
    setSuccess(''); save.reset()
  }
  const save = useMutation({
    mutationFn: () => api(editing ? `/books/${editing}` : '/books', { method: editing ? 'PUT' : 'POST', body: { ...form, publishedDate: `${form.publishedDate}T00:00:00Z` } }),
    onSuccess: result => { if (result?.bookId) setEditing(result.bookId); setSuccess('Book saved. Update the semantic index after changing its description or tags.'); refresh() },
  })
  const upload = useMutation({
    mutationFn: async ({ file, kind, bookId }) => {
      const body = new FormData(); body.append('file', file)
      return api(`/books/${bookId}/${kind}`, { method: 'POST', body })
    },
    onSuccess: () => { setSuccess('Upload saved. Free reading also requires a license and an active book.'); refresh() },
  })
  const busy = save.isPending || upload.isPending
  function uploadSelected(event, kind) {
    const file = event.target.files?.[0]
    if (file && editing) upload.mutate({ file, kind, bookId: editing })
    event.target.value = ''
  }
  return <>
    <div className="page-intro"><span className="eyebrow">THE LIBRARIAN’S DESK</span><h1>Care for the collection.</h1><p>Edit the catalog, prepare reading editions, and update discovery.</p></div>
    <div aria-live="polite">{success && <Alert severity="success">{success}</Alert>}</div>
    {(save.error || upload.error || catalog.error) && <Alert severity="error">{(save.error || upload.error || catalog.error).message}</Alert>}
    <div className="dashboard-cards">
      <section className="paper-panel"><h2>{editing ? 'Edit book' : 'Add a book'}</h2>
        <form className="account-form" onSubmit={e => { e.preventDefault(); setSuccess(''); save.mutate() }}>
          <TextField label="Title" required value={form.title} onChange={e => field('title', e.target.value)} slotProps={{ htmlInput: { maxLength: 200 } }}/>
          <TextField label="Author" required value={form.author} onChange={e => field('author', e.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }}/>
          <TextField label="Description" multiline minRows={4} value={form.description} onChange={e => field('description', e.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }}/>
          <TextField label="Genre" select value={form.genreType} onChange={e => field('genreType', Number(e.target.value))}>{genres.slice(1).map((name, i) => <MenuItem key={name} value={i + 1}>{name}</MenuItem>)}<MenuItem value={9}>Unclassified</MenuItem></TextField>
          <TextField label="ISBN" value={form.isbn} onChange={e => field('isbn', e.target.value)} slotProps={{ htmlInput: { maxLength: 20 } }}/>
          <TextField label="Publication date" type="date" required value={form.publishedDate} onChange={e => field('publishedDate', e.target.value)} slotProps={{ inputLabel: { shrink: true } }}/>
          <TextField label="Reading time (minutes)" type="number" value={form.readTimeMinutes} onChange={e => field('readTimeMinutes', Number(e.target.value))} slotProps={{ htmlInput: { min: 0, max: 100000 } }}/>
          <TextField label="Chapter count" type="number" value={form.chapterCount} onChange={e => field('chapterCount', Number(e.target.value))} slotProps={{ htmlInput: { min: 0, max: 10000 } }}/>
          <FormControlLabel control={<Checkbox checked={form.isActive} onChange={e => field('isActive', e.target.checked)}/>} label="Visible in catalog"/>
          <FormControlLabel control={<Checkbox checked={form.isFree} onChange={e => field('isFree', e.target.checked)}/>} label="Available for free reading"/>
          <TextField label="License or public domain statement" required={form.isFree} value={form.license} onChange={e => field('license', e.target.value)} slotProps={{ htmlInput: { maxLength: 100 } }}/>
          <Button variant="contained" type="submit" disabled={busy}>{save.isPending ? 'Saving…' : editing ? 'Save changes' : 'Add to collection'}</Button>
          {editing && <Button disabled={busy} onClick={() => { setEditing(null); setForm(blank()); setSuccess(''); save.reset() }}>Start a new book</Button>}
        </form>
        {editing && <div className="admin-upload"><h3>Reading edition and cover</h3><p className="form-hint">Upload UTF-8 plain text for the online reader (up to 30 MB), or a cover image (up to 2 MB).</p>
          <label>Reading file<input type="file" accept=".txt,text/plain" disabled={busy} onChange={e => uploadSelected(e, 'file')}/></label>
          <label>Cover image<input type="file" accept=".png,.jpg,.jpeg,.webp" disabled={busy} onChange={e => uploadSelected(e, 'cover')}/></label>
        </div>}
      </section>
      <section className="paper-panel"><h2>Manage books</h2><TextField fullWidth label="Find a catalog book" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} slotProps={{ htmlInput: { maxLength: 200 } }}/>
        {catalog.isPending && <p>Loading the collection…</p>}
        {catalog.data?.items.length === 0 && <p>No books found.</p>}
        <div className="admin-book-list">{catalog.data?.items.map(book => <article key={book.bookId}><div><strong>{book.title}</strong><small>{book.author} · {book.isActive ? 'Visible' : 'Hidden'} · {book.canRead ? `Reading file: ${book.fileFormat}` : 'No free reading edition'}</small></div><Button disabled={busy} onClick={() => edit(book)} aria-label={`Edit ${book.title}`}>Edit</Button></article>)}</div>
        <div className="pagination"><Button disabled={page <= 1 || catalog.isFetching} onClick={() => setPage(page - 1)}>Previous</Button><span>Page {page}</span><Button disabled={!catalog.data || page >= catalog.data.totalPages || catalog.isFetching} onClick={() => setPage(page + 1)}>Next</Button></div>
      </section>
    </div>
  </>
}

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Pagination, TextField } from '@mui/material'
import { api, queryString } from '../services/api'
import { useDebounced } from '../hooks/queries'
import DiscoverFreeBooks from '../components/DiscoverFreeBooks'
import BookGrid from '../components/BookGrid'
import { Icon } from '../UI'

export function StructurePage() {
  const [mood, setMood] = useState('')
  const [input, setInput] = useState('')
  const search = useDebounced(input.trim())
  const [page, setPage] = useState(1)
  const moods = useQuery({ queryKey: ['reading-moods'], queryFn: ({ signal }) => api('/free-books/moods', { signal }), staleTime: 3600000 })
  const books = useQuery({ queryKey: ['structure', 'readable', mood, search, page], queryFn: ({ signal }) => api(`/recommendations/structure?${queryString({ mood, search, page })}`, { signal }) })
  const selected = moods.data?.find(option => option.id === mood)
  return <>
    <div className="page-intro"><span className="eyebrow">STORY STRUCTURES ? FOLLOW A FEELING</span><h1>Choose the feeling. Find the story.</h1><p>Explore free stories by the mood you want to read, with every book ready to open here.</p></div>
    <div className="structure-tags" aria-label="Reading moods">
      <button className={!mood ? 'selected' : ''} aria-pressed={!mood} onClick={() => { setMood(''); setPage(1) }}>All free books</button>
      {moods.data?.map(option => <button key={option.id} className={mood === option.id ? 'selected' : ''} aria-pressed={mood === option.id} onClick={() => { setMood(option.id); setPage(1) }}><Icon name={mood === option.id ? 'check' : 'leaf'} size={18}/>{option.label}</button>)}
    </div>
    {moods.isPending && <p role="status">Loading reading moods...</p>}
    {moods.error && <Alert severity="info" action={<Button onClick={() => moods.refetch()}>Retry</Button>}>Mood filters are unavailable. You can still browse all free books below.</Alert>}
    <p className="section-description">{selected?.description || 'Browse the full free reading collection, or choose a feeling above.'}</p>
    <p className="form-hint">Mood suggestions use words and themes in book descriptions. Stories can fit several feelings; these are suggestions, not a guarantee of tone.</p>
    <div className="catalog-search-row"><TextField fullWidth size="small" label="Search free stories by title or author" value={input} slotProps={{ htmlInput: { maxLength: 120 } }} onChange={event => { setInput(event.target.value); setPage(1) }}/></div>
    <DiscoverFreeBooks key={`${mood}:${search}`} mood={mood} search={search} moodOptions={moods.data || []}/>
    {(books.isPending || books.error || !!books.data?.items?.length) && <section className="page-section"><h2>More free stories from Folio</h2><BookGrid showReadAction books={books.data?.items} loading={books.isPending} error={books.error} retry={books.refetch}/>{books.data?.totalPages > 1 && <Pagination count={books.data.totalPages} page={page} onChange={(_, next) => setPage(next)} className="pagination"/>}</section>}
  </>
}

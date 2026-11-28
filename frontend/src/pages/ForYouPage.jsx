import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button } from '@mui/material'
import { Link } from 'react-router-dom'
import { api } from '../services/api'
import { useAuth } from '../hooks/auth'
import BookGrid from '../components/BookGrid'
import OpenBook from '../components/OpenBook'
import { useSaveBook, useShelf } from '../hooks/queries'

export default function ForYouPage() {
  const { user } = useAuth()
  const [view, setView] = useState('book')
  const shelf = useShelf(), save = useSaveBook()
  const recommendations = useQuery({ queryKey: ['for-you', user.id, 'readable'], queryFn: () => api('/recommendations/for-you?readableOnly=true') })
  const readableBooks = recommendations.data?.items.filter(book => book.isFree && book.canRead) || []
  function actions(book) {
    const saved = shelf.data?.some(entry => entry.book.bookId === book.bookId)
    return <><button className="folio-save" disabled={save.isPending} onClick={() => save.mutate({ bookId: book.bookId, saved })}>{saved ? 'Remove from bookshelf' : 'Save to bookshelf'}</button><Link className="folio-save" to={`/books/${book.bookId}`}>Book details</Link></>
  }
  return <><div className="page-intro"><span className="eyebrow">CHOSEN FOR YOUR CURIOSITY</span><h1>Books for you.</h1><p>{recommendations.data?.basis || 'Finding your next chapter…'}</p><Link className="text-button" to="/onboarding">Edit reading interests</Link><p className="form-hint">Only free books with a reading edition available in Folio. <Link to="/free-books">Explore more free books</Link>.</p></div>
    <div className="folio-view-switch" role="group" aria-label="Recommendation layout"><button aria-pressed={view === 'book'} onClick={() => setView('book')}>Book view</button><button aria-pressed={view === 'grid'} onClick={() => setView('grid')}>Grid view</button></div>
    {save.error && <Alert severity="error">{save.error.message}</Alert>}
    {recommendations.isSuccess && !readableBooks.length ? <p className="empty-state">No new free reading recommendations are available right now. <Link to="/free-books">Browse the free library</Link> to find your next read.</p> : view === 'grid' ? <BookGrid books={readableBooks} loading={recommendations.isPending} error={recommendations.error} retry={recommendations.refetch} showReadAction/> : <>
      {recommendations.isPending && <p role="status">Opening your recommendation book…</p>}
      {recommendations.error && <Alert severity="error" action={<Button onClick={() => recommendations.refetch()}>Retry</Button>}>{recommendations.error.message}</Alert>}
      {recommendations.data && <OpenBook books={readableBooks} actions={actions}/>}</>}
  </>
}

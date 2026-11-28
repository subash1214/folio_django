import { useQuery } from '@tanstack/react-query'
import { Alert } from '@mui/material'
import { Link, useParams } from 'react-router-dom'
import { api } from '../services/api'
import { previewBooks } from '../preview'
import { useAuth } from '../hooks/auth'
import { useSaveBook, useShelf } from '../hooks/queries'
import OpenBook from '../components/OpenBook'
import BookCapsules from '../components/BookCapsules'

const externalBook = book => ({ ...book, bookId: `gutenberg-${book.id}`, genreName: 'Project Gutenberg' })

export default function BookPage() {
  const { bookId } = useParams(), { user } = useAuth()
  const local = previewBooks.find(book => String(book.bookId) === bookId)
  const externalId = /^gutenberg-([1-9][0-9]*)$/.exec(bookId)?.[1]
  const query = useQuery({ queryKey: ['book', bookId], queryFn: async () => externalId ? externalBook(await api(`/free-books/${externalId}`)) : api(`/books/${bookId}`), enabled: !local })
  const book = local || query.data
  const related = useQuery({ queryKey: ['book-neighbors', bookId, user?.id], enabled: !!book && !local, queryFn: async () => {
    if (externalId) return (await api('/free-books?page=1&readableOnly=true')).items.map(externalBook)
    return (await api(user ? '/recommendations/for-you' : '/books?page=1&pageSize=12')).items
  } })
  const shelf = useShelf(), save = useSaveBook()
  if (!book) return <div className="page-section">{query.error ? <Alert severity="error">{query.error.message}</Alert> : <p role="status">Opening this book…</p>}<Link to="/">Back to Discover</Link></div>
  const books = [book, ...(local ? previewBooks : related.data || []).filter(candidate => String(candidate.bookId) !== bookId)]
  function actions(item) {
    if (!Number.isInteger(item.bookId)) return null
    const saved = shelf.data?.some(entry => entry.book.bookId === item.bookId)
    return user ? <button className="folio-save" disabled={save.isPending} onClick={() => save.mutate({ bookId: item.bookId, saved })}>{saved ? 'Remove from bookshelf' : 'Save to bookshelf'}</button> : <Link className="folio-save" to="/login">Sign in to save books</Link>
  }
  return <section className="book-showcase-page"><Link className="text-button" to="/">← Back to Discover</Link>
    {local && bookId !== 'sample' && <Alert severity="info">Preview title. Online saving is available for titles in the connected catalog.</Alert>}
    {save.error && <Alert severity="error">{save.error.message}</Alert>}
    <OpenBook key={bookId} books={books} titleHeading actions={actions} label="Book details and recommendations"/>
    {Number.isInteger(book.bookId) && <BookCapsules key={`capsules-${book.bookId}`} book={book}/>}
    {related.error && <p className="form-hint">More recommendations could not be loaded. This book is still available to explore.</p>}
    {book.license && <p className="form-hint">{book.license}</p>}
  </section>
}

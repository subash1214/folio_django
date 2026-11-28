import { Alert, Button } from '@mui/material'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/auth'
import { useSaveBook, useShelf } from '../hooks/queries'
import { BookCard, Empty } from '../UI'
import { normalizeBook } from '../lib'
import { uniqueBookEditions } from '../bookEditions'

export default function BookGrid({ books: editions = [], loading, error, retry, showReadAction = false }) {
  const books = uniqueBookEditions(editions)
  const navigate = useNavigate()
  const { user } = useAuth()
  const shelf = useShelf()
  const save = useSaveBook()
  function toggle(book) {
    if (!Number.isInteger(book.bookId)) { navigate(`/books/${book.bookId}`); return }
    if (!user) { navigate('/login'); return }
    save.mutate({ bookId: book.bookId, saved: shelf.data?.some(item => item.book.bookId === book.bookId) })
  }
  if (loading) return <div className="books-grid" aria-label="Loading books">{Array.from({ length: 6 }, (_, i) => <div className="book-skeleton" key={i}/>)}</div>
  if (error) return <Alert severity="error" action={retry && <Button color="inherit" onClick={retry}>Retry</Button>}>{error.message}</Alert>
  if (!books.length) return <Empty icon="search" title="Room for a different adventure">No books match these filters. Try a broader search.</Empty>
  return <>{save.error && <Alert severity="error">{save.error.message}</Alert>}<div className="books-grid">{books.map(book => <BookCard key={book.bookId} book={normalizeBook(book)} saved={shelf.data?.some(item => item.book.bookId === book.bookId)} onOpen={item => navigate(`/books/${item.bookId}`)} onSave={toggle} onRead={showReadAction && book.canRead ? item => navigate(`/read/${item.bookId}`) : undefined}/>)}</div></>
}

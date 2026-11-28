import { Alert, Button } from '@mui/material'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/auth'
import useNotes from '../hooks/useNotes'

export default function BookCapsules({ book }) {
  const { user } = useAuth()
  const notes = useNotes(!!user)
  if (!user) return null
  const moments = (notes.data || []).filter(note => note.bookId === book.bookId)
  return <section className="page-section" aria-label="This book's time capsules">
    <h2>Your moments in this book</h2>
    <Button component={Link} to="/capsules" state={{ book }}>Write a time capsule</Button>
    {notes.error && <Alert severity="error">{notes.error.message}</Alert>}
    <div className="journal-grid">{moments.map(note => <article className="note-card" key={note.id}>
      <h3>Page {note.page}</h3>
      <p className="note-body">{note.state === 'open' ? note.body : note.state === 'sealed' ? `Opens ${new Date(note.unlockAt).toLocaleString()}` : `Ready to open. Reach page ${note.page} to reveal this thought with Spoiler Shield on.`}</p>
      {book.canRead && <Button component={Link} to={`/read/${book.bookId}`}>Open book</Button>}
    </article>)}</div>
    {notes.isSuccess && !moments.length && <p>No moments saved for this book yet.</p>}
  </section>
}

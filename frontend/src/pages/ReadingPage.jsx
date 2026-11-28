import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert } from '@mui/material'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Reader from '../Reader'
import { sampleBook, sampleText } from '../data'
import { emptyLibrary, loadLibrary, paginateText } from '../lib'
import { api } from '../services/api'
import { useAuth } from '../hooks/auth'
import { useProgress, useShelf } from '../hooks/queries'
import useNotes from '../hooks/useNotes'

export default function ReadingPage() {
  const { bookId } = useParams(), navigate = useNavigate(), { user, loading } = useAuth(), cache = useQueryClient()
  const sample = bookId === 'sample', externalId = /^gutenberg-([1-9][0-9]*)$/.exec(bookId)?.[1]
  const localReading = sample || !!externalId
  const shelf = useShelf(), progress = useProgress()
  const [local, setLocal] = useState(() => { try { return loadLibrary() } catch { return emptyLibrary } })
  const [freeProgress, setFreeProgress] = useState(() => { try { return JSON.parse(localStorage.getItem('folio-free-reading-v1') || '{}') } catch { return {} } })
  const [error, setError] = useState('')
  const query = useQuery({ queryKey: ['reader', bookId], enabled: !sample, queryFn: async ({ signal }) => {
    if (externalId) {
      const result = await api(`/free-books/${externalId}/read`, { signal })
      return { book: { ...result.book, bookId, genreName: 'Project Gutenberg' }, text: result.text }
    }
    const book = await api(`/books/${bookId}`, { signal })
    if (book.fileFormat !== 'txt') throw new Error('This reader currently supports plain text. Other formats are not yet available.')
    const response = await fetch(`/api/books/${bookId}/read`, { signal })
    if (!response.ok) throw new Error('The reading file is unavailable.')
    return { book, text: await response.text() }
  } })
  const document = useMemo(() => sample ? { book: sampleBook, text: sampleText } : query.data, [sample, query.data])
  const documentKey = sample ? 'sample' : externalId ? `gutenberg:${externalId}` : `book:${bookId}`
  const notes = useNotes(!localReading)
  const opened = useRef(new Set())
  const { mutate: recordProgress } = progress
  useEffect(() => {
    if (localReading || !user || !document || !shelf.isSuccess) return
    const key = `${user.id}:${bookId}`
    if (opened.current.has(key)) return
    opened.current.add(key)
    const entry = shelf.data.find(item => item.book.bookId === document.book.bookId)
    const totalPages = paginateText(document.text).length
    const currentPage = Math.max(1, Math.min(entry?.currentPage || 1, totalPages))
    if ((entry?.furthestPage || 0) >= currentPage) return
    recordProgress({ bookId: document.book.bookId, status: 'reading', currentPage, totalPages, currentChapter: entry?.currentChapter || 0, location: entry?.location || null })
  }, [localReading, user, document, shelf.isSuccess, shelf.data, bookId, recordProgress])
  if (!document || loading || (!localReading && user && shelf.isPending)) return <div className="auth-page">{query.error ? <Alert severity="error">{query.error.message}</Alert> : <p>Opening the reading room…</p>}<Link to={externalId ? '/free-books' : '/'}>Back to library</Link></div>
  const current = shelf.data?.find(item => item.book.bookId === document.book.bookId)
  const library = sample ? local : externalId ? { ...emptyLibrary, shelf: { [bookId]: freeProgress[bookId] || {} }, notes: freeProgress[bookId]?.notes || [] } : { ...emptyLibrary, shield: user?.spoilerShield ?? true, shelf: { [document.book.bookId]: { page: current?.currentPage || 1, furthest: current?.furthestPage || 0 } }, notes: (notes.data || []).filter(n => n.bookId === document.book.bookId) }
  function commit(next) { try { localStorage.setItem('folio-library-v1', JSON.stringify(next)); setLocal(next); return true } catch { setError('Could not save to this browser.'); return false } }
  async function saveProgress(book, page, totalPages, complete = false) {
    if (sample) return commit({ ...local, shelf: { ...local.shelf, [book.bookId]: { book, page, totalPages, furthest: Math.max(page, local.shelf[book.bookId]?.furthest || 0), status: complete ? 'finished' : 'reading' } } })
    if (externalId) {
      const latest = JSON.parse(localStorage.getItem('folio-free-reading-v1') || '{}')
      const next = { ...latest, [bookId]: { ...latest[bookId], book, page, totalPages, status: complete ? 'finished' : 'reading', furthest: Math.max(page, latest[bookId]?.furthest || 0) } }
      localStorage.setItem('folio-free-reading-v1', JSON.stringify(next)); setFreeProgress(next); return true
    }
    if (!user) return true
    await progress.mutateAsync({ bookId: book.bookId, status: complete ? 'finished' : 'reading', currentPage: page, totalPages, currentChapter: 0, location: null })
    return true
  }
  async function saveNote(note) {
    if (sample) return commit({ ...local, notes: [...local.notes, note] })
    if (externalId) { updateFreeNotes(rows => [...rows, note]); return true }
    if (!user) { setError('Sign in to save notes to this catalog book.'); return false }
    await api('/me/notes', { method: 'POST', body: { bookId: note.bookId, body: note.body, page: note.page, unlockAt: note.unlockAt } })
    await cache.invalidateQueries({ queryKey: ['notes'] })
    return true
  }
  async function removeNote(id) {
    if (sample) { commit({ ...local, notes: local.notes.filter(note => note.id !== id) }); return }
    try {
      if (externalId) { updateFreeNotes(rows => rows.filter(note => note.id !== id)); return }
      await api(`/me/notes/${id}`, { method: 'DELETE' }); cache.invalidateQueries({ queryKey: ['notes'] })
    } catch (failure) { setError(failure.message) }
  }
  function updateFreeNotes(update) {
    const latest = JSON.parse(localStorage.getItem('folio-free-reading-v1') || '{}')
    const next = { ...latest, [bookId]: { ...latest[bookId], book: document.book, notes: update(latest[bookId]?.notes || []) } }
    localStorage.setItem('folio-free-reading-v1', JSON.stringify(next)); setFreeProgress(next)
  }
  return <>{(error || (!localReading && (shelf.error || progress.error || notes.error))) && <Alert className="reader-alert" severity="error" onClose={() => setError('')}>{error || (shelf.error || progress.error || notes.error)?.message}</Alert>}<Reader key={`${bookId}:${localReading ? 'browser' : user?.id || 'guest'}`} {...document} library={library} capsuleScope={localReading ? 'browser' : user?.id || 'guest'} documentKey={documentKey} accountHighlights onProgress={saveProgress} onNote={saveNote} onDeleteNote={removeNote} progressNotice={localReading ? 'Reading position and notes are saved in this browser.' : user ? 'Reading position and notes are saved to your account.' : 'You are reading as a guest. Sign in to save your position and notes.'} onClose={() => navigate(externalId ? '/free-books' : sample ? '/' : `/books/${bookId}`)}/></>
}

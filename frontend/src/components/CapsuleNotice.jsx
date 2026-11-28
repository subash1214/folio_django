import { useEffect, useState } from 'react'
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material'
import { noteVisibility } from '../lib'

export default function CapsuleNotice({ notes, library, scope, onOpenNotes, onGoToPage, totalPages }) {
  const storageKey = `folio-capsules-seen:${scope}`
  const [seen, setSeen] = useState(() => { try { const saved = JSON.parse(sessionStorage.getItem(storageKey) || '[]'); return Array.isArray(saved) ? saved : [] } catch { return [] } })
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [])
  const ready = notes.map(note => ({ note, state: noteVisibility(note, library.shelf[note.bookId]?.furthest || 0, library.shield, now) }))
    .filter(({ note, state }) => note.unlockAt && (note.state || Date.parse(note.unlockAt) <= now) && state !== 'sealed')
    .map(item => ({ ...item, key: `${item.note.id}:${item.note.unlockAt}:${item.state}` }))
    .find(item => !seen.includes(item.key))
  function dismiss() {
    const next = [...seen, ready.key]
    setSeen(next)
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* Dismissal still works for this visit. */ }
  }
  return <Dialog open={!!ready} onClose={dismiss} fullWidth maxWidth="sm" aria-labelledby="capsule-notice-title">
    <DialogTitle id="capsule-notice-title">A time capsule is ready</DialogTitle>
    {ready && <><DialogContent>
      <p><strong>{ready.note.bookTitle}</strong> · Page {ready.note.page}</p>
      {ready.state === 'open' ? <p className="note-body">{ready.note.body}</p> : <p>Spoiler Shield is keeping this thought hidden. Reach page {ready.note.page} to open it.</p>}
    </DialogContent><DialogActions>
      <Button onClick={dismiss}>Dismiss</Button>
      {ready.state === 'spoiler' && ready.note.page <= totalPages && <Button onClick={() => { const page = ready.note.page; dismiss(); onGoToPage(page) }}>Go to page {ready.note.page}</Button>}
      <Button onClick={() => { dismiss(); onOpenNotes() }}>View reading notes</Button>
    </DialogActions></>}
  </Dialog>
}

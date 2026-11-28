import { useEffect, useState } from 'react'
import { genres } from './data'
import { detectiveMatches, noteVisibility } from './lib'
import { BookCard, Empty, Icon } from './UI'

export function Detective({ books, library, onOpen, onSave }) {
  const [clues, setClues] = useState('')
  const [genre, setGenre] = useState('All books')
  const [query, setQuery] = useState(null)
  const results = query ? detectiveMatches(books, query.clues, query.genre) : []
  return <>
    <div className="page-intro"><span className="eyebrow">FOLLOW THE THREAD</span><h1>A story on the tip of your tongue.</h1><p>A half-remembered title. An author. A world you can’t forget. Let’s find it.</p></div>
    <div className="detective-panel"><div className="feature-stamp"><Icon name="search" size={35}/></div><div><h2>Every little clue counts.</h2><p>Match words against titles, authors, genres, and descriptions in the current catalog.</p>
      <form onSubmit={event => { event.preventDefault(); setQuery({ clues, genre }) }}><label htmlFor="clues">What do you remember?</label><textarea id="clues" required={genre === 'All books'} maxLength={500} value={clues} onChange={event => setClues(event.target.value)} placeholder="Something about a space adventure…" rows={3}/><div className="form-row"><label>Maybe a genre?<select value={genre} onChange={event => setGenre(event.target.value)}>{genres.map(name => <option key={name}>{name}</option>)}</select></label><button className="button primary" type="submit"><Icon name="search" size={17}/>Find my book</button></div></form>
      <div className="clue-examples"><span>Try a clue</span>{['space adventure', 'friendship', 'cozy mystery'].map(clue => <button key={clue} onClick={() => { setClues(clue); setQuery({ clues: clue, genre: 'All books' }); setGenre('All books') }}>{clue}<Icon name="arrow" size={13}/></button>)}</div>
    </div></div>
    {query && <section aria-live="polite"><div className="section-heading"><div><span className="eyebrow">THE INVESTIGATION</span><h2>{results.length ? `${results.length} possible ${results.length === 1 ? 'match' : 'matches'}` : 'The mystery continues…'}</h2></div><span className="muted">Catalog keyword matches</span></div>{results.length ? <div className="books-grid detective-results">{results.map(({ book, matches }) => <div key={book.bookId}><BookCard book={book} saved={library.shelf[book.bookId]} onOpen={onOpen} onSave={onSave}/><p className="match-reason"><Icon name="check" size={14}/>{matches.length ? `Matched: ${matches.join(', ')}` : 'Matches your genre'}</p></div>)}</div> : <Empty icon="search" title="No matching clues yet">Try fewer words, another spelling, or a broader genre. Book Detective searches this catalog, not the entire internet.</Empty>}</section>}
  </>
}

export function NoteForm({ books, selectedBook, page = 1, onSave }) {
  const [bookId, setBookId] = useState(String(selectedBook?.bookId || books[0]?.bookId || ''))
  const [body, setBody] = useState('')
  const [notePage, setNotePage] = useState(page)
  const [unlockAt, setUnlockAt] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  async function submit(event) {
    event.preventDefault()
    const book = selectedBook || books.find(item => String(item.bookId) === bookId)
    if (!book || !body.trim()) { setError('Choose a book and write a note.'); return }
    if (unlockAt && (!Number.isFinite(Date.parse(unlockAt)) || Date.parse(unlockAt) <= Date.now())) { setError('Choose a future time for your capsule.'); return }
    setSaving(true)
    try {
      const saved = await onSave({ id: crypto.randomUUID(), bookId: book.bookId, bookTitle: book.title, body: body.trim(), page: Number(notePage), unlockAt: unlockAt ? new Date(unlockAt).toISOString() : null, createdAt: new Date().toISOString() })
      if (saved !== false) { setBody(''); setUnlockAt(''); setError('') }
    } catch (failure) { setError(failure.message || 'Could not save your note. Your draft is still here.') }
    finally { setSaving(false) }
  }
  return <form className="note-form" onSubmit={submit}>
    {!selectedBook && <label>Between the pages of<select value={bookId} required onChange={event => setBookId(event.target.value)}><option value="" disabled>Choose a book</option>{books.map(book => <option value={book.bookId} key={book.bookId}>{book.title}</option>)}</select></label>}
    <label>Your thought<textarea value={body} onChange={event => setBody(event.target.value)} maxLength={3000} required rows={4} placeholder="What do you want your future self to remember?"/></label>
    <div className="form-row"><label>Page<input type="number" min="1" max="100000" required value={notePage} onChange={event => setNotePage(event.target.value)}/></label><label>Open after (optional)<input type="datetime-local" step="1" value={unlockAt} onChange={event => setUnlockAt(event.target.value)}/></label></div>
    <p className="form-hint">Add a date to seal a time capsule. Spoiler Shield also keeps notes hidden until you reach their page.</p>{error && <p className="form-error" role="alert">{error}</p>}
    <button className="button primary" disabled={saving || (!books.length && !selectedBook)}><Icon name={unlockAt ? 'capsule' : 'plus'} size={16}/>{saving ? 'Saving…' : unlockAt ? 'Seal this moment' : 'Save marginalia'}</button>
  </form>
}

export function NotesList({ notes, library, onDelete }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer) }, [])
  return <div className="notes-list">{notes.map(note => {
    const state = noteVisibility(note, library.shelf[note.bookId]?.furthest || 0, library.shield, now)
    return <article className={`note-card ${state !== 'open' ? 'note-locked' : ''}`} key={note.id}><div className="note-meta"><span><Icon name={state === 'sealed' ? 'capsule' : state === 'spoiler' ? 'shield' : 'bookmark'} size={16}/>{state === 'sealed' ? 'SEALED FOR LATER' : state === 'spoiler' ? 'SPOILER SHIELD' : 'A MOMENT IN THE MARGINS'}</span><button className="icon-button" aria-label={`Delete note for ${note.bookTitle}`} onClick={() => onDelete(note.id)}><Icon name="trash" size={15}/></button></div><h3>{note.bookTitle}</h3>
      {state === 'open' ? <p className="note-body">{note.body}</p> : <p className="locked-message"><Icon name="lock" size={16}/>{state === 'sealed' ? `A thought waiting for you. Opens ${new Date(note.unlockAt).toLocaleString()}.` : `Keep the surprise. This note unlocks when you reach page ${note.page}.`}</p>}
      <footer>Page {note.page}<span>{new Date(note.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span></footer>
    </article>
  })}</div>
}

export function Capsules({ books, library, onSave, onDelete }) {
  return <><div className="page-intro"><span className="eyebrow">A LETTER TO YOUR FUTURE SELF</span><h1>Some thoughts deserve a little time.</h1><p>Leave a note in the margins. Come back to the person you were when you wrote it.</p></div><div className="capsule-layout"><section className="paper-panel"><Icon name="capsule" size={28}/><h2>Time Capsule Marginalia</h2><p>Capture a feeling, a theory, or a line that stays.</p><NoteForm books={books} onSave={onSave}/></section><section><div className="section-heading"><h2>Your little time capsules</h2><span className="count-pill">{library.notes.length}</span></div>{library.notes.length ? <NotesList notes={[...library.notes].reverse()} library={library} onDelete={onDelete}/> : <Empty icon="capsule" title="A moment, waiting to be saved">Your notes will live here. Write your first one and give it a day to return to you.</Empty>}</section></div></>
}

export function Shield({ enabled, onToggle }) {
  return <><div className="page-intro"><span className="eyebrow">LET THE STORY SURPRISE YOU</span><h1>A little mystery is a good thing.</h1><p>Your reading pace. Your discoveries. Your Spoiler Shield.</p></div><section className="shield-panel"><div className="shield-emblem"><Icon name="shield" size={64}/></div><h2>Spoiler Shield is {enabled ? 'on' : 'off'}</h2><p>{enabled ? 'Go into your next chapter with fresh eyes.' : 'Descriptions and unlocked notes are visible at every page.'}</p><button className={`switch ${enabled ? 'enabled' : ''}`} role="switch" aria-checked={enabled} aria-label="Spoiler Shield" onClick={onToggle}><span/></button><div className="shield-rules"><div><Icon name="book"/><h3>Discover at your own pace</h3><p>Book descriptions stay tucked away until you choose to reveal them.</p></div><div><Icon name="bookmark"/><h3>Notes that know your page</h3><p>Marginalia beyond your furthest reading page stays hidden.</p></div><div><Icon name="capsule"/><h3>A promise to your future self</h3><p>Time capsules stay sealed until their date, even when the shield is off.</p></div></div><p className="form-hint">Applies inside Folio. This is a reading preference, not encryption; notes are saved on this browser.</p></section></>
}

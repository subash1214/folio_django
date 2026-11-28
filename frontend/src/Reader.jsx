import { useMemo, useState } from 'react'
import { paginateText } from './lib'
import { NoteForm, NotesList } from './Features'
import { Icon } from './UI'
import ReaderAnnotations from './components/ReaderAnnotations'
import useBookTurn from './components/useBookTurn'
import CapsuleNotice from './components/CapsuleNotice'
import './components/Reader.css'

function ReaderLeaf({ title, text, number, total, side, active, children, clone = false }) {
  return <div className={`reader-leaf reader-leaf-${side}${active ? ' is-active' : ''}${number === 1 ? ' is-opening' : ''}`} data-page={number <= total ? number : undefined} aria-hidden={clone || undefined} inert={clone || undefined}>
    <div className="reader-running-head">{title}</div>
    <div className="reading-ornament" aria-hidden="true">{number === 1 ? '✦' : '· · ·'}</div>
    {number > total ? <div className="reader-blank"><span aria-hidden="true">✦</span><p>This page intentionally left blank</p></div> : children || <div className={clone ? 'reader-sheet-copy' : 'reader-leaf-copy'}>{text.split('\n\n').map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div>}
    <div className="reader-printers-mark" aria-hidden="true">{number >= total ? 'FIN' : '· · ·'}</div>
    {number <= total && <span className="reader-folio">{number}</span>}
  </div>
}

export default function Reader({ book, text, library, onProgress, onNote, onDeleteNote, onClose, documentKey, accountHighlights = false, progressNotice, capsuleScope = 'browser' }) {
  const pages = useMemo(() => paginateText(text), [text])
  const [page, setPage] = useState(() => Math.max(1, Math.min(library.shelf[book.bookId]?.page || 1, pages.length)))
  const [fontSize, setFontSize] = useState(20), [theme, setTheme] = useState('paper'), [notesOpen, setNotesOpen] = useState(false)
  const total = Math.max(1, pages.length)
  const { turn, saving, error, busy, goTo, flip, canTurn, start, move, end } = useBookTurn({ total, current: page,
    onTurn: (next, complete) => onProgress(book, next, total, complete),
    onCommit: (next, complete) => { setPage(next); if (complete) onClose(); else document.querySelector('.reading-page')?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }) },
  })
  const notes = library.notes.filter(note => note.bookId === book.bookId)
  const visibleLibrary = { ...library, shelf: { ...library.shelf, [book.bookId]: { ...library.shelf[book.bookId], furthest: Math.max(page, library.shelf[book.bookId]?.furthest || 0) } } }
  const left = Math.floor((page - 1) / 2) * 2 + 1
  const sheet = turn && turn.phase !== 'dragging' ? turn : null
  const targetLeft = sheet ? Math.floor((sheet.target - 1) / 2) * 2 + 1 : left
  const next = sheet?.direction === 'next'
  const leaf = (number, side, copy, clone = false) => <ReaderLeaf title={book.title} text={pages[number - 1] || ''} number={number} total={total} side={side} active={number === page && !clone} clone={clone}>{copy}</ReaderLeaf>
  function renderBook(copy) {
    // Exactly one live annotation root stays on the spread, inert while turning.
    // The three visual leaves (underlay + sheet faces) contain plain text only:
    // duplicating the live root would corrupt selections, offsets and DOM ids.
    return <article className="reading-page" style={{ fontSize }}>
      <div className="reader-book-caption"><span>THE FOLIO EDITION</span><span>{String(left).padStart(2, '0')} — {String(Math.min(left + 1, total)).padStart(2, '0')}</span></div>
      <div className="reader-book-desk"><div className="reader-open-book" tabIndex={0} role="group" aria-label="Open book. Use left and right arrow keys to turn pages." aria-busy={busy} onKeyDown={event => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); flip(event.key === 'ArrowRight' ? 'next' : 'previous') }
      }}>
        <div className="reader-binding" aria-hidden="true"/>
        <div className="reader-spread" inert={sheet ? true : undefined}>
          {leaf(left, 'left', page === left ? copy : undefined)}
          {leaf(left + 1, 'right', page === left + 1 ? copy : undefined)}
        </div>
        <div className="reader-spine" aria-hidden="true"/>
        {sheet && <>
          <div className={`reader-turn-underlay is-${sheet.direction}`} aria-hidden="true" inert>{leaf(next ? targetLeft + 1 : targetLeft, next ? 'right' : 'left', null, true)}</div>
          <div className={`reader-turn-sheet is-${sheet.direction} ${sheet.phase === 'settling' ? 'is-settling' : ''}`} style={{ '--turn-progress': sheet.progress }} aria-hidden="true" inert>
            <div className="reader-sheet-face reader-sheet-front">{leaf(next ? left + 1 : left, next ? 'right' : 'left', null, true)}</div>
            <div className="reader-sheet-face reader-sheet-back">{leaf(next ? targetLeft : targetLeft + 1, next ? 'left' : 'right', null, true)}</div>
          </div>
        </>}
        {['previous', 'next'].map(direction => <button key={direction} type="button" className={`reader-page-corner corner-${direction}${turn?.phase === 'dragging' && turn.direction === direction ? ' is-dragging' : ''}`} aria-label={`Turn to ${direction} page`} disabled={!canTurn(direction) || saving || (!!turn && turn.phase !== 'dragging')}
          onPointerDown={event => start(event, direction)} onPointerMove={move} onPointerUp={event => end(event)} onPointerCancel={event => end(event, true)} onLostPointerCapture={event => end(event, true)} onClick={event => { if (event.detail === 0) flip(direction) }}><span aria-hidden="true">{direction === 'next' ? '›' : '‹'}</span></button>)}
      </div></div>
    </article>
  }
  return <div className={`reader reader-${theme}`}>
    <CapsuleNotice key={`${capsuleScope}:${book.bookId}`} scope={`${capsuleScope}:${book.bookId}`} notes={notes} library={visibleLibrary} totalPages={total} onOpenNotes={() => setNotesOpen(true)} onGoToPage={goTo}/>
    <header className="reader-header"><button className="text-button" aria-label="Back to library" onClick={onClose}><span className="back-arrow"><Icon name="arrow" size={18}/></span>Back to library</button><div><span className="eyebrow">THE READING ROOM</span><h2>{book.title}</h2></div><button className={`icon-button ${notesOpen ? 'active' : ''}`} aria-label="Toggle reading notes" aria-pressed={notesOpen} onClick={() => setNotesOpen(!notesOpen)}><Icon name="bookmark"/></button></header>
    <div className="reader-toolbar"><span>{book.author}</span><div><button className="icon-button" aria-label="Decrease text size" onClick={() => setFontSize(Math.max(16, fontSize - 2))} disabled={fontSize === 16}>A−</button><button className="icon-button" aria-label="Increase text size" onClick={() => setFontSize(Math.min(30, fontSize + 2))} disabled={fontSize === 30}>A+</button><label className="sr-only" htmlFor="reader-theme">Reader theme</label><select id="reader-theme" value={theme} onChange={event => setTheme(event.target.value)}><option value="paper">Paper</option><option value="night">Night</option><option value="white">White</option></select></div></div>
    {progressNotice && <p className="reading-storage-notice">{progressNotice}</p>}
    {error && <p className="reader-save-error" role="alert">{error}</p>}
    <div className={`reader-body ${notesOpen ? 'with-notes' : ''}`}><div className="reader-volume"><ReaderAnnotations pageText={pages[page - 1] || ''} text={text} page={page} documentKey={documentKey || String(book.bookId)} account={accountHighlights} goToPage={goTo} renderCopy={renderBook}/></div>
      {notesOpen && <aside className="reader-notes"><span className="eyebrow">A READER’S NOTEBOOK</span><h3>In the margins</h3><NoteForm selectedBook={book} books={[book]} page={page} key={page} onSave={onNote}/><NotesList notes={notes} library={visibleLibrary} onDelete={onDeleteNote}/></aside>}
    </div><footer className="reader-footer"><button className="button secondary" disabled={busy || page <= 1} onClick={() => goTo(page - 1)}>Previous</button><div><label htmlFor="reading-progress">Page {page} of {total}</label><input id="reading-progress" type="range" min="1" max={total} value={page} disabled={busy} onChange={event => goTo(Number(event.target.value))}/></div>{page < total ? <button className="button primary" disabled={busy} onClick={() => goTo(page + 1)}>Next page<Icon name="arrow" size={16}/></button> : <button className="button primary" disabled={busy} onClick={() => goTo(page, true)}>Finish book<Icon name="check" size={16}/></button>}</footer>
  </div>
}

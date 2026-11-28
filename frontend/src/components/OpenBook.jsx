import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Cover } from '../UI'
import { normalizeBook } from '../lib'
import { uniqueBookEditions } from '../bookEditions'
import './OpenBook.css'

function Jacket({ book }) {
  const [failed, setFailed] = useState(null)
  return <div className="folio-jacket">{book.coverUrl && failed !== book.coverUrl
    ? <img src={book.coverUrl} alt={`Cover of ${book.title}`} onError={() => setFailed(book.coverUrl)}/>
    : <Cover book={normalizeBook(book)}/>}</div>
}

function Leaf({ book, side, number, titleHeading, actions }) {
  const Heading = titleHeading ? 'h1' : 'h2'
  const tags = [...new Set([book.genreName, ...(book.storyStructureTags || []), ...(book.subjects || []).slice(0, 3)].filter(Boolean))].slice(0, 5)
  const text = book.description?.trim() || 'A synopsis is not available for this edition yet.'
  const synopsis = text.length > 620 ? `${text.slice(0, 620).replace(/\s+\S*$/, '')}…` : text
  const readPath = book.readPath || (book.canRead ? `/read/${book.bookId}` : null)
  return <div className={`folio-leaf folio-leaf-${side}`}>
    <div className="folio-leaf-content">
      <span className="folio-running-head">{side === 'left' ? 'THE FOLIO COLLECTION' : 'A STORY WORTH OPENING'}</span>
      {side === 'left' ? <div className="folio-title-page"><Jacket book={book}/><Heading>{book.title}</Heading><span className="folio-ornament" aria-hidden="true">✦</span></div>
        : <div className="folio-description-page"><span className="folio-small-label">Written by</span><h3>{book.author || 'Author not recorded'}</h3><div className="folio-rule"/><p className="folio-synopsis">{synopsis}</p>
          {tags.length > 0 && <ul className="folio-genre-tags" aria-label="Genres and themes">{tags.map(tag => <li key={tag}>{tag}</li>)}</ul>}
          <div className="folio-reading-actions">{readPath ? <Link className="folio-read-now" to={readPath}>Read Now <span aria-hidden="true">↗</span></Link> : <><button className="folio-read-now" disabled>Read Now</button><p className="folio-availability">Full text is not available on Folio for this title.</p></>}{actions?.(book)}</div>
          {book.sourceUrl && <a className="folio-source-link" href={book.sourceUrl} target="_blank" rel="noreferrer">Source edition & terms ↗</a>}
        </div>}
    </div>
    <span className="folio-page-number" aria-label={`Page ${number}`}>{number}</span>
  </div>
}

// A sheet has two faces rotating around the spine; pointer capture keeps corner
// dragging stable when the pointer leaves the book. Only three leaves are cloned.
export default function OpenBook({ books: editions, titleHeading = false, actions, label = 'Book recommendations' }) {
  const books = uniqueBookEditions(editions)
  const [index, setIndex] = useState(0), [turn, setTurn] = useState(null)
  const gesture = useRef(null)
  const currentIndex = Math.min(index, Math.max(0, books.length - 1))
  const current = books[currentIndex]
  const target = turn ? books[turn.target] : current
  const instant = () => window.matchMedia('(prefers-reduced-motion: reduce), (max-width: 600px)').matches

  useEffect(() => {
    if (turn?.phase !== 'settling') return
    const timer = setTimeout(() => { if (turn.commit) setIndex(turn.target); setTurn(null) }, 620)
    return () => clearTimeout(timer)
  }, [turn])

  if (!current) return <p className="empty-state">No books are available in this selection yet.</p>
  function canTurn(direction) { return direction === 'next' ? currentIndex < books.length - 1 : currentIndex > 0 }
  function settle(direction, commit, progress = 0) {
    const targetIndex = currentIndex + (direction === 'next' ? 1 : -1)
    if (instant()) { if (commit) setIndex(targetIndex); setTurn(null); return }
    setTurn({ direction, target: targetIndex, progress: commit ? 1 : 0, from: progress, phase: 'settling', commit })
  }
  function flip(direction) {
    if (turn || !canTurn(direction)) return
    if (instant()) { setIndex(currentIndex + (direction === 'next' ? 1 : -1)); return }
    // Mount the sheet at zero before giving it its destination transform.
    setTurn({ direction, target: currentIndex + (direction === 'next' ? 1 : -1), progress: 0, phase: 'ready' })
    requestAnimationFrame(() => requestAnimationFrame(() => settle(direction, true)))
  }
  function start(event, direction) {
    if (event.button !== 0 || turn || !canTurn(direction)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = { direction, x: event.clientX, width: event.currentTarget.closest('.folio-open-book').getBoundingClientRect().width / 2, progress: 0, distance: 0 }
    setTurn({ direction, target: currentIndex + (direction === 'next' ? 1 : -1), progress: 0, phase: 'dragging' })
  }
  function move(event) {
    const drag = gesture.current
    if (!drag) return
    drag.distance = Math.abs(event.clientX - drag.x)
    drag.progress = Math.max(0, Math.min(1, (event.clientX - drag.x) * (drag.direction === 'next' ? -1 : 1) / drag.width))
    setTurn(value => ({ ...value, progress: drag.progress }))
  }
  function end(event, cancel = false) {
    const drag = gesture.current
    if (!drag) return
    gesture.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    settle(drag.direction, !cancel && (drag.distance < 8 || drag.progress > .25), drag.progress)
  }
  const leaf = (book, side, position, clone = false) => <Leaf book={book} side={side} number={position * 2 + (side === 'left' ? 1 : 2)} titleHeading={titleHeading && !clone} actions={actions}/>
  const next = turn?.direction === 'next'
  return <section className="folio-book-display" aria-label={label}>
    <div className="folio-book-caption"><span>YOUR NEXT CHAPTER</span><span aria-hidden="true">VOL. {String(currentIndex + 1).padStart(2, '0')}</span></div>
    <div className="folio-book-desk">
      <div className="folio-open-book" tabIndex={0} role="group" aria-label="Open book. Use left and right arrow keys to turn pages." onKeyDown={event => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); flip(event.key === 'ArrowRight' ? 'next' : 'previous') }
      }}>
        <div className="folio-binding" aria-hidden="true"/>
        <div className="folio-spread" inert={turn ? true : undefined}>
          {leaf(turn && !next ? target : current, 'left', turn && !next ? turn.target : currentIndex)}
          {leaf(turn && next ? target : current, 'right', turn && next ? turn.target : currentIndex)}
        </div>
        <div className="folio-spine" aria-hidden="true"/>
        {turn && <div className={`folio-turn-sheet is-${turn.direction} ${turn.phase === 'settling' ? 'is-settling' : ''}`} style={{ '--turn-progress': turn.progress }} aria-hidden="true" inert>
          <div className="folio-sheet-face folio-sheet-front">{leaf(current, next ? 'right' : 'left', currentIndex, true)}</div>
          <div className="folio-sheet-face folio-sheet-back">{leaf(target, next ? 'left' : 'right', turn.target, true)}</div>
        </div>}
        {['previous', 'next'].map(direction => <button key={direction} type="button" className={`folio-page-corner corner-${direction}`} aria-label={`Turn to ${direction} book`} disabled={!canTurn(direction) || (turn !== null && turn.phase !== 'dragging')}
          onPointerDown={event => start(event, direction)} onPointerMove={move} onPointerUp={end} onPointerCancel={event => end(event, true)} onLostPointerCapture={event => { if (gesture.current) end(event, true) }}
          onClick={event => { if (event.detail === 0) flip(direction) }}><span aria-hidden="true">{direction === 'next' ? '›' : '‹'}</span></button>)}
      </div>
    </div>
    <div className="folio-book-navigation"><button type="button" onClick={() => flip('previous')} disabled={currentIndex === 0 || !!turn}>← Previous book</button><span role="status" aria-live="polite">Pages {currentIndex * 2 + 1}–{currentIndex * 2 + 2} of {books.length * 2}</span><button type="button" onClick={() => flip('next')} disabled={currentIndex === books.length - 1 || !!turn}>Next book →</button></div>
    <p className="folio-turn-hint">{books.length > 1 ? 'Click or drag a bottom corner to turn the page. Arrow keys work when the book is focused.' : 'A closer look, between two covers.'}</p>
  </section>
}

import { useEffect, useId, useRef } from 'react'

const paths = {
  book: <><path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1Z"/><path d="M12 6v14"/></>,
  discover: <><circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6Z"/></>,
  shelf: <><path d="M4 4v16M9 4v16M14 4v16M18 4l4 15M2 20h20"/></>,
  search: <><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
  capsule: <><path d="M6 3h12M6 21h12M7 3v4l10 10v4M17 3v4L7 17v4"/></>,
  shield: <><path d="m12 2 8 3v6c0 5-4 8-8 11-4-3-8-6-8-11V5Z"/><path d="m8 12 3 3 5-6"/></>,
  arrow: <path d="M4 12h16m-6-6 6 6-6 6"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  check: <path d="m5 12 4 4L19 6"/>,
  close: <path d="m6 6 12 12M6 18 18 6"/>,
  bookmark: <path d="M6 3h12v19l-6-4-6 4Z"/>,
  star: <path d="m12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>,
  sun: <><circle cx="12" cy="12" r="4"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></>,
  leaf: <><path d="M20 3C5 1 1 13 8 18S22 13 20 3Z"/><path d="M4 22 16 8"/></>,
  upload: <><path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/></>,
  menu: <path d="M4 6h16M4 12h16M4 18h16"/>,
  trash: <><path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/></>,
}
export function Icon({ name, size = 20, ...props }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name] || paths.book}</svg>
}
export function Cover({ book, className = '' }) {
  return <div className={`book-cover cover-${book.coverStyle || 1} ${className}`} style={book.coverColor ? { '--cover-color': book.coverColor, color: '#f4ebcb' } : undefined} aria-hidden="true">
    <span className="cover-edition">THE FOLIO COLLECTION</span><strong>{book.title}</strong>
    <div className="cover-art"><i/><i/><i/></div><span className="cover-author">{book.author}</span>
  </div>
}
export function BookCard({ book, saved, onOpen, onSave, onRead }) {
  return <article className="book-card"><div className="cover-wrap"><button className="cover-button" onClick={() => onOpen(book)} aria-label={`View ${book.title}`}><Cover book={book}/></button>
    {book.badge && <span className="book-badge">{book.badge}</span>}<button className={`save-button ${saved ? 'saved' : ''}`} onClick={() => onSave(book)} aria-label={`${saved ? 'Remove' : 'Save'} ${book.title}`} aria-pressed={!!saved}><Icon name={saved ? 'check' : 'plus'} size={17}/></button></div>
    <span className="book-genre">{book.genreName}</span><button className="book-title" onClick={() => onOpen(book)}>{book.title}</button><p className="book-author">{book.author}</p>
    <div className="book-rating">{book.averageRating > 0 ? <><Icon name="star" size={13}/><b>{book.averageRating.toFixed(1)}</b><span>({(book.reviewCount || 0).toLocaleString()})</span></> : <span>Discover something new</span>}</div>
    {onRead && <button className="button primary" onClick={() => onRead(book)}>Read for free<Icon name="arrow" size={15}/></button>}
  </article>
}
export function Modal({ title, onClose, children, wide = false }) {
  const titleId = useId()
  const dialog = useRef(null)
  useEffect(() => {
    const node = dialog.current
    const previouslyFocused = document.activeElement
    node.showModal()
    const prior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { node.close(); document.body.style.overflow = prior; previouslyFocused?.focus() }
  }, [])
  return <dialog ref={dialog} aria-labelledby={titleId} className={`modal ${wide ? 'modal-wide' : ''}`} onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="modal-heading"><h2 id={titleId}>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close dialog"><Icon name="close"/></button></div>{children}
  </dialog>
}
export function Empty({ icon = 'book', title, children }) {
  return <div className="empty-state"><Icon name={icon} size={32}/><h3>{title}</h3><p>{children}</p></div>
}

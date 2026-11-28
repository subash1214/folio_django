import { useEffect, useRef, useState } from 'react'
import { demoBooks, genres, sampleBook, sampleText } from './data'
import { emptyLibrary, fetchCatalog, loadLibrary, paginateText } from './lib'
import { BookCard, Cover, Empty, Icon, Modal } from './UI'
import { Capsules, Detective, Shield } from './Features'
import Reader from './Reader'
import './App.css'

const navigation = [['discover', 'Discover', 'discover'], ['shelf', 'My bookshelf', 'shelf'], ['detective', 'Book Detective', 'search'], ['capsules', 'Time capsules', 'capsule']]

function App() {
  const [tab, setTab] = useState('discover')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [catalog, setCatalog] = useState([])
  const [connection, setConnection] = useState('loading')
  const [reload, setReload] = useState(0)
  const [library, setLibrary] = useState(() => { try { return loadLibrary() } catch { return emptyLibrary } })
  const libraryRef = useRef(library)
  const [storageError, setStorageError] = useState(() => { try { loadLibrary(); return '' } catch { return 'Saved library could not be read. Changes may not persist in this browser.' } })
  const [search, setSearch] = useState('')
  const [genre, setGenre] = useState('All books')
  const [sort, setSort] = useState('recommended')
  const [page, setPage] = useState(1)
  const [shelfFilter, setShelfFilter] = useState('all')
  const [selected, setSelected] = useState(null)
  const [revealed, setRevealed] = useState(false)
  const [reader, setReader] = useState(null)
  const [toast, setToast] = useState('')
  const [deleteNote, setDeleteNote] = useState(null)
  const uploadRef = useRef(null)
  const attachRef = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    fetchCatalog(controller.signal).then(books => { setCatalog(books); setConnection('live') }).catch(() => {
      if (!controller.signal.aborted) { setCatalog(demoBooks); setConnection('preview') }
    })
    return () => controller.abort()
  }, [reload])
  useEffect(() => { if (toast) { const timer = setTimeout(() => setToast(''), 4000); return () => clearTimeout(timer) } }, [toast])
  useEffect(() => {
    function sync(event) {
      if (event.key === 'folio-library-v1') {
        try { const next = loadLibrary(); libraryRef.current = next; setLibrary(next) } catch { setStorageError('Your saved library could not be read.') }
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  function commit(update) {
    const next = update(libraryRef.current)
    try { localStorage.setItem('folio-library-v1', JSON.stringify(next)) }
    catch { setStorageError('Could not save. Browser storage may be full or disabled. Free some browser storage and try again.'); return false }
    libraryRef.current = next
    setLibrary(next)
    setStorageError('')
    return true
  }
  function navigate(next) { setTab(next); setMobileMenu(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  function openBook(book) { setSelected(book); setRevealed(false) }
  function toggleSave(book) {
    const saved = libraryRef.current.shelf[book.bookId]
    if (commit(current => {
      const shelf = { ...current.shelf }
      if (saved) delete shelf[book.bookId]
      else shelf[book.bookId] = { book, status: 'want', page: 1, furthest: 0 }
      return { ...current, shelf }
    })) setToast(saved ? 'Removed from your bookshelf. Notes and imported text are kept.' : 'A new adventure, saved to your bookshelf.')
  }
  function updateProgress(book, nextPage, totalPages, complete = false) {
    return commit(current => ({ ...current, shelf: { ...current.shelf, [book.bookId]: { ...current.shelf[book.bookId], book, page: nextPage, totalPages, furthest: Math.max(nextPage, current.shelf[book.bookId]?.furthest || 0), status: complete ? 'finished' : 'reading' } } }))
  }
  function startReading(book) {
    const text = book.bookId === sampleBook.bookId ? sampleText : libraryRef.current.documents[book.bookId]?.text
    if (!text) { openBook(book); return }
    const total = paginateText(text).length
    const entry = libraryRef.current.shelf[book.bookId]
    const nextPage = entry?.status === 'finished' ? 1 : Math.min(entry?.page || 1, total)
    if (!updateProgress(book, nextPage, total)) return
    setSelected(null); setReader({ book, text }); window.scrollTo(0, 0)
  }
  function saveNote(note) {
    const saved = commit(current => ({ ...current, notes: [...current.notes, note] }))
    if (saved) setToast(note.unlockAt ? 'Sealed. A small gift for your future self.' : 'Your thought has a home in the margins.')
    return saved
  }
  async function importText(event, attachBook = null) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.txt') || file.size > 500000) { setToast('Choose a .txt file smaller than 500 KB.'); return }
    try {
      const text = await file.text()
      if (!text.trim() || text.includes('\u0000')) { setToast('This file does not contain readable plain text.'); return }
      const book = attachBook || { bookId: `local-${crypto.randomUUID()}`, title: file.name.replace(/\.txt$/i, '').replace(/[_-]/g, ' '), author: 'Your personal library', genreName: 'Imported book', coverStyle: 7, averageRating: 0 }
      const totalPages = paginateText(text).length
      if (commit(current => ({ ...current, documents: { ...current.documents, [book.bookId]: { text, book } }, shelf: { ...current.shelf, [book.bookId]: { book, status: 'reading', page: 1, furthest: 1, totalPages } } }))) { setSelected(null); setReader({ book, text }); setToast('Your book is ready. Make yourself comfortable.') }
    } catch { setToast('This file could not be read. Please try another .txt file.') }
  }

  const shelf = Object.values(library.shelf)
  const finished = shelf.filter(item => item.status === 'finished').length
  const reading = shelf.filter(item => item.status === 'reading')
  const allBooks = [...new Map([...catalog, sampleBook, ...Object.values(library.documents).map(doc => doc.book), ...shelf.map(item => item.book)].map(book => [book.bookId, book])).values()]
  const filtered = catalog.filter(book => (genre === 'All books' || book.genreName === genre) && `${book.title} ${book.author}`.toLowerCase().includes(search.toLowerCase().trim())).sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : sort === 'newest' ? (Date.parse(b.createdDate) || 0) - (Date.parse(a.createdDate) || 0) : b.averageRating - a.averageRating)
  const totalPages = Math.max(1, Math.ceil(filtered.length / 12))
  const currentPage = Math.min(page, totalPages)
  const visible = filtered.slice((currentPage - 1) * 12, currentPage * 12)
  const heroBook = catalog.find(book => book.title === 'The Song of Achilles') || catalog[0] || sampleBook
  const activeBook = reading[0]?.book || sampleBook
  const currentProgress = reading[0]
  const shownShelf = shelf.filter(item => shelfFilter === 'all' || item.status === shelfFilter)
  function browse() { navigate('discover'); setTimeout(() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' }), 50) }

  return <>
    <input className="sr-only" tabIndex={-1} type="file" accept=".txt,text/plain" ref={uploadRef} onChange={event => importText(event)}/>
    <input className="sr-only" tabIndex={-1} type="file" accept=".txt,text/plain" ref={attachRef} onChange={event => importText(event, selected)}/>
    {reader ? <Reader key={reader.book.bookId} {...reader} library={library} onProgress={updateProgress} onNote={saveNote} onDeleteNote={setDeleteNote} onClose={() => setReader(null)}/> : <div className="app-layout">
      {mobileMenu && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMobileMenu(false)}/>}
      <aside className={`sidebar ${mobileMenu ? 'is-open' : ''}`}><button className="brand" onClick={() => navigate('discover')}><span className="brand-mark"><Icon name="book" size={25}/></span>folio<span className="brand-dot">.</span></button><span className="brand-tagline">FOR THE LOVE OF STORIES</span>
        <div className="nav-label">YOUR READING WORLD</div><nav aria-label="Main navigation">{navigation.map(([key, label, icon]) => <button key={key} className={`nav-link ${tab === key ? 'active' : ''}`} onClick={() => navigate(key)} aria-current={tab === key ? 'page' : undefined}><Icon name={icon}/>{label}{key === 'shelf' && shelf.length > 0 && <span className="nav-count">{shelf.length}</span>}{key === 'detective' && <span className="new-tag">NEW</span>}</button>)}</nav>
        <div className="sidebar-divider"/><button className={`nav-link ${tab === 'shield' ? 'active' : ''}`} onClick={() => navigate('shield')}><Icon name="shield"/>Spoiler Shield<span className={`status-dot ${library.shield ? 'on' : ''}`}/></button>
        <div className="sidebar-bottom"><div className="reading-goal"><div className="goal-title"><Icon name="leaf" size={18}/><span>A little, every day.</span></div><p>Your reading chapter</p><div className="goal-numbers"><strong>{finished}<span> / {library.goal}</span></strong><span>books finished</span></div><progress max={library.goal} value={finished}/><label className="goal-label">Set your goal<select aria-label="Reading goal" value={library.goal} onChange={event => commit(current => ({ ...current, goal: Number(event.target.value) }))}>{[6, 12, 24, 52, 100].map(goal => <option key={goal} value={goal}>{goal} books</option>)}</select></label></div><div className="reader-profile"><div className="avatar">R</div><div><strong>A curious reader</strong><span>Your own little book club</span></div><Icon name="leaf" size={17}/></div></div>
      </aside>
      <div className="main-shell"><header className="topbar"><div className="topbar-title"><button className="icon-button menu-button" aria-label="Open navigation" onClick={() => setMobileMenu(true)}><Icon name="menu"/></button><span>{tab === 'shield' ? 'Spoiler Shield' : navigation.find(item => item[0] === tab)?.[1]}</span><span className="topbar-divider">/</span><span className="topbar-subtitle">Your next chapter awaits</span></div><div className="topbar-actions"><button className="shield-status" onClick={() => navigate('shield')}><Icon name="shield" size={15}/>Shield {library.shield ? 'on' : 'off'}</button><button className="avatar small" aria-label="Go to my bookshelf" onClick={() => navigate('shelf')}>R</button></div></header>
        <main id="main-content"><div className="connection-status" role="status">{connection === 'loading' ? <><span className="status-dot"/>Connecting to your library…</> : connection === 'preview' ? <><span className="status-dot amber"/>Preview catalog · API unavailable<button onClick={() => { setConnection('loading'); setReload(value => value + 1) }}>Reconnect<Icon name="arrow" size={12}/></button></> : <><span className="status-dot on"/>Connected to your book catalog</>}</div>
          {tab === 'discover' && <>
            <div className="welcome"><div><span className="eyebrow">A GOOD DAY FOR A GOOD BOOK</span><h1>Find your next <em>can’t-put-it-down.</em></h1><p>New worlds, old favorites, and a little serendipity.</p></div><span className="welcome-sun"><Icon name="sun" size={34}/></span></div>
            <section className="hero"><div className="hero-copy"><div className="hero-kicker"><span/>THE ART OF GETTING LOST</div><h2>Somewhere, a book<br/>has been waiting<br/>just for <em>you.</em></h2><p>Follow your curiosity. Find a story that feels<br className="desktop-break"/> like it was written for this moment.</p><button className="button cream" onClick={browse}>Find your next read<Icon name="arrow" size={17}/></button><div className="hero-footnote"><span className="tiny-stars">✦ ✦ ✦</span>A little more wonder. One page at a time.</div></div><div className="hero-art"><div className="orb orb-one"/><div className="orb orb-two"/><span className="art-star star-one">✧</span><span className="art-star star-two">✦</span><span className="art-line">a world between two covers</span><button className="hero-book" onClick={() => openBook(heroBook)} aria-label={`Explore ${heroBook.title}`}><Cover book={heroBook}/></button><div className="hero-book-caption"><span>THE NEXT CHAPTER IS YOURS</span><Icon name="leaf" size={18}/></div></div></section>
            <section className="feature-strip" aria-label="Explore Folio features">{[['search', 'A title you can’t remember?', 'Let Book Detective find it.', 'detective'], ['capsule', 'A thought worth keeping.', 'Leave a note for your future self.', 'capsules'], ['shield', 'Keep the plot a surprise.', 'Read with Spoiler Shield.', 'shield']].map(([icon, title, description, target]) => <button key={target} onClick={() => navigate(target)}><span className={`feature-icon ${target}`}><Icon name={icon} size={21}/></span><span><strong>{title}</strong><small>{description}</small></span><Icon name="arrow" size={17}/></button>)}</section>
            <section className="catalog-section" id="catalog"><div className="section-heading"><div><span className="eyebrow">YOUR NEXT OBSESSION</span><h2>A shelf full of possibilities<span className="heading-dot">.</span></h2></div><label className="sort-label">Sort by<select aria-label="Sort books" value={sort} onChange={event => { setSort(event.target.value); setPage(1) }}><option value="recommended">Highest rated</option><option value="title">Title A–Z</option><option value="newest">Newest added</option></select></label></div>
              <div className="catalog-controls"><div className="genre-tabs" role="group" aria-label="Filter by genre">{genres.map(name => <button key={name} aria-pressed={genre === name} className={genre === name ? 'selected' : ''} onClick={() => { setGenre(name); setPage(1) }}>{name}</button>)}</div><label className="search-input"><Icon name="search" size={17}/><input aria-label="Search books by title or author" placeholder="Title, author, a new adventure…" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }}/>{search && <button aria-label="Clear search" onClick={() => setSearch('')}><Icon name="close" size={15}/></button>}</label></div>
              {connection === 'loading' && !catalog.length ? <div className="books-grid" aria-label="Loading books">{Array.from({ length: 6 }, (_, index) => <div className="book-skeleton" key={index}/>)}</div> : visible.length ? <div className="books-grid">{visible.map(book => <BookCard key={book.bookId} book={book} saved={library.shelf[book.bookId]} onOpen={openBook} onSave={toggleSave}/>)}</div> : <Empty icon="search" title={catalog.length ? 'A different adventure, perhaps?' : 'Your catalog is a blank page'}>{catalog.length ? 'No books match this search. Try another title, author, or genre.' : 'Add books through your existing API to see them here. The reading room is ready in the meantime.'}</Empty>}
              {totalPages > 1 && <div className="pagination"><button className="button secondary" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button><span>Page {currentPage} of {totalPages}</span><button className="button secondary" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>Next</button></div>}
            </section>
            <section className="lower-grid"><div className="continue-panel"><div className="section-heading"><span className="eyebrow">{currentProgress ? 'RIGHT WHERE YOU LEFT OFF' : 'MAKE YOURSELF AT HOME'}</span><Icon name="book" size={18}/></div><div className="continue-content"><Cover book={activeBook}/><div><span className="book-genre">{currentProgress ? 'Currently reading' : 'An original short story · Free to read'}</span><h3>{activeBook.title}</h3><p>{activeBook.author}</p>{currentProgress && <><progress max={currentProgress.totalPages || 1} value={currentProgress.page}/><span className="progress-caption">Page {currentProgress.page} of {currentProgress.totalPages}</span></>}<button className="text-button" onClick={() => startReading(activeBook)}>{currentProgress ? 'Continue reading' : 'Step into the reading room'}<Icon name="arrow" size={17}/></button></div></div></div><div className="quote-panel"><span className="quote-mark">“</span><blockquote>There’s a whole world<br/>on the other side<br/>of the first page.</blockquote><span>A SMALL REMINDER FROM FOLIO</span><Icon name="leaf" size={34}/></div></section>
          </>}
          {tab === 'shelf' && <><div className="page-intro with-action"><div><span className="eyebrow">A COLLECTION OF POSSIBILITIES</span><h1>Your bookshelf, your world.</h1><p>The stories you’re living in, and the ones you’ll live in next.</p></div><button className="button primary" onClick={() => uploadRef.current.click()}><Icon name="upload" size={17}/>Import a book</button></div><div className="shelf-stats"><div><strong>{shelf.length}</strong><span>books on your shelf</span></div><div><strong>{reading.length}</strong><span>worlds in progress</span></div><div><strong>{finished}</strong><span>stories completed</span></div><div><strong>{library.notes.length}</strong><span>thoughts in the margins</span></div></div><div className="shelf-tabs">{[['all', 'All books'], ['want', 'Want to read'], ['reading', 'Currently reading'], ['finished', 'Finished']].map(([key, label]) => <button className={shelfFilter === key ? 'selected' : ''} aria-pressed={shelfFilter === key} key={key} onClick={() => setShelfFilter(key)}>{label}<span>{shelf.filter(item => key === 'all' || item.status === key).length}</span></button>)}</div>{shownShelf.length ? <div className="books-grid shelf-grid">{shownShelf.map(item => <div key={item.book.bookId}><BookCard book={item.book} saved onOpen={openBook} onSave={toggleSave}/>{item.totalPages && <div className="shelf-progress"><progress value={item.status === 'finished' ? item.totalPages : item.page} max={item.totalPages}/><span>{item.status === 'finished' ? 'Finished — a story well spent' : `Page ${item.page} of ${item.totalPages}`}</span></div>}<button className="button secondary full-width" onClick={() => startReading(item.book)}>{item.status === 'finished' ? 'Read again' : item.status === 'reading' ? 'Continue reading' : 'Start reading'}<Icon name="arrow" size={14}/></button></div>)}</div> : <Empty icon="shelf" title="Room for another story">Save a book from Discover, or import a .txt file to make this shelf your own.<button className="button primary" onClick={browse}>Explore the catalog<Icon name="arrow" size={16}/></button></Empty>}<div className="import-note"><Icon name="upload"/><p>Bring your own stories. Import a plain-text (.txt) book up to 500 KB. Books, notes, and reading progress are saved in this browser.</p><button className="text-button" onClick={() => startReading(sampleBook)}>Try a free story<Icon name="arrow" size={16}/></button></div></>}
          {tab === 'detective' && <Detective books={catalog} library={library} onOpen={openBook} onSave={toggleSave}/>}
          {tab === 'capsules' && <Capsules books={allBooks} library={library} onSave={saveNote} onDelete={setDeleteNote}/>}
          {tab === 'shield' && <Shield enabled={library.shield} onToggle={() => commit(current => ({ ...current, shield: !current.shield }))}/>}
          <footer className="site-footer"><span className="footer-brand">folio.</span><span>Less scrolling. More stories.</span><span>Made for the beautifully bookish.<Icon name="leaf" size={14}/></span></footer>
        </main>
      </div>
    </div>}
    {selected && <Modal title="Between the covers" onClose={() => setSelected(null)} wide><div className="book-details"><Cover book={selected}/><div><span className="eyebrow">{selected.genreName}</span><h2>{selected.title}</h2><p className="detail-author">by {selected.author}</p>{selected.averageRating > 0 && <p className="detail-rating"><Icon name="star" size={16}/>{selected.averageRating.toFixed(1)}<span>{(selected.reviewCount || 0).toLocaleString()} reader ratings</span></p>}
      {library.shield && !revealed ? <div className="description-shield"><Icon name="shield"/><p>A fresh story. No plot hints.</p><button className="text-button" onClick={() => setRevealed(true)}>Reveal description<Icon name="arrow" size={14}/></button></div> : <p className="book-description">{selected.description || 'An unread story is a world of possibilities. Add this one to your shelf.'}</p>}
      <button className="button secondary full-width" onClick={() => toggleSave(selected)}><Icon name={library.shelf[selected.bookId] ? 'check' : 'plus'} size={17}/>{library.shelf[selected.bookId] ? 'Saved to bookshelf · Remove' : 'Add to my bookshelf'}</button>
      {library.documents[selected.bookId] || selected.bookId === sampleBook.bookId ? <button className="button primary full-width" onClick={() => startReading(selected)}><Icon name="book" size={17}/>Open in reading room</button> : <div className="reading-unavailable"><p>This catalog entry has no book text. Import your own .txt copy to read it here.</p><button className="button primary full-width" onClick={() => attachRef.current.click()}><Icon name="upload" size={17}/>Import text & read</button></div>}
    </div></div></Modal>}
    {deleteNote && <Modal title="Let this thought go?" onClose={() => setDeleteNote(null)}><p className="dialog-copy">This note will be removed from your browser. This cannot be undone.</p><div className="modal-actions"><button className="button secondary" onClick={() => setDeleteNote(null)}>Keep my note</button><button className="button danger" onClick={() => { if (commit(current => ({ ...current, notes: current.notes.filter(note => note.id !== deleteNote) }))) { setDeleteNote(null); setToast('Note removed.') } }}>Delete note</button></div></Modal>}
    {storageError && <div className="storage-alert" role="alert">{storageError}<button aria-label="Dismiss storage message" onClick={() => setStorageError('')}><Icon name="close" size={16}/></button></div>}
    {toast && <div className="toast" role="status"><Icon name="check" size={18}/>{toast}<button onClick={() => setToast('')} aria-label="Dismiss notification"><Icon name="close" size={16}/></button></div>}
  </>
}
export default App

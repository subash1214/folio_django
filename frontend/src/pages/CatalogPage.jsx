import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, MenuItem, Pagination, TextField } from '@mui/material'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../hooks/auth'
import { useBooks, useDebounced } from '../hooks/queries'
import { api } from '../services/api'
import { genres, sampleBook } from '../data'
import { normalizeBook } from '../lib'
import BookGrid from '../components/BookGrid'
import DailyQuote from '../components/DailyQuote'
import DiscoverFreeBooks from '../components/DiscoverFreeBooks'
import { Cover, Icon } from '../UI'

export default function CatalogPage() {
  const { genreId } = useParams()
  const { user } = useAuth()
  const [filters, setFilters] = useState({ search: '', genre: 0, page: 1 })
  const [period, setPeriod] = useState('week')
  const search = useDebounced(filters.search)
  const selectedGenre = genreId ? Number(genreId) : filters.genre
  const query = useBooks({ readableOnly: true, search, page: filters.page, genres: selectedGenre ? [selectedGenre] : [] })
  const trending = useQuery({ queryKey: ['trending', period, genreId, 'readable'], queryFn: () => api(`/recommendations/trending?readableOnly=true&period=${period}${genreId ? `&genre=${genreId}` : ''}`) })
  const personalized = useQuery({ queryKey: ['for-you', user?.id, 'readable'], queryFn: () => api('/recommendations/for-you?readableOnly=true'), enabled: !!user && !genreId })
  const featured = query.data?.items?.find(book => book.isFree && book.canRead)
  function update(key, value) { setFilters(current => ({ ...current, [key]: value, page: 1 })) }
  return <>
    {query.data?.preview && <Alert className="catalog-notice" severity="info">You’re exploring a preview catalog. Account services and online shelves are not connected yet. <Link to="/local-library">Open your existing browser library</Link>.</Alert>}
    <div className="chapter-links"><Link to="/dashboard"><Icon name="sun" size={17}/>Your reading dashboard</Link><Link to="/read/sample"><Icon name="book" size={17}/>Read a free story</Link>{!user && <Link to="/register">Create your account<Icon name="arrow" size={16}/></Link>}</div>
    <div className="welcome"><div><span className="eyebrow">{genreId ? 'YOUR GENRE, YOUR WORLD' : 'A GOOD DAY FOR A GOOD BOOK'}</span><h1>{genreId ? `${genres[genreId] || 'Genre'} — find your kind of story.` : <>Find your next <em>can’t-put-it-down.</em></>}</h1><p>New worlds, old favorites, and a little serendipity.</p></div><Icon name="sun" size={34}/></div>
    {!genreId && <><section className="hero"><div className="hero-copy"><div className="hero-kicker"><span/>THE ART OF GETTING LOST</div><h2>Somewhere, a book<br/>has been waiting<br/>just for <em>you.</em></h2><p>Follow your curiosity. Find a story that feels<br/>like it was written for this moment.</p><a className="button cream" href="#catalog">Find your next read<Icon name="arrow" size={17}/></a><div className="hero-footnote"><span className="tiny-stars">✦ ✦ ✦</span>A little more wonder. One page at a time.</div></div><div className="hero-art"><div className="orb orb-one"/><div className="orb orb-two"/><span className="art-star star-one">✧</span><span className="art-star star-two">✦</span><span className="art-line">a world between two covers</span>{featured ? <Link className="hero-book" to={`/read/${featured.bookId}`}><Cover book={normalizeBook(featured)}/></Link> : <Link className="hero-book" to="/read/sample"><Cover book={sampleBook}/></Link>}<div className="hero-book-caption">THE NEXT CHAPTER IS YOURS<Icon name="leaf" size={18}/></div></div></section><section className="feature-strip">{[['search', 'A title you can’t remember?', 'Follow your memory with AI.', '/detective'], ['leaf', 'A book for how you feel.', 'Meet your mood in a story.', '/mood'], ['capsule', 'A thought worth keeping.', 'Write to your future self.', '/capsules']].map(([icon, title, subtitle, to]) => <Link key={to} to={to}><span className="feature-icon"><Icon name={icon}/></span><span><strong>{title}</strong><small>{subtitle}</small></span><Icon name="arrow" size={17}/></Link>)}</section></>}
    <section id="catalog" className="catalog-section">
      <div className="section-heading"><div><span className="eyebrow">YOUR NEXT OBSESSION</span><h2>{selectedGenre ? `Free ${genres[selectedGenre] || 'genre'} books.` : 'Free books, ready to read.'}</h2><p className="section-description">Choose a genre or discover something new. Every book here opens in Folio for free.</p></div></div>
      <div className="catalog-search-row"><TextField fullWidth size="small" label="Search title or author" value={filters.search} slotProps={{ htmlInput: { maxLength: 120 } }} onChange={e => update('search', e.target.value)}/></div>
      <div className="genre-tabs" aria-label="Book genres">{genres.map((genre, index) => genreId ? <Link key={genre} to={index === 0 ? '/' : `/genres/${index}`} className={index === selectedGenre ? 'selected' : ''} aria-current={index === selectedGenre ? 'page' : undefined}>{genre}</Link> : <button key={genre} className={index === selectedGenre ? 'selected' : ''} aria-pressed={index === selectedGenre} onClick={() => update('genre', index)}>{genre}</button>)}</div>
      <DiscoverFreeBooks key={`${selectedGenre}:${search}`} genre={selectedGenre} search={search} localBooks={query.data?.items}/>
      {(query.isPending || query.error || !!query.data?.items?.length) && <div className="page-section"><h3>More from Folio</h3><BookGrid showReadAction books={query.data?.items} loading={query.isPending} error={query.error} retry={query.refetch}/></div>}
      {query.data?.totalPages > 1 && <Pagination count={query.data.totalPages} page={filters.page} onChange={(_, value) => setFilters(current => ({ ...current, page: value }))} className="pagination"/>}
    </section>
    <DailyQuote/>
    {personalized.data && <section className="page-section"><div className="section-heading"><div><span className="eyebrow">A SHELF THAT GETS YOU</span><h2>Something with your name on it.</h2></div></div><p className="section-description">{personalized.data.basis}</p><BookGrid showReadAction books={personalized.data.items}/></section>}
    <section className="page-section"><div className="section-heading"><div><span className="eyebrow">THE BOOKISH CONVERSATION</span><h2>Top books right now.</h2></div><TextField size="small" select label="Leaderboard period" value={period} onChange={e => setPeriod(e.target.value)}><MenuItem value="week">This week</MenuItem><MenuItem value="month">This month</MenuItem></TextField></div><p className="section-description">Ranked by unique readers, pages read, recent reviews, and ratings.</p><BookGrid showReadAction books={trending.data?.items.map(item => item.book)} loading={trending.isPending} error={trending.error} retry={trending.refetch}/></section>
  </>
}

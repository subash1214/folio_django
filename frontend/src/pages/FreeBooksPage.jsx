import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Alert, Button, TextField } from '@mui/material'
import { Link } from 'react-router-dom'
import { api, queryString } from '../services/api'
import { Cover, Icon } from '../UI'

export default function FreeBooksPage() {
  const [search, setSearch] = useState(''), [submitted, setSubmitted] = useState(''), [page, setPage] = useState(1)
  const books = useQuery({ queryKey: ['free-books', submitted, page], queryFn: ({ signal }) => api(`/free-books?${queryString({ search: submitted, page })}`, { signal }), staleTime: 300000 })
  return <><div className="page-intro"><span className="eyebrow">A LIBRARY WITH OPEN DOORS</span><h1>A good story, freely shared.</h1><p>Explore English-language books from Project Gutenberg, through Gutendex.</p></div><form className="catalog-search-row" onSubmit={e => { e.preventDefault(); setPage(1); setSubmitted(search.trim()) }}><TextField fullWidth label="Search free books" value={search} onChange={e => setSearch(e.target.value)} slotProps={{ htmlInput: { maxLength: 120 } }}/><Button type="submit" variant="contained">Search</Button></form><p className="form-hint">Plain-text editions open in Folio. Other formats link to the source. Public-domain status is based on US records; check the source terms for your location.</p>
    {books.error && <Alert severity="info" action={<Button onClick={() => books.refetch()}>Retry</Button>}>{books.error.message} You can still <Link to="/read/sample">read our original short story</Link>.</Alert>}
    {books.isPending && <p role="status" className="section-description">Opening the free library…</p>}
    {books.data && <><p className="section-description">{books.data.totalItems.toLocaleString()} titles · Page {page}</p><div className="free-books-grid">{books.data.items.map(book => <article className="free-book-card" key={book.id}><Cover book={{ ...book, bookId: book.id, coverStyle: book.id % 6 + 1 }}/><div><span className="eyebrow">{book.canRead ? 'READ IN FOLIO' : 'AVAILABLE AT SOURCE'}</span><h2><Link to={`/books/gutenberg-${book.id}`}>{book.title}</Link></h2><p>{book.author}</p><p className="free-book-summary">{book.description}</p><div className="action-row">{book.canRead && <Link className="button primary" to={`/read/gutenberg-${book.id}`}>Read for free<Icon name="arrow" size={15}/></Link>}<a className="text-button" href={book.sourceUrl} target="_blank" rel="noreferrer">Source & formats ↗</a></div></div></article>)}</div>{!books.data.items.length && <p className="empty-state">No titles found. Try another author or title.</p>}<div className="pagination action-row"><Button disabled={page === 1} onClick={() => setPage(value => value - 1)}>Previous page</Button><span>Page {page}</span><Button disabled={!books.data.hasNext} onClick={() => setPage(value => value + 1)}>Next page</Button></div></>}
  </>
}

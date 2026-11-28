import { useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { Alert, Button } from '@mui/material'
import { Link } from 'react-router-dom'
import { api, queryString } from '../services/api'
import { Cover, Icon } from '../UI'
import { bookWorkKey, uniqueBookEditions } from '../bookEditions'

export default function DiscoverFreeBooks({ genre = 0, search = '', mood = '', moodOptions = [], localBooks = [] }) {
  const [visibleCount, setVisibleCount] = useState(24)
  const books = useInfiniteQuery({
    queryKey: ['free-books', 'discover', genre, search, mood],
    initialPageParam: 1,
    queryFn: ({ signal, pageParam }) => api(`/free-books?${queryString({ page: pageParam, genre, search, mood, readableOnly: true })}`, { signal }),
    getNextPageParam: lastPage => lastPage.hasNext && lastPage.page < 1000 ? lastPage.page + 1 : undefined,
    staleTime: 300000,
  })
  const localWorks = new Set(localBooks.filter(book => book.canRead).map(bookWorkKey))
  const editions = uniqueBookEditions((books.data?.pages ?? []).flatMap(page => page.items).filter(book => book.canRead))
  const available = editions.filter(book => !localWorks.has(bookWorkKey(book)))
  const readable = available.slice(0, visibleCount)
  const hasMore = visibleCount < available.length || books.hasNextPage

  async function showMore() {
    if (books.isFetching) return
    if (visibleCount >= available.length && books.hasNextPage) {
      const result = await books.fetchNextPage()
      if (result.isError) return
    }
    setVisibleCount(current => current + 12)
  }

  return <section id="discover-free-books" aria-label="Free reading catalog">
    <p className="form-hint">Project Gutenberg editions, via Gutendex. Public-domain status is based on US records; check the source terms for your location.</p>
    {books.data?.pages.some(page => page.cachedCatalog) && <Alert severity="info">Showing saved free-book selections while the full catalog is unavailable. Search and filters apply to these saved titles.</Alert>}
    {books.isPending && <p role="status">Finding free books to read...</p>}
    {books.error && <Alert severity="info" action={<Button disabled={books.isFetching} onClick={() => books.isFetchNextPageError ? showMore() : books.refetch()}>Retry</Button>}>{books.data ? 'More books could not be loaded. The books below are still available.' : <>The free library is temporarily unavailable. You can still <Link to="/read/sample">read our original short story</Link>.</>}</Alert>}
    <div className="free-books-grid">{readable.map(book => <article className="free-book-card" key={book.id}>
      <Cover book={{ ...book, bookId: book.id, coverStyle: book.id % 6 + 1 }}/>
      <div>
        <span className="eyebrow">READ IN FOLIO</span>
        <h2>{book.title}</h2><p>{book.author}</p>
        <p className="free-book-summary">{book.description}</p>
        {moodOptions.length > 0 && <p className="form-hint">{book.moods?.length ? `Reading moods: ${book.moods.map(id => moodOptions.find(option => option.id === id)?.label).filter(Boolean).join(' · ')}` : 'Explore this story in your own mood.'}</p>}
        <div className="action-row">
          <Link className="text-button" to={`/books/gutenberg-${book.id}`}>Open book</Link>
          <Link className="button primary" to={`/read/gutenberg-${book.id}`}>Read for free<Icon name="arrow" size={15}/></Link>
          <a className="text-button" href={book.sourceUrl} target="_blank" rel="noreferrer">Source & terms ↗</a>
        </div>
      </div>
    </article>)}</div>
    {books.data && (readable.length > 0 || hasMore) && <div className="pagination action-row">
      <span role="status">{readable.length} free books shown</span>
      {hasMore && <Button variant="outlined" disabled={books.isFetching} onClick={showMore}>{books.isFetchingNextPage ? 'Loading more books...' : 'Show more free books'}</Button>}
    </div>}
    {books.data && !readable.length && !editions.length && !books.error && <p className="empty-state">{hasMore ? 'No matching readable editions on the pages loaded so far. Show more free books to keep looking, or change your filters.' : 'No readable editions found for this selection. Try another title or feeling, or browse all free books.'}</p>}
  </section>
}

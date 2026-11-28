import { demoBooks, sampleBook } from './data.js'

export const previewBooks = [...demoBooks, { ...sampleBook, bookId: 'sample', isFree: true, canRead: true, fileFormat: 'txt', license: 'Original Folio sample' }]

export function previewCatalog(filters = {}) {
  const search = String(filters.search || '').trim().toLowerCase()
  const selected = (filters.genres || []).map(Number)
  let items = previewBooks.filter(book => (!search || `${book.title} ${book.author}`.toLowerCase().includes(search)) && (!selected.length || selected.includes(book.genreType)) && (!filters.minRating || book.averageRating >= Number(filters.minRating)) && (filters.isFree === '' || filters.isFree === undefined || Boolean(book.isFree) === (String(filters.isFree) === 'true')))
  if (String(filters.readableOnly) === 'true') items = items.filter(book => book.isFree && book.canRead && book.fileFormat === 'txt')
  if (filters.publishedFrom || filters.publishedTo || filters.maxReadTime) items = []
  items = [...items].sort((a, b) => filters.sort === 'title' ? a.title.localeCompare(b.title) : (b.averageRating || 0) - (a.averageRating || 0))
  const page = Number(filters.page) || 1, pageSize = Number(filters.pageSize) || 12
  return { items: items.slice((page - 1) * pageSize, page * pageSize), totalItems: items.length, totalPages: Math.ceil(items.length / pageSize), page, pageSize, preview: true }
}

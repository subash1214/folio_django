import { genres } from './data.js'

export function normalizeBook(book) {
  return { ...book, genreName: book.genreName || genres[book.genreType] || 'Other', averageRating: Number(book.averageRating) || 0, coverStyle: (Number(book.bookId) % 6) || 6 }
}

export async function fetchCatalog(signal) {
  const books = []
  let page = 1
  let totalPages
  do {
    const response = await fetch(`/api/books?page=${page}&pageSize=100`, { signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) })
    if (!response.ok) throw new Error(`The catalog returned ${response.status}.`)
    const data = await response.json()
    if (!Array.isArray(data.items) || !Number.isInteger(data.totalPages)) throw new Error('The catalog returned an unexpected response.')
    books.push(...data.items.map(normalizeBook))
    totalPages = data.totalPages
    page += 1
  } while (page <= totalPages)
  return books
}

const stopWords = new Set('a an the of in on at and or it is was with about book story remember something where who that this i my me to for by from'.split(' '))
export function detectiveMatches(books, clues, genre = 'All books') {
  const tokens = [...new Set(clues.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])].filter(word => !stopWords.has(word))
  if (!tokens.length && genre === 'All books') return []
  return books.filter(book => genre === 'All books' || book.genreName === genre).map(book => {
    const text = `${book.title} ${book.author} ${book.description || ''} ${book.genreName}`.toLowerCase()
    const matches = tokens.filter(token => text.includes(token))
    return { book, matches, score: tokens.length ? matches.length / tokens.length : 1 }
  }).filter(result => result.score > 0).sort((a, b) => b.score - a.score).slice(0, 8)
}

export function paginateText(text, maxCharacters = 1800) {
  const paragraphs = text.replace(/\r\n/g, '\n').trim().split(/\n\s*\n/)
  const pages = []
  let current = ''
  for (const paragraph of paragraphs) {
    for (const word of paragraph.split(/\s+/)) {
      if (current.length + word.length > maxCharacters && current) { pages.push(current.trim()); current = '' }
      current += `${word} `
    }
    current += '\n\n'
  }
  if (current.trim()) pages.push(current.trim())
  return pages
}

export function noteVisibility(note, progress = 0, shield = true, now = Date.now()) {
  // Account note bodies and their locks are controlled by the server.
  if (['sealed', 'spoiler', 'open'].includes(note.state)) return note.state
  if (note.unlockAt && new Date(note.unlockAt).getTime() > now) return 'sealed'
  if (shield && Number(note.page) > progress) return 'spoiler'
  return 'open'
}

export const emptyLibrary = { shelf: {}, documents: {}, notes: [], shield: true, goal: 12 }
export function loadLibrary() {
  const raw = localStorage.getItem('folio-library-v1')
  if (!raw) return emptyLibrary
  const data = JSON.parse(raw)
  if (!data || typeof data.shelf !== 'object' || !data.shelf || typeof data.documents !== 'object' || !data.documents || !Array.isArray(data.notes)) throw new Error('Invalid saved library')
  return { ...emptyLibrary, ...data }
}

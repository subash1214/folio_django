const words = value => String(value || '').replaceAll('&', ' and ').normalize('NFD')
  .replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export const bookWorkKey = book => `${words(book.title)}|${words(book.author).split(' ').sort().join(' ')}`

export function uniqueBookEditions(books) {
  const editions = new Map()
  for (const book of books) {
    const key = book.title && book.author ? bookWorkKey(book) : `id:${book.bookId ?? book.id}`
    const current = editions.get(key)
    if (!current || (!current.canRead && book.canRead)) editions.set(key, book)
  }
  return [...editions.values()]
}

import { test, expect } from '@playwright/test'
import { sampleText } from '../src/data.js'

test('duplicate editions stay grouped across loaded pages and open the readable copy', async ({ page }) => {
  const romeo = { id: 1513, title: 'Romeo and Juliet', author: 'Shakespeare, William', description: 'A tragedy.', canRead: true }
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { message: 'Offline fixture' } }))
  await page.route('**/api/free-books?**', route => {
    const second = new URL(route.request().url()).searchParams.get('page') === '2'
    return route.fulfill({ json: { items: second
      ? [{ ...romeo, id: 1112 }, { ...romeo, id: 1113, title: 'Hamlet' }]
      : [{ ...romeo, id: 1110, canRead: false }, romeo, { ...romeo, id: 1111, title: 'ROMEO & JULIET', author: 'William Shakespeare' }], page: second ? 2 : 1, hasNext: !second, totalItems: 5 } })
  })
  await page.route('**/api/free-books/1513/read', route => route.fulfill({ json: { book: romeo, text: sampleText } }))
  await page.goto('/')
  const catalog = page.locator('#discover-free-books')
  await expect(catalog.locator('.free-book-card')).toHaveCount(1)
  await catalog.getByRole('button', { name: 'Show more free books' }).click()
  await expect(catalog.locator('.free-book-card')).toHaveCount(2)
  await expect(catalog.locator('.free-book-card').first().getByRole('link', { name: 'Read for free' })).toHaveAttribute('href', '/read/gutenberg-1513')
  await catalog.locator('.free-book-card').first().getByRole('link', { name: 'Read for free' }).click()
  await expect(page.locator('.reading-copy')).toContainText('The key arrived')
})

test('search keeps one local readable book when the free library lists the same work', async ({ page }) => {
  const book = { bookId: 17, title: 'Romeo and Juliet', author: 'William Shakespeare', description: 'A tragedy.', canRead: true, isFree: true, fileFormat: 'txt' }
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { message: 'Offline fixture' } }))
  await page.route('**/api/books?**', route => route.fulfill({ json: { items: [book], totalItems: 1, totalPages: 1 } }))
  await page.route('**/api/free-books?**', route => route.fulfill({ json: { items: [{ ...book, id: 1513, author: 'Shakespeare, William' }, { ...book, id: 1111 }], page: 1, hasNext: false, totalItems: 2 } }))
  await page.route('**/api/books/17', route => route.fulfill({ json: book }))
  await page.route('**/api/books/17/read', route => route.fulfill({ contentType: 'text/plain', body: sampleText }))
  await page.goto('/')
  await page.getByLabel('Search title or author').fill('romeo')
  await expect(page.locator('#catalog .book-card')).toHaveCount(1)
  await expect(page.locator('#catalog .free-book-card')).toHaveCount(0)
  await expect(page.locator('#discover-free-books .empty-state')).toHaveCount(0)
  await page.locator('#catalog').getByRole('button', { name: 'Read for free' }).click()
  await expect(page).toHaveURL(/\/read\/17$/)
  await expect(page.locator('.reading-copy')).toContainText('The key arrived')
})

test('Discover filters readable books by genre and search, resets pagination, and opens the reader', async ({ page }) => {
  const requests = []
  const book = (id, genre, search) => ({ id, title: `${genre}-${search || 'Book'} ${id}`, author: 'Author', description: 'A free edition.', canRead: true, sourceUrl: `https://www.gutenberg.org/ebooks/${id}` })
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { message: 'Offline fixture' } }))
  await page.route('**/api/free-books?**', route => {
    const params = new URL(route.request().url()).searchParams
    const genre = params.get('genre'), search = params.get('search') || '', currentPage = Number(params.get('page'))
    expect(params.get('readableOnly')).toBe('true')
    requests.push({ genre, search, page: currentPage })
    const items = Array.from({ length: 30 }, (_, i) => book((currentPage - 1) * 30 + i + 1, genre, search))
    return route.fulfill({ json: { items: [...items, { ...book(999, genre, search), canRead: false }], page: currentPage, hasNext: currentPage === 1, totalItems: 60 } })
  })
  await page.route('**/api/free-books/1/read', route => route.fulfill({ json: { book: book(1, '7', 'Austen'), text: sampleText } }))
  await page.goto('/')
  const catalog = page.locator('#discover-free-books')
  await expect(catalog.locator('.free-book-card')).toHaveCount(24)
  await page.getByRole('button', { name: 'Show more free books' }).click()
  await expect(catalog.locator('.free-book-card')).toHaveCount(30)
  await page.getByRole('button', { name: 'Show more free books' }).click()
  await expect(catalog.locator('.free-book-card')).toHaveCount(48)
  await page.getByRole('button', { name: 'Fantasy', exact: true }).click()
  await expect(catalog.locator('.free-book-card')).toHaveCount(24)
  await expect(catalog.locator('.free-book-card').first()).toContainText('2-Book')
  await page.getByRole('button', { name: 'Romance', exact: true }).click()
  await page.getByLabel('Search title or author').fill('Austen')
  await expect(catalog.locator('.free-book-card').first()).toContainText('7-Austen')
  expect(requests.at(-1)).toEqual({ genre: '7', search: 'Austen', page: 1 })
  await expect(catalog.getByText(/999/)).toHaveCount(0)
  await catalog.getByRole('link', { name: 'Read for free' }).first().click()
  await expect(page).toHaveURL(/\/read\/gutenberg-1$/)
  await expect(page.locator('.reading-copy')).toBeVisible()
  await page.goto('/genres/3')
  await expect(catalog.locator('.free-book-card').first()).toContainText('3-Book')
  await page.locator('.genre-tabs').getByRole('link', { name: 'All books', exact: true }).click()
  await expect(catalog.locator('.free-book-card').first()).toContainText('0-Book')
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

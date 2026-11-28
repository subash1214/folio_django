import { test, expect } from '@playwright/test'
import { sampleText } from '../src/data.js'

test('Story Structures browses all free books by mood, continues empty pages, and opens the reader', async ({ page }) => {
  const seen = []
  const free = { id: 1342, title: 'A gentle story', author: 'Author', description: 'A gentle friendship.', canRead: true, moods: ['cozy'], sourceUrl: 'https://www.gutenberg.org/ebooks/1342' }
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { message: 'Offline fixture' } }))
  await page.route('**/api/free-books/moods', route => route.fulfill({ json: [{ id: 'cozy', label: 'Cozy & gentle', description: 'Comfort and companionship.' }, { id: 'suspenseful', label: 'Suspenseful', description: 'Secrets and danger.' }] }))
  await page.route('**/api/recommendations/structure?**', route => route.fulfill({ json: { items: [], page: 1, totalPages: 0 } }))
  await page.route('**/api/free-books?**', route => {
    const params = new URL(route.request().url()).searchParams
    const mood = params.get('mood') || '', currentPage = Number(params.get('page'))
    expect(params.get('readableOnly')).toBe('true')
    expect(params.get('genre')).toBe('0')
    seen.push({ mood, page: currentPage, search: params.get('search') || '' })
    const items = mood === 'cozy' && currentPage === 1 ? [] : mood === 'suspenseful' ? [] : [free, { ...free, id: 2, title: 'Source only', canRead: false }]
    return route.fulfill({ json: { items, page: currentPage, hasNext: mood === 'cozy' && currentPage === 1, totalItems: null, cachedCatalog: false } })
  })
  await page.route('**/api/free-books/1342/read', route => route.fulfill({ json: { book: free, text: sampleText } }))
  await page.goto('/structure')
  const catalog = page.locator('#discover-free-books')
  await expect(catalog.locator('.free-book-card')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'All free books', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.genre-tabs')).toHaveCount(0)
  await page.getByRole('button', { name: 'Cozy & gentle', exact: true }).click()
  await expect(catalog).toContainText('No matching readable editions on the pages loaded so far')
  await page.getByRole('button', { name: 'Show more free books' }).click()
  await expect(catalog.locator('.free-book-card')).toHaveCount(1)
  await expect(catalog).toContainText('Reading moods: Cozy & gentle')
  await page.getByLabel('Search free stories by title or author').fill('gentle')
  await expect(catalog).toContainText('No matching readable editions on the pages loaded so far')
  expect(seen.at(-1)).toEqual({ mood: 'cozy', search: 'gentle', page: 1 })
  await page.getByRole('button', { name: 'Show more free books' }).click()
  await catalog.getByRole('link', { name: 'Read for free' }).click()
  await expect(page.locator('.reading-copy')).toBeVisible()
  await page.goto('/structure')
  await page.getByRole('button', { name: 'Suspenseful', exact: true }).click()
  await expect(catalog).toContainText('No readable editions found for this selection')
  await expect(catalog.getByRole('button', { name: 'Show more free books' })).toHaveCount(0)
  await page.getByRole('button', { name: 'All free books', exact: true }).click()
  await expect(catalog.locator('.free-book-card')).toHaveCount(1)
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

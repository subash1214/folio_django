import { test, expect } from '@playwright/test'
import { sampleText } from '../src/data.js'

const user = { id: 'reader-a', displayName: 'Sam', email: 'sam@example.com', roles: ['User'], spoilerShield: true }
const book = { bookId: 1, title: 'Test edition', author: 'Author', fileFormat: 'txt', isActive: true, canRead: true }

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { message: 'Services unavailable for this check.' } }))
})

async function selectPassage(page) {
  await page.locator('.reading-copy p').first().evaluate(paragraph => {
    const node = paragraph.querySelector('span').firstChild
    const range = document.createRange(); range.setStart(node, 0); range.setEnd(node, 20)
    const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range)
    paragraph.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
  })
}

test('guest highlights survive reload and can be removed; definitions and failures are visible', async ({ page }) => {
  await page.route('**/api/dictionary/wonder', route => route.fulfill({ json: { word: 'wonder', phonetic: '', definitions: [{ partOfSpeech: 'noun', meaning: 'A feeling of surprise.', example: null }] } }))
  await page.route('**/api/dictionary/unknown', route => route.fulfill({ status: 404, json: { message: 'No entry was found.' } }))
  await page.goto('/read/sample')
  await expect(page.locator('.reading-copy')).toBeVisible()
  await selectPassage(page)
  await page.getByRole('button', { name: 'Highlight passage' }).click()
  await expect(page.locator('.reading-copy mark')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.reading-copy mark')).toHaveCount(1)
  await page.getByLabel('Word to look up').fill('wonder')
  await page.getByRole('button', { name: 'Look up word' }).click()
  await expect(page.locator('.word-definition')).toContainText('A feeling of surprise.')
  await page.getByLabel('Word to look up').fill('unknown')
  await page.getByRole('button', { name: 'Look up word' }).click()
  await expect(page.getByRole('alert')).toContainText('No entry was found.')
  await page.getByText('Saved highlights (1)', { exact: true }).click()
  await page.getByRole('button', { name: /^Remove highlight/ }).click()
  await expect(page.locator('.reading-copy mark')).toHaveCount(0)
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
})

test('free editions distinguish on-platform reading and source-only formats; progress persists', async ({ page }) => {
  const free = { id: 1342, title: 'Pride and Prejudice', author: 'Jane Austen', description: 'A novel.', canRead: true, sourceUrl: 'https://www.gutenberg.org/ebooks/1342' }
  await page.route('**/api/free-books?**', route => route.fulfill({ json: { items: [free, { ...free, id: 2, title: 'Other edition', canRead: false }], totalItems: 2, hasNext: false } }))
  await page.route('**/api/free-books/1342/read', route => route.fulfill({ json: { book: free, text: sampleText } }))
  await page.goto('/free-books')
  await expect(page.locator('.free-book-card')).toHaveCount(2)
  await expect(page.locator('.free-book-card').nth(1).getByRole('link', { name: 'Read for free' })).toHaveCount(0)
  await expect(page.locator('.free-book-card').nth(1).getByRole('link', { name: /Source & formats/ })).toBeVisible()
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await page.locator('.free-book-card').first().getByRole('link', { name: 'Read for free' }).click()
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await page.reload()
  await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Toggle reading notes' }).click()
  await page.getByLabel('Your thought').fill('A note on a free edition.')
  await page.getByRole('button', { name: 'Save marginalia' }).click()
  await expect(page.getByText('A note on a free edition.', { exact: true })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: 'Toggle reading notes' }).click()
  await expect(page.getByText('A note on a free edition.', { exact: true })).toBeVisible()
})

test('failed account progress and notes retain the current page and draft', async ({ page }) => {
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: { user, accessToken: 'test' } }))
  await page.route('**/api/books/1', route => route.fulfill({ json: book }))
  await page.route('**/api/books/1/read', route => route.fulfill({ body: sampleText, contentType: 'text/plain' }))
  await page.route('**/api/me/shelf', route => route.fulfill({ json: [] }))
  await page.route('**/api/me/shelf/1', route => route.fulfill({ status: 503, json: { message: 'Progress not saved.' } }))
  await page.route('**/api/me/highlights?**', route => route.fulfill({ json: [] }))
  await page.route('**/api/me/notes', route => route.fulfill(route.request().method() === 'GET' ? { json: [] } : { status: 503, json: { message: 'Note not saved.' } }))
  await page.goto('/read/1')
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(page.getByText('Page 1 of 2', { exact: true })).toBeVisible()
  await expect(page.locator('.reader-save-error')).toContainText('Progress not saved.')
  await page.getByRole('button', { name: 'Toggle reading notes' }).click()
  await page.getByLabel('Your thought').fill('Keep this draft after an error.')
  await page.getByRole('button', { name: 'Save marginalia' }).click()
  await expect(page.locator('.note-form [role="alert"]')).toHaveText('Note not saved.')
  await expect(page.getByLabel('Your thought')).toHaveValue('Keep this draft after an error.')
})

test('account highlights use the authenticated API and keep content versions', async ({ page }) => {
  let saved = []
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: { user, accessToken: 'test' } }))
  await page.route('**/api/me/shelf', route => route.fulfill({ json: [] }))
  await page.route('**/api/me/highlights?**', route => route.fulfill({ json: saved }))
  await page.route('**/api/me/highlights', route => {
    const input = route.request().postDataJSON()
    expect(input.documentKey).toBe('sample')
    expect(input.contentVersion).toMatch(/^[a-f0-9]{64}$/)
    expect(route.request().headers().authorization).toBe('Bearer test')
    saved = [{ ...input, id: 7 }]
    return route.fulfill({ json: saved[0] })
  })
  await page.goto('/read/sample')
  await expect(page.getByText('Highlights are saved to your account.', { exact: false })).toBeVisible()
  await selectPassage(page)
  await page.getByRole('button', { name: 'Highlight passage' }).click()
  await expect(page.locator('.reading-copy mark')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.reading-copy mark')).toHaveCount(1)
  expect(await page.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('folio-highlights-v1:')))).toBe(false)
})

test('admin can edit hidden books without discarding existing metadata', async ({ page }) => {
  let payload
  const stored = { ...book, title: 'Hidden book', description: 'An existing description.', genreType: 1, isActive: false, isFree: false, license: '', isbn: '1234567890', publishedDate: '2000-01-01T00:00:00Z', chapterCount: 12, readTimeMinutes: 100, storyStructureTags: ["Hero's Journey"], coverColor: '#244c3d' }
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: { user: { ...user, roles: ['Admin'] }, accessToken: 'test' } }))
  await page.route('**/api/status', route => route.fulfill({ json: { indexedBooks: 0, aiConfigured: false } }))
  await page.route('**/api/books/manage?**', route => route.fulfill({ json: { items: [stored], page: 1, totalPages: 1 } }))
  await page.route('**/api/books/1', route => { payload = route.request().postDataJSON(); return route.fulfill({ status: 204 }) })
  await page.goto('/admin/books')
  await page.getByRole('button', { name: 'Edit Hidden book' }).click()
  await page.getByRole('textbox', { name: /^Title/ }).fill('Updated title')
  await page.getByLabel('Visible in catalog').check()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'Book saved.' })).toBeVisible()
  expect(payload.title).toBe('Updated title')
  expect(payload.isActive).toBe(true)
  expect(payload.isbn).toBe(stored.isbn)
  expect(payload.storyStructureTags).toEqual(stored.storyStructureTags)
  await expect(page.getByLabel('Reading file')).toBeVisible()
})

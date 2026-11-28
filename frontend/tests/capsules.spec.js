import { test, expect } from '@playwright/test'
import { sampleBook, sampleText } from '../src/data.js'

test.use({ timezoneId: 'Asia/Kathmandu', reducedMotion: 'reduce' })
const user = { id: 'capsule-reader', displayName: 'Reader', roles: ['User'], spoilerShield: true }
const book = { bookId: 1, title: 'Capsule edition', author: 'Author', fileFormat: 'txt', canRead: true }

async function account(page, initialNotes = []) {
  const state = { notes: initialNotes, progress: null, unavailable: false, gets: 0 }
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { message: 'Unavailable for this check.' } }))
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: { user, accessToken: 'test' } }))
  await page.route('**/api/books?**', route => route.fulfill({ json: { items: [book], totalItems: 1 } }))
  await page.route('**/api/books/1', route => route.fulfill({ json: book }))
  await page.route('**/api/books/1/read', route => route.fulfill({ body: sampleText, contentType: 'text/plain' }))
  await page.route('**/api/me/highlights?**', route => route.fulfill({ json: [] }))
  await page.route('**/api/me/shelf', route => route.fulfill({ json: state.progress ? [{ book, ...state.progress }] : [] }))
  await page.route('**/api/me/shelf/1', route => {
    const input = route.request().postDataJSON()
    state.progress = { ...input, furthestPage: Math.max(input.currentPage, state.progress?.furthestPage || 0) }
    return route.fulfill({ status: 204 })
  })
  await page.route('**/api/me/notes', async route => {
    if (route.request().method() === 'POST') {
      const note = { ...route.request().postDataJSON(), id: 1, bookTitle: book.title, createdAt: new Date().toISOString() }
      state.notes.push(note)
      return route.fulfill({ json: { id: note.id } })
    }
    state.gets++
    if (state.unavailable) return route.fulfill({ status: 503, json: { message: 'Could not refresh your capsules.' } })
    const now = await page.evaluate(() => Date.now())
    return route.fulfill({ json: state.notes.map(note => {
      const visibility = Date.parse(note.unlockAt) > now ? 'sealed' : note.page > (state.progress?.furthestPage || 0) ? 'spoiler' : 'open'
      return { ...note, state: visibility, body: visibility === 'open' ? note.body : null }
    }) })
  })
  return state
}

test('a scheduled capsule keeps local time, appears in its book, and stays dismissed on reload', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-01T12:00:00Z') })
  const state = await account(page)
  await page.goto('/capsules')
  await page.getByRole('combobox', { name: 'Find a book' }).fill('Capsule')
  await page.getByRole('option', { name: book.title }).click()
  await page.getByLabel('Your thought').fill('Remember this exact moment.')
  await page.getByLabel('Open after (optional)').fill('2026-10-01T17:45:30')
  await page.getByRole('button', { name: 'Seal this moment' }).click()
  await expect(page.getByText('Your moment is saved to this book.')).toBeVisible()
  expect(state.notes[0].unlockAt).toBe('2026-10-01T12:00:30.000Z')
  state.notes.push({ ...state.notes[0], id: 2, bookId: 2, bookTitle: 'Another book', body: 'Other book private thought' })
  await page.getByRole('link', { name: 'View book', exact: true }).click()
  await expect(page.getByRole('region', { name: "This book's time capsules" })).toContainText('Opens')
  await page.getByRole('link', { name: 'Open book', exact: true }).click()
  await expect(page.locator('.reading-copy')).toBeVisible()
  await expect.poll(() => state.progress?.furthestPage).toBe(1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.clock.fastForward(31000)
  await expect(page.getByRole('dialog')).toContainText('Remember this exact moment.')
  await expect(page.getByRole('dialog')).not.toContainText('Other book private thought')
  await page.getByRole('button', { name: 'View reading notes' }).click()
  await expect(page.locator('.notes-list')).toContainText('Remember this exact moment.')
  await page.reload()
  await expect(page.locator('.reading-copy')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a due capsule announces its page without leaking its body through Spoiler Shield', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-01T12:00:00Z') })
  await account(page, [{ id: 3, bookId: 1, bookTitle: book.title, page: 2, body: 'Page two secret.', unlockAt: '2026-10-01T12:00:20Z' }])
  await page.goto('/read/1')
  await expect(page.locator('.reading-copy')).toBeVisible()
  await page.clock.fastForward(21000)
  await expect(page.getByRole('dialog')).toContainText('Spoiler Shield')
  await expect(page.getByText('Page two secret.', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Go to page 2', exact: true }).click()
  await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog')).toContainText('Page two secret.')
})

test('a failed deadline refresh stays sealed and recovers without leaving the reader', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-01T12:00:00Z') })
  const state = await account(page, [{ id: 4, bookId: 1, bookTitle: book.title, page: 1, body: 'Recovered capsule.', unlockAt: '2026-10-01T12:00:20Z' }])
  await page.goto('/read/1')
  await expect.poll(() => state.progress?.furthestPage).toBe(1)
  state.unavailable = true
  await page.clock.fastForward(21000)
  await expect(page.getByRole('alert')).toContainText('Could not refresh your capsules.')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Toggle reading notes' }).click()
  await expect(page.locator('.notes-list')).toContainText('SEALED FOR LATER')
  state.unavailable = false
  await page.clock.fastForward(16000)
  await expect(page.getByRole('dialog')).toContainText('Recovered capsule.')
})

test('a capsule saved in the browser opens on page one without an account', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-10-01T12:00:00Z') })
  await page.route('**/api/**', route => route.fulfill({ status: 401 }))
  await page.addInitScript(({ bookId, title }) => localStorage.setItem('folio-library-v1', JSON.stringify({ shelf: {}, documents: {}, shield: true, notes: [
    { id: 'local-capsule', bookId, bookTitle: title, page: 1, body: 'A browser moment.', unlockAt: '2026-10-01T12:00:20Z' },
  ] })), sampleBook)
  await page.goto('/read/sample')
  await expect(page.locator('.reading-copy')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.clock.fastForward(21000)
  await expect(page.getByRole('dialog')).toContainText('A browser moment.')
})

test('past capsule times are rejected without discarding the draft', async ({ page }) => {
  const state = await account(page)
  await page.goto('/books/1')
  await page.getByRole('link', { name: 'Write a time capsule' }).click()
  await expect(page.getByRole('combobox', { name: 'Find a book' })).toHaveValue(book.title)
  await page.getByLabel('Your thought').fill('Keep this thought.')
  await expect(page.getByLabel('Open after (optional)')).toHaveAttribute('step', '1')
  await page.getByLabel('Open after (optional)').fill('2020-01-01T12:00')
  await page.getByRole('button', { name: 'Seal this moment' }).click()
  await expect(page.getByRole('alert')).toContainText('Choose a future time')
  await expect(page.getByLabel('Your thought')).toHaveValue('Keep this thought.')
  expect(state.notes).toHaveLength(0)
})

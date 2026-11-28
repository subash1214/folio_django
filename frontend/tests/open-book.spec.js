import { test, expect } from '@playwright/test'

const books = [
  { bookId: 41, title: 'The Secret Garden', author: 'Frances Hodgson Burnett', description: 'Beyond a locked door, a forgotten garden offers three children a place to grow. A story of friendship, curiosity, and the quiet wonder of the natural world.', genreName: 'Classics', storyStructureTags: ['Coming of age'], canRead: true, coverUrl: '/test-cover.svg' },
  { bookId: 42, title: 'A Journey Beyond the Stars', author: 'Mira Chen', description: 'A small crew ventures into the unknown in search of a new beginning.', genreName: 'Science Fiction', canRead: false, coverUrl: '/missing-cover.jpg' },
  { bookId: 43, title: 'Letters from the Sea', author: 'Rowan Ellis', description: 'An unexpected letter brings two distant lives together.', genreName: 'Fiction', canRead: true },
]

async function setup(page) {
  const user = { id: 'book-reader', displayName: 'Reader', roles: ['User'], needsOnboarding: false }
  const saved = []
  await page.route('**/api/**', route => route.fulfill({ json: [] }))
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: { user, accessToken: 'test-token' } }))
  await page.route('**/api/auth/me', route => route.fulfill({ json: user }))
  await page.route('**/api/recommendations/for-you', route => route.fulfill({ json: { basis: 'Based on your reading interests.', items: books } }))
  await page.route('**/api/recommendations/for-you?readableOnly=true', route => route.fulfill({ json: { basis: 'Based on your reading interests.', items: books.map(book => ({ ...book, isFree: true, canRead: true })) } }))
  await page.route('**/api/books/41', route => route.fulfill({ json: { ...books[0], isFree: true, fileFormat: 'txt' } }))
  await page.route('**/api/me/shelf/*', route => { saved.push(route.request().url()); return route.fulfill({ status: 204 }) })
  await page.route('**/test-cover.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="360"><rect width="240" height="360" fill="#365044"/><rect x="16" y="16" width="208" height="328" fill="none" stroke="#c9b97c"/><text x="120" y="145" fill="#f9edc5" font-family="Georgia" font-size="26" text-anchor="middle">The Secret</text><text x="120" y="178" fill="#f9edc5" font-family="Georgia" font-size="26" text-anchor="middle">Garden</text></svg>' }))
  await page.route('**/missing-cover.jpg', route => route.fulfill({ status: 404 }))
  return saved
}

test('recommendations turn in 3D with sequential numbers and working book actions', async ({ page }) => {
  const saved = await setup(page)
  await page.goto('/for-you')
  await expect(page.getByRole('heading', { name: books[0].title })).toBeVisible()
  await expect(page.getByRole('img', { name: `Cover of ${books[0].title}` })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Read Now' })).toHaveAttribute('href', '/read/41')
  await expect(page.getByRole('button', { name: 'Previous book', exact: false }).last()).toBeDisabled()
  await page.getByRole('button', { name: 'Next book', exact: false }).last().click()
  await expect(page.locator('.folio-turn-sheet')).toBeVisible()
  await expect.poll(() => page.locator('.folio-turn-sheet').evaluate(node => getComputedStyle(node).transform)).toMatch(/^matrix3d/)
  await expect(page.locator('.folio-spread')).toHaveAttribute('inert', '')
  await expect(page.getByRole('status')).toHaveText('Pages 3–4 of 6')
  await expect(page.locator('.folio-turn-sheet')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: books[1].title })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Read Now' })).toHaveAttribute('href', '/read/42')
  await expect(page.locator('.folio-jacket .book-cover')).toBeVisible()
  await page.getByRole('button', { name: 'Save to bookshelf', exact: true }).click()
  await expect.poll(() => saved.length).toBe(1)
  expect(saved[0]).toContain('/me/shelf/42')
  await page.getByRole('button', { name: 'Grid view', exact: true }).click()
  await expect(page.locator('.book-card')).toHaveCount(3)
  await expect(page.getByRole('button', { name: 'Read for free' })).toHaveCount(3)
})

test('For you excludes paid and unreadable titles in both layouts and opens the free reader', async ({ page }) => {
  await setup(page)
  await page.route('**/api/recommendations/for-you?readableOnly=true', route => route.fulfill({ json: {
    basis: 'Based on your reading interests.',
    items: [{ ...books[0], isFree: true }, { ...books[1], isFree: true }, { ...books[2], isFree: false }],
  } }))
  await page.goto('/for-you')
  await expect(page.getByRole('status')).toHaveText('Pages 1–2 of 2')
  await expect(page.getByRole('link', { name: 'Read Now' })).toHaveAttribute('href', '/read/41')
  await expect(page.getByRole('heading', { name: books[1].title })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: books[2].title })).toHaveCount(0)
  await page.getByRole('button', { name: 'Grid view', exact: true }).click()
  await expect(page.locator('.book-card')).toHaveCount(1)
  await page.route('**/api/books/41/read', route => route.fulfill({ contentType: 'text/plain', body: 'The garden gate opened. A new adventure began.' }))
  await page.getByRole('button', { name: 'Read for free' }).click()
  await expect(page).toHaveURL(/\/read\/41$/)
  await expect(page.locator('.reading-copy')).toContainText('The garden gate opened.')
})

test('For you offers the free library when no eligible recommendations remain', async ({ page }) => {
  await setup(page)
  await page.route('**/api/recommendations/for-you?readableOnly=true', route => route.fulfill({ json: { items: [], basis: 'Explore more books.' } }))
  await page.goto('/for-you')
  await expect(page.getByText('No new free reading recommendations are available right now.', { exact: false })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Browse the free library' })).toHaveAttribute('href', '/free-books')
  await expect(page.locator('.folio-open-book')).toHaveCount(0)
  await page.getByRole('button', { name: 'Grid view', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Browse the free library' })).toBeVisible()
})

test('corner clicks, committed drags, cancelled drags, and keyboard turns work', async ({ page }) => {
  await setup(page)
  await page.goto('/books/41')
  const status = page.getByRole('status')
  await expect(status).toHaveText('Pages 1–2 of 6')
  await page.getByRole('button', { name: 'Turn to next book', exact: true }).click()
  await expect(status).toHaveText('Pages 3–4 of 6')
  async function drag(direction, distance) {
    const corner = page.getByRole('button', { name: `Turn to ${direction} book`, exact: true })
    await corner.scrollIntoViewIfNeeded()
    const box = await corner.boundingBox()
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + distance, y, { steps: 12 })
    await page.mouse.up()
    await expect(page.locator('.folio-turn-sheet')).toHaveCount(0)
  }
  await drag('next', -25)
  await expect(status).toHaveText('Pages 3–4 of 6')
  await drag('next', -230)
  await expect(status).toHaveText('Pages 5–6 of 6')
  await expect(page.getByRole('button', { name: 'Next book', exact: false }).last()).toBeDisabled()
  await drag('previous', 230)
  await expect(status).toHaveText('Pages 3–4 of 6')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.folio-open-book').focus()
  await page.keyboard.press('ArrowLeft')
  await expect(status).toHaveText('Pages 1–2 of 6')
  await expect(page.locator('.folio-turn-sheet')).toHaveCount(0)
})

test('desktop and tablet spreads fit with outer page numbers; phones stack pages', async ({ page }) => {
  await setup(page)
  await page.goto('/books/41')
  await expect(page.getByRole('heading', { name: books[0].title, level: 1 })).toBeVisible()
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1100 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const left = await page.locator('.folio-spread > .folio-leaf-left').boundingBox()
    const right = await page.locator('.folio-spread > .folio-leaf-right').boundingBox()
    const one = await page.getByLabel('Page 1', { exact: true }).boundingBox()
    const two = await page.getByLabel('Page 2', { exact: true }).boundingBox()
    expect(one.x).toBeLessThan(left.x + left.width / 2)
    expect(two.x).toBeGreaterThan(right.x + right.width / 2)
    if (width > 600) expect(left.y).toBe(right.y)
    else expect(right.y).toBeGreaterThan(left.y)
    if (width === 1440 || width === 768) await page.screenshot({ path: `../artifacts/open-book-${width}.png`, fullPage: true })
  }
})

test('Gutenberg detail pages keep their reading links and source terms', async ({ page }) => {
  await setup(page)
  const book = { id: 84, title: 'Frankenstein', author: 'Mary Shelley', canRead: true, description: 'A scientist confronts his creation.', sourceUrl: 'https://www.gutenberg.org/ebooks/84' }
  await page.route('**/api/free-books/84', route => route.fulfill({ json: book }))
  await page.route('**/api/free-books?**', route => route.fulfill({ json: { items: [book] } }))
  await page.goto('/books/gutenberg-84')
  await expect(page.getByRole('heading', { name: 'Frankenstein', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Read Now' })).toHaveAttribute('href', '/read/gutenberg-84')
  await expect(page.getByRole('link', { name: /Source edition/ })).toHaveAttribute('href', book.sourceUrl)
  await expect(page.getByRole('status')).toHaveText('Pages 1–2 of 2')
})

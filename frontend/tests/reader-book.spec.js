import { test, expect } from '@playwright/test'
import { sampleText } from '../src/data.js'
import { paginateText } from '../src/lib.js'

const pages = paginateText(sampleText)
const book = { bookId: 1, title: 'Test edition', author: 'Author', fileFormat: 'txt', isActive: true, canRead: true }
const user = { id: 'reader-book', displayName: 'Reader', roles: ['User'], spoilerShield: true }
const position = (page, number, total = 2) => page.getByText(`Page ${number} of ${total}`, { exact: true })

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { message: 'Services unavailable for this check.' } }))
})

async function open(page) {
  await page.goto('/read/sample')
  await expect(page.locator('.reading-copy')).toBeVisible()
}

async function drag(page, distance, cancel) {
  const corner = page.getByRole('button', { name: 'Turn to next page', exact: true })
  await corner.scrollIntoViewIfNeeded()
  const box = await corner.boundingBox()
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + distance, y, { steps: 8 })
  if (cancel) await corner.evaluate((node, kind) => node.dispatchEvent(new PointerEvent(kind, { pointerId: 1, bubbles: true })), cancel)
  await page.mouse.up()
}

test('desktop spread preserves page text, unique ids and one live copy through a committed drag', async ({ page }) => {
  await open(page)
  const leaves = page.locator('.reader-spread > .reader-leaf')
  await expect(leaves).toHaveCount(2)
  await expect(leaves.nth(0)).toContainText(pages[0].slice(0, 80))
  await expect(leaves.nth(1)).toContainText(pages[1].slice(0, 80))
  const left = await leaves.nth(0).boundingBox(), right = await leaves.nth(1).boundingBox()
  expect(left.y).toBe(right.y)
  expect(right.x).toBeGreaterThan(left.x)
  await page.evaluate(() => {
    window.copyCounts = []
    new MutationObserver(() => window.copyCounts.push(document.querySelectorAll('.reading-copy').length)).observe(document.querySelector('.reader'), { childList: true, subtree: true })
  })
  await drag(page, -220)
  await expect(page.locator('.reader-turn-sheet')).toBeVisible()
  await expect(page.locator('.reader-spread')).toHaveAttribute('inert', '')
  await expect(page.locator('.reading-copy')).toHaveCount(1)
  await expect(page.locator('.reading-copy')).toBeVisible()
  await expect(page.locator('.reader-turn-sheet [data-text-start], .reader-turn-sheet [id]')).toHaveCount(0)
  await expect(page.locator('.reader-turn-sheet')).toHaveAttribute('aria-hidden', 'true')
  await expect.poll(() => page.locator('.reader-turn-sheet').evaluate(node => getComputedStyle(node).transform)).toMatch(/^matrix3d/)
  await expect(position(page, 2)).toBeVisible()
  await expect(page.locator('.reader-turn-sheet')).toHaveCount(0)
  await expect(page.locator('.reading-copy')).toContainText(pages[1].slice(0, 80))
  expect(await page.evaluate(() => window.copyCounts.every(count => count === 1))).toBe(true)
  for (const id of ['reader-theme', 'dictionary-word', 'reading-progress']) await expect(page.locator(`#${id}`)).toHaveCount(1)
})

test('short click turns; small drags, pointer cancellation and lost capture retain the page', async ({ page }) => {
  await open(page)
  for (const cancel of [undefined, 'pointercancel', 'lostpointercapture']) {
    await drag(page, cancel ? -220 : -20, cancel)
    await expect(position(page, 1)).toBeVisible()
    await expect(page.locator('.reader-turn-sheet')).toHaveCount(0)
    expect(await page.evaluate(() => localStorage.getItem('folio-library-v1'))).toBeNull()
  }
  await drag(page, -3)
  await expect(position(page, 2)).toBeVisible()
})

test('keyboard, slider, and buttons share the page state; controls keep their arrow keys', async ({ page }) => {
  await open(page)
  const volume = page.locator('.reader-open-book')
  await volume.focus()
  await page.keyboard.press('ArrowRight')
  await expect(position(page, 2)).toBeVisible()
  await expect(page.locator('#reading-progress')).toHaveValue('2')
  await volume.focus()
  await page.keyboard.press('ArrowLeft')
  await expect(position(page, 1)).toBeVisible()
  await page.getByLabel('Word to look up').fill('wonder')
  await page.keyboard.press('ArrowRight')
  await expect(position(page, 1)).toBeVisible()
  await page.locator('#reading-progress').focus()
  await page.keyboard.press('ArrowRight')
  await expect(position(page, 2)).toBeVisible()
  await page.getByRole('button', { name: 'Previous', exact: true }).click()
  await expect(position(page, 1)).toBeVisible()
  await page.getByRole('button', { name: 'Turn to next page', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(position(page, 2)).toBeVisible()
})

test('reduced motion and mobile turn without mounting a sheet', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  await page.evaluate(() => {
    window.sheetsAdded = 0
    new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType === 1 && (node.matches('.reader-turn-sheet') || node.querySelector('.reader-turn-sheet'))) window.sheetsAdded++
    }))).observe(document.querySelector('.reader'), { childList: true, subtree: true })
  })
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(position(page, 2)).toBeVisible()
  await expect(page.locator('.reader-turn-sheet')).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 900 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.getByRole('button', { name: 'Previous', exact: true }).click()
  await expect(position(page, 1)).toBeVisible()
  await expect(page.locator('.reader-spread > .reader-leaf:visible')).toHaveCount(1)
  await expect(page.locator('.reading-copy')).toBeVisible()
  expect(await page.evaluate(() => window.sheetsAdded)).toBe(0)
})

test('all widths and themes fit; notes work alongside the book and below it', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect(position(page, 2)).toBeVisible()
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 })
    for (const theme of ['paper', 'night', 'white']) {
      await page.getByLabel('Reader theme').selectOption(theme)
      await expect(page.locator('.reader')).toHaveClass(`reader reader-${theme}`)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    await page.getByRole('button', { name: 'Toggle reading notes' }).click()
    await expect(page.getByRole('button', { name: 'Toggle reading notes' })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByLabel('Your thought')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByRole('button', { name: 'Toggle reading notes' }).click()
  }
  await page.getByRole('button', { name: 'Toggle reading notes' }).click()
  await page.getByLabel('Your thought').fill('A thought in the margins.')
  await page.getByRole('button', { name: 'Save marginalia' }).click()
  await expect(page.getByText('A thought in the margins.', { exact: true })).toBeVisible()
  for (let index = 0; index < 5; index++) await page.getByRole('button', { name: 'Increase text size' }).click()
  await expect(page.getByRole('button', { name: 'Increase text size' })).toBeDisabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a pending or failed progress save never mounts a sheet or changes the page', async ({ page }) => {
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: { user, accessToken: 'test' } }))
  await page.route('**/api/books/1', route => route.fulfill({ json: book }))
  await page.route('**/api/books/1/read', route => route.fulfill({ body: sampleText, contentType: 'text/plain' }))
  await page.route('**/api/me/shelf', route => route.fulfill({ json: [] }))
  await page.route('**/api/me/highlights?**', route => route.fulfill({ json: [] }))
  await page.route('**/api/me/notes', route => route.fulfill({ json: [] }))
  let pending
  await page.route('**/api/me/shelf/1', route => { pending = route })
  await page.goto('/read/1')
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await expect.poll(() => !!pending).toBe(true)
  await expect(position(page, 1)).toBeVisible()
  await expect(page.locator('.reader-turn-sheet')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Next page', exact: true })).toBeDisabled()
  await pending.fulfill({ status: 503, json: { message: 'Progress not saved.' } })
  await expect(page.locator('.reader-save-error')).toContainText('Progress not saved.')
  await expect(position(page, 1)).toBeVisible()
  await expect(page.locator('.reader-turn-sheet')).toHaveCount(0)
  pending = null
  await drag(page, -220)
  await expect.poll(() => !!pending).toBe(true)
  await expect(page.locator('.reader-turn-sheet')).toHaveCount(0)
  await pending.fulfill({ status: 204 })
  await expect(page.locator('.reader-turn-sheet')).toBeVisible()
  await expect(position(page, 2)).toBeVisible()
})

test('odd final spread has a blank leaf and only the first leaf has a drop cap', async ({ page }) => {
  const text = `${sampleText}\n\n${pages[0]}`
  const total = paginateText(text).length
  expect(total % 2).toBe(1)
  await page.route('**/api/free-books/84/read', route => route.fulfill({ json: { book: { id: 84, title: 'Three leaves', author: 'Author' }, text } }))
  await page.goto('/read/gutenberg-84')
  await expect(page.locator('.reader-spread .is-opening')).toHaveCount(1)
  for (let number = 2; number <= total; number++) {
    await page.getByRole('button', { name: 'Next page', exact: true }).click()
    await expect(position(page, number, total)).toBeVisible()
  }
  await expect(page.locator('.reader-spread .reader-blank')).toContainText('This page intentionally left blank')
  await expect(page.locator('.reader-spread .is-opening')).toHaveCount(0)
  await expect(page.locator('.reading-copy')).toBeVisible()
})

test('capture desktop and tablet reference spreads', async ({ page }) => {
  await open(page)
  for (const width of [1440, 768]) {
    await page.setViewportSize({ width, height: 1100 })
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `artifacts/reader-book-${width}.png`, fullPage: true, animations: 'disabled' })
  }
})

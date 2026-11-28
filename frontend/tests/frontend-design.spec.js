import { test, expect } from '@playwright/test'

const longText = 'AnUnusuallyLongUnbrokenBookTitle'.repeat(5)
const book = { bookId: 41, title: longText, author: longText, description: 'A quiet story about friendship and a garden.', genreName: 'Classics', isFree: true, canRead: true }
const user = { id: 'design-reader', displayName: 'AReaderWithAnUnusuallyLongDisplayName'.repeat(2), email: 'reader@example.invalid', roles: ['User'], readingGoal: 12, spoilerShield: true, needsOnboarding: false }

async function setup(page, signedIn = true) {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error' && /same key|does not recognize|Invalid DOM/.test(message.text())) errors.push(message.text()) })
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname
    const responses = {
      '/api/me/stats': { saved: 1, reading: 1, finished: 0, pagesRead: 1, finishedThisYear: 0 },
      '/api/me/shelf': [{ book, status: 'reading', currentPage: 1, totalPages: 10 }],
      '/api/me/notes': [{ id: 1, bookId: 41, bookTitle: longText, body: longText, page: 1, state: 'open' }],
      '/api/me/journals': [{ id: 1, createdAt: '2026-10-01T12:00:00Z', extractedMood: 'comfort', content: longText }],
      '/api/books': { items: [book], totalPages: 1 },
      '/api/books/41': book,
      '/api/recommendations/for-you': { items: [book], basis: 'Based on your reading interests.' },
      '/api/recommendations/structure': { items: [], totalPages: 0 },
      '/api/genres': [{ genreId: 1, name: 'Classics', description: longText }],
      '/api/free-books': { items: [{ ...book, id: 41, sourceUrl: 'https://example.invalid/book' }], page: 1, hasNext: false, totalItems: 1 },
      '/api/free-books/moods': [{ id: 'comfort', label: 'Comfort', description: 'Gentle stories.' }],
    }
    if (path === '/api/auth/refresh') return route.fulfill(signedIn ? { json: { user, accessToken: 'fixture' } } : { status: 401, json: { message: 'Sign in.' } })
    return route.fulfill(path in responses ? { json: responses[path] } : { status: 503, json: { message: 'Service unavailable. Please try again.' } })
  })
  return errors
}

test('mobile navigation contains focus, closes with Escape, and restores the trigger', async ({ page }) => {
  await setup(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/dashboard')
  const trigger = page.getByRole('button', { name: 'Open navigation' })
  await expect(page.locator('#site-navigation')).toHaveAttribute('inert', '')
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Navigation', exact: true })
  const close = dialog.getByRole('button', { name: 'Close navigation menu' })
  await expect(close).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(dialog.locator('a').last()).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(close).toBeFocused()
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
  await trigger.click()
  await dialog.getByRole('link', { name: 'Genre hubs', exact: true }).click()
  await expect(page).toHaveURL(/\/genres$/)
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
  await trigger.click()
  await page.setViewportSize({ width: 1440, height: 1000 })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible()
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
})

test('reader routes fit long content at phone, tablet and desktop widths in both themes', async ({ page }) => {
  test.setTimeout(120000)
  const errors = await setup(page)
  for (const route of ['/', '/dashboard', '/shelf', '/free-books', '/genres', '/genres/1', '/for-you', '/books/41', '/mood', '/detective', '/structure', '/capsules', '/profile']) {
    await page.goto(route)
    await expect(page.locator('main h1').first(), route).toBeVisible()
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 })
      for (const mode of ['dark', 'light']) {
        await page.getByRole('button', { name: `Switch to ${mode} mode` }).click()
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), `${route}, ${width}px, ${mode}`).toBeLessThanOrEqual(width)
      }
    }
  }
  expect(errors).toEqual([])
})

test('guest forms, unavailable services and missing pages fit a narrow phone', async ({ page }) => {
  const errors = await setup(page, false)
  await page.setViewportSize({ width: 320, height: 740 })
  for (const route of ['/login', '/register', '/forgot-password', '/reset-password', '/admin/login', '/admin/register', '/onboarding', '/books/missing', '/does-not-exist']) {
    await page.goto(route)
    await expect(page.locator('main')).toBeVisible()
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), route).toBeLessThanOrEqual(320)
  }
  expect(errors).toEqual([])
})

test('registration and profile constraints reach the native form controls', async ({ page }) => {
  await setup(page)
  await page.goto('/register')
  await expect(page.getByLabel('Display name')).toHaveAttribute('maxlength', '80')
  await expect(page.getByLabel(/^Password/)).toHaveAttribute('minlength', '12')
  await expect(page.getByLabel(/^Password/)).toHaveAttribute('maxlength', '128')
  await page.goto('/profile')
  const goal = page.getByLabel('Annual reading goal')
  await expect(goal).toHaveAttribute('min', '1')
  await expect(goal).toHaveAttribute('max', '1000')
  await goal.fill('0')
  expect(await goal.evaluate(input => input.validity.rangeUnderflow)).toBe(true)
})

test('AI forms retain drafts on failure and show returned evidence on retry', async ({ page }) => {
  const errors = await setup(page)
  for (const [path, label, limit, endpoint, submit] of [
    ['/detective', 'What do you remember?', '2000', 'detective', 'Find my book'],
    ['/mood', 'Your mood journal', '5000', 'mood-recommend', 'Find a story for this feeling'],
  ]) {
    await page.goto(path)
    const input = page.getByLabel(label)
    await expect(input).toHaveAttribute('maxlength', limit)
    await input.fill('A garden brings old friends together for a comforting adventure.')
    await page.getByRole('button', { name: submit, exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Service unavailable')
    await expect(input).toHaveValue(/A garden brings/)
    await page.route(`**/api/ai/${endpoint}`, route => route.fulfill({ json: {
      desiredExperience: 'comfort', inferredExperience: false, saved: false,
      status: 'matched', message: 'Compare this possible match.',
      items: [{ book, relevance: 'Possible match', reasons: ['Matches the indexed garden passage.'], evidence: { text: 'The friends met in the garden.', sourceType: 'summary', limitation: 'Based on the available description.' }, readPath: '/read/41' }],
    } }))
    await page.getByRole('button', { name: submit, exact: true }).click()
    await expect(page.locator('.discovery-results')).toContainText('Matches the indexed garden passage.')
  }
  expect(errors).toEqual([])
})

test('dark dashboard surfaces retain readable contrast and review screenshots', async ({ page }) => {
  await setup(page)
  await page.goto('/dashboard')
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  const ratio = await page.locator('.shelf-stats strong').first().evaluate(node => {
    const luminance = color => {
      const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number).map(value => {
        value /= 255
        return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
      })
      return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722
    }
    const foreground = luminance(getComputedStyle(node).color)
    const background = luminance(getComputedStyle(node.closest('.shelf-stats')).backgroundColor)
    return (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05)
  })
  expect(ratio).toBeGreaterThanOrEqual(4.5)
  await page.screenshot({ path: '../artifacts/frontend-review/dashboard-dark-desktop.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '../artifacts/frontend-review/dashboard-dark-mobile.png', fullPage: true })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.screenshot({ path: '../artifacts/frontend-review/navigation-mobile.png', animations: 'disabled' })
})

test('site dark mode leaves each reader note theme consistent with its paper', async ({ page }) => {
  await setup(page, false)
  await page.goto('/')
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  await page.evaluate(() => localStorage.setItem('folio-library-v1', JSON.stringify({
    shelf: {}, documents: {}, shield: true, goal: 12,
    notes: [{ id: 'theme-note', bookId: 'folio-sample', page: 1, body: 'A thought about the opening page.' }],
  })))
  await page.getByRole('link', { name: 'Read a free story', exact: true }).click()
  await page.getByRole('button', { name: 'Toggle reading notes' }).click()
  const note = page.locator('.reader-notes .note-card').first()
  await expect(note).toBeVisible()
  for (const theme of ['paper', 'white', 'night']) {
    await page.getByLabel('Reader theme').selectOption(theme)
    expect(await note.evaluate(node => getComputedStyle(node).backgroundColor)).toBe(
      await page.locator('.reader-leaf').first().evaluate(node => getComputedStyle(node).backgroundColor),
    )
  }
})

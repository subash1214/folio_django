import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ status: 503, json: { message: 'Online library and account services are not connected yet.' } }))
})

test('new entry point exposes dashboard, account routes, and a labeled searchable preview', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  await expect(page.getByText('You’re exploring a preview catalog.', { exact: false })).toBeVisible()
  await page.getByLabel('Search title or author').fill('Library')
  await expect(page.locator('#catalog .book-title')).toHaveCount(1)
  await expect(page.locator('#catalog .book-title')).toHaveText('The Library at the End of the Lane')
  await page.getByRole('link', { name: 'My dashboard', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your next chapter, all in one place.' })).toBeVisible()
  await page.getByRole('link', { name: 'Create an account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your next chapter starts here.' })).toBeVisible()
  await expect(page.getByLabel('Display name')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Email address')).toBeVisible()
  expect(errors).toEqual([])
})

test('unconfigured account service returns an honest error without inventing a session', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email address').fill('reader@example.com')
  await page.getByLabel(/^Password/).fill('Example-password1!')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('not connected yet')
  await expect(page).toHaveURL(/\/login$/)
})

test('sample reading preserves progress and leaves prior browser data intact', async ({ page }) => {
  await page.goto('/dashboard')
  await page.evaluate(() => localStorage.setItem('folio-library-v1', JSON.stringify({ shelf: { prior: { book: { bookId: 'prior', title: 'Prior book' }, page: 3 } }, documents: {}, notes: [], shield: true, goal: 12 })))
  await page.goto('/read/sample')
  await expect(page.getByText('Page 1 of 2', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Next page', exact: true }).click()
  await page.reload()
  await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('folio-library-v1')).shelf.prior.page)).toBe(3)
})

test('signed-in dashboard uses API statistics and logout clears the account', async ({ page }) => {
  const user = { id: 'reader-a', displayName: 'Sam', email: 'sam@example.com', roles: ['User'], readingGoal: 12, spoilerShield: true }
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: { accessToken: 'test-token', user } }))
  await page.route('**/api/me/stats', route => route.fulfill({ json: { saved: 8, reading: 2, finished: 6, pagesRead: 240, finishedThisYear: 6 } }))
  await page.route('**/api/me/shelf', route => route.fulfill({ json: [] }))
  await page.route('**/api/auth/logout', route => route.fulfill({ status: 204 }))
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { name: 'Sam’s reading life.' })).toBeVisible()
  await expect(page.locator('.shelf-stats')).toContainText('240')
  await page.goto('/profile')
  await expect(page.getByLabel('Display name')).toHaveValue('Sam')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.getByRole('link', { name: 'My dashboard', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your next chapter, all in one place.' })).toBeVisible()
})

test('new dashboard and account layouts fit small screens', async ({ page }) => {
  for (const route of ['/', '/dashboard', '/register', '/books/demo-4']) {
    await page.goto(route)
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${route} at ${width}px`).toBe(true)
    }
  }
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/dashboard')
  await page.screenshot({ path: 'test-results/new-dashboard.png', fullPage: true })
})

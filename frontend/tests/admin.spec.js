import { test, expect } from '@playwright/test'

const admin = { id: 'admin-a', displayName: 'Librarian', email: 'admin@example.invalid', roles: ['Admin', 'User'], needsOnboarding: true, readingGoal: 12, spoilerShield: true }
const reader = { ...admin, id: 'reader-a', displayName: 'Reader', email: 'reader@example.invalid', roles: ['User'] }
const overview = { totalUsers: 14, newSignups7d: 2, newSignups30d: 5, activeUsers7d: 8, totalBooks: 30, activeBooks: 28, hiddenBooks: 2, freeReadingBooks: 6, pendingReviewFlags: 1, discoveryStaleBooks: 2, booksMissingReadingFile: 24, orphanedEmbeddings: 0, indexedBooks: 10, discoveryBooks: 20, discoveryVersion: 'version-1', aiConfigured: false, storageProvider: 'Local', topGenres: [{ name: 'Fantasy', count: 12 }], reviewsByStatus: [{ name: 'Visible', count: 4 }], services: { openAi: false, discovery: true, smtp: false, storage: true } }

async function mock(page, session = admin) {
  let current = session
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/auth/refresh') return route.fulfill(current ? { json: { accessToken: 'test', user: current } } : { status: 401, json: { message: 'Sign in.' } })
    if (path === '/api/auth/login') { current = route.request().postDataJSON().email.startsWith('reader') ? reader : admin; return route.fulfill({ json: { accessToken: 'test', user: current } }) }
    if (path === '/api/auth/logout') { current = null; return route.fulfill({ status: 204 }) }
    if (path === '/api/admin/overview') return route.fulfill({ json: overview })
    if (path === '/api/admin/users') return route.fulfill({ json: { items: [{ ...reader, createdAt: '2026-09-20T00:00:00Z', lockoutEnd: null, reviews: 2, progress: 3 }], page: 1, totalPages: 1 } })
    if (path === '/api/admin/audit') return route.fulfill({ json: { items: [{ id: 1, actorEmail: admin.email, action: 'book.update', targetType: 'book', targetId: '1', summary: 'Updated catalog book.', createdAt: '2026-09-20T00:00:00Z', details: '{}' }], page: 1, totalPages: 1 } })
    if (path === '/api/admin/reviews') return route.fulfill({ json: [{ id: 1, bookTitle: 'A library story', comment: 'Review awaiting moderation.', rating: 3, moderationStatus: 'Visible', flags: [{ id: 1, reason: 'Unmarked spoiler', createdAt: '2026-09-20T00:00:00Z' }] }] })
    if (path === '/api/status') return route.fulfill({ json: { databaseReady: true, discoveryBooks: 20 } })
    if (path === '/api/ai/index-status') return route.fulfill({ json: { ready: true, works: 20, chunks: 80, version: 'version-1', job: { status: 'completed' } } })
    if (path === '/api/books/manage') return route.fulfill({ json: { items: [], totalPages: 0 } })
    return route.fulfill({ json: {} })
  })
}

test('administrator login uses shared auth and bypasses reader onboarding', async ({ page }) => {
  await mock(page, null)
  await page.goto('/admin/users')
  await expect(page).toHaveURL(/\/admin\/login$/)
  await page.getByLabel('Email address').fill(admin.email)
  await page.getByLabel(/^Password/).fill('Example-password1!')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/admin$/)
  await expect(page.getByRole('heading', { name: 'Library overview' })).toBeVisible()
  await page.goto('/admin/login')
  await expect(page).toHaveURL(/\/admin$/)
})

test('reader login revokes the refresh family and stays on administrator login', async ({ page }) => {
  await mock(page, null)
  await page.goto('/admin/login')
  await page.getByLabel('Email address').fill(reader.email)
  await page.getByLabel(/^Password/).fill('Example-password1!')
  const logout = page.waitForRequest('**/api/auth/logout')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await logout
  await expect(page.getByRole('alert')).toHaveText('This sign-in is for administrators.')
  await expect(page).toHaveURL(/\/admin\/login$/)
  await expect(page.getByRole('navigation', { name: 'Administration', exact: true })).toHaveCount(0)
})

test('reader receives a 403 surface without an onboarding redirect', async ({ page }) => {
  await mock(page, reader)
  await page.goto('/admin/users')
  await expect(page.getByRole('heading', { name: '403 · Administrator access required' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Administration', exact: true })).toHaveCount(0)
})

test('lockout wording is preserved', async ({ page }) => {
  await mock(page, null)
  const message = 'Email or password is incorrect, or the account is temporarily locked.'
  await page.route('**/api/auth/login', route => route.fulfill({ status: 401, json: { message } }))
  await page.goto('/admin/login')
  await page.getByLabel('Email address').fill(admin.email)
  await page.getByLabel(/^Password/).fill('Wrong-password1!')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(message)
})

test('administrator can open registration directly from Users', async ({ page }) => {
  await mock(page)
  await page.goto('/admin/users')
  await page.getByRole('link', { name: 'Create administrator account', exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/register$/)
  await expect(page.getByLabel('Invitation code')).toHaveCount(0)
})

test('users load, search on the server, and require confirmation', async ({ page }) => {
  await mock(page)
  await page.goto('/admin/users')
  await expect(page.getByRole('table', { name: 'Users', exact: true })).toContainText(reader.email)
  const search = page.waitForRequest(request => request.url().includes('/admin/users?') && new URL(request.url()).searchParams.get('search') === 'Reader')
  await page.getByLabel('Search users').fill('Reader'); await search
  await page.getByRole('button', { name: 'Make Admin' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Grant administrator access')
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('moderation requires a reason and refreshes the queue', async ({ page }) => {
  await mock(page)
  await page.goto('/admin/moderation')
  await page.getByRole('button', { name: 'Moderate review' }).click()
  await page.getByRole('combobox', { name: 'Visibility' }).click()
  await page.getByRole('option', { name: 'Removed', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('A reason is required')
  await page.getByLabel('Moderation reason').fill('Unmarked ending spoilers')
  await page.route('**/api/admin/reviews/1', route => route.fulfill({ status: 204 }))
  await page.route('**/api/admin/reviews?*', route => route.fulfill({ json: [] }))
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.getByText('No pending flags.')).toBeVisible()
})

test('system shows configuration and a filterable read-only audit trail', async ({ page }) => {
  await mock(page)
  await page.goto('/admin/system')
  await expect(page.getByRole('table', { name: 'Administrator audit trail' })).toContainText('book.update')
  await expect(page.getByRole('table', { name: 'Administrator audit trail' }).getByRole('button')).toHaveCount(0)
  await expect(page.getByText('SMTP', { exact: true })).toBeVisible()
  const filter = page.waitForRequest(request => request.url().includes('/admin/audit?') && new URL(request.url()).searchParams.get('action') === 'book.update')
  await page.getByLabel('Action', { exact: true }).fill('book.update'); await filter
})

test('cancel stops index monitoring without claiming the server job was cancelled', async ({ page }) => {
  await mock(page)
  await page.route('**/api/ai/reindex', route => route.fulfill({ status: 202, json: {} }))
  await page.goto('/admin/system')
  await page.getByRole('button', { name: 'Update catalog index' }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await page.getByRole('button', { name: 'Cancel monitoring' }).click()
  await expect(page.getByRole('alert')).toContainText('Monitoring stopped. The server build may continue')
})

test('every admin deep link fits phone, tablet and desktop widths in both themes', async ({ page }) => {
  test.setTimeout(60000)
  await mock(page)
  await page.setViewportSize({ width: 390, height: 844 })
  for (const path of ['/admin', '/admin/books', '/admin/moderation', '/admin/users', '/admin/system']) {
    await page.goto(path)
    await expect(page.getByRole('navigation', { name: 'Administration', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 1000 })
      for (const mode of ['dark', 'light']) {
        await page.getByRole('button', { name: `Switch to ${mode} mode` }).click()
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${path} ${width}px ${mode}`).toBe(true)
      }
    }
  }
})

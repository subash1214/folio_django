import { test, expect } from '@playwright/test'

const user = { id: 'onboarding-reader', displayName: 'Reader', roles: ['User'], needsOnboarding: true }
const options = { genres: [{ genreId: 3, name: 'Sci-Fi' }], authors: ['Andy Weir'], books: [{ bookId: 4, title: 'Project Hail Mary', author: 'Andy Weir' }] }

async function setup(page, failSave = false) {
  let preferences = { genreIds: [], authors: [], bookIds: [], completed: false }
  let current = { ...user }
  await page.route('**/api/**', route => route.fulfill({ json: [] }))
  await page.route('**/api/auth/refresh', route => route.fulfill({ json: { user: current, accessToken: 'test-token' } }))
  await page.route('**/api/auth/me', route => route.fulfill({ json: current }))
  await page.route('**/api/me/preferences/options?**', route => route.fulfill({ json: options }))
  await page.route('**/api/me/preferences', route => {
    if (route.request().method() === 'PUT') {
      if (failSave) return route.fulfill({ status: 503, json: { message: 'Preferences could not be saved. Please retry.' } })
      preferences = { ...route.request().postDataJSON(), completed: true }
      current = { ...current, needsOnboarding: false }
      return route.fulfill({ status: 204 })
    }
    return route.fulfill({ json: preferences })
  })
  await page.route('**/api/recommendations/for-you?readableOnly=true', route => route.fulfill({ json: { basis: 'Based on your chosen interests.', items: [] } }))
  return () => preferences
}

test('new session completes three steps and persists choices after refresh', async ({ page }) => {
  const saved = await setup(page)
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/onboarding$/)
  await page.getByRole('button', { name: 'Sci-Fi', exact: true }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('combobox', { name: 'Preferred authors' }).fill('Andy')
  await page.getByRole('option', { name: 'Andy Weir' }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('button', { name: /Project Hail Mary/ }).click()
  await page.getByRole('button', { name: 'Save and find books' }).click()
  await expect(page).toHaveURL(/\/for-you$/)
  expect(saved()).toEqual({ genreIds: [3], authors: ['Andy Weir'], bookIds: [4], completed: true })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Books for you.' })).toBeVisible()
  await page.getByRole('link', { name: 'Edit reading interests' }).click()
  await expect(page.getByRole('button', { name: 'Sci-Fi', exact: true })).toHaveAttribute('aria-pressed', 'true')
})

test('skipping records an empty choice and never traps the user in onboarding', async ({ page }) => {
  const saved = await setup(page)
  await page.goto('/onboarding')
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await expect(page).toHaveURL(/\/for-you$/)
  expect(saved()).toEqual({ genreIds: [], authors: [], bookIds: [], completed: true })
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/dashboard$/)
})

test('failed saves remain visible and onboarding fits mobile screens', async ({ page }) => {
  await setup(page, true)
  await page.goto('/onboarding')
  await page.getByRole('button', { name: 'Skip for now' }).click()
  await expect(page.getByRole('alert')).toContainText('could not be saved')
  await expect(page).toHaveURL(/\/onboarding$/)
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    for (let step = 0; step < 3; step++) {
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      if (step < 2) await page.getByRole('button', { name: 'Continue', exact: true }).click()
    }
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await page.getByRole('button', { name: 'Back', exact: true }).click()
  }
})

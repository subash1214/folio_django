import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/auth/refresh', route => route.fulfill({ status: 401, json: {} }))
})

test('admin login links to registration without an invitation field', async ({ page }) => {
  await page.goto('/admin/login')
  await page.getByRole('link', { name: 'Create an administrator account', exact: true }).click()
  await expect(page).toHaveURL(/\/admin\/register$/)
  await expect(page.getByRole('heading', { name: 'Create an administrator account' })).toBeVisible()
  await expect(page.getByLabel('Invitation code')).toHaveCount(0)
})

test('administrator validates passwords and registers without an invitation', async ({ page }) => {
  let calls = 0
  await page.route('**/api/auth/admin-register', route => {
    calls++
    expect(route.request().postDataJSON()).toEqual({ email: 'new-admin@example.invalid', displayName: 'New librarian', password: 'NewPassword123!' })
    return route.fulfill({ json: { message: 'Administrator account created. You can now sign in.' } })
  })
  await page.goto('/admin/register')
  await page.getByLabel('Email address').fill('new-admin@example.invalid')
  await page.getByLabel('Display name').fill('New librarian')
  await page.getByLabel(/^Password/).fill('NewPassword123!')
  await page.getByLabel('Confirm password').fill('DifferentPassword123!')
  await page.getByRole('button', { name: 'Create administrator account', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Passwords do not match.')
  expect(calls).toBe(0)
  await page.getByLabel('Confirm password').fill('NewPassword123!')
  await page.getByRole('button', { name: 'Create administrator account', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Administrator account created')
  await expect(page).toHaveURL(/\/admin\/register$/)
  expect(calls).toBe(1)
  await page.getByRole('link', { name: 'Back to administrator sign in' }).click()
  await expect(page).toHaveURL(/\/admin\/login$/)
})

test('existing accounts display an actionable error and allow another attempt', async ({ page }) => {
  await page.route('**/api/auth/admin-register', route => route.fulfill({ status: 409, json: { message: 'This email already has an account. Sign in, or ask an administrator to update its access in Users.' } }))
  await page.goto('/admin/register')
  await page.getByLabel('Email address').fill('existing@example.invalid')
  await page.getByLabel('Display name').fill('New librarian')
  await page.getByLabel(/^Password/).fill('NewPassword123!')
  await page.getByLabel('Confirm password').fill('NewPassword123!')
  await page.getByRole('button', { name: 'Create administrator account', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('This email already has an account.')
  await expect(page.getByRole('button', { name: 'Create administrator account', exact: true })).toBeEnabled()
})

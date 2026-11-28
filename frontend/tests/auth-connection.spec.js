import { test, expect } from '@playwright/test'

test('login explains a lost connection and lets the reader retry', async ({ page }) => {
  await page.route('**/api/auth/refresh', route => route.fulfill({ status: 401, body: '{}' }))
  let attempts = 0
  await page.route('**/api/auth/login', route => {
    attempts++
    return attempts === 1 ? route.abort('connectionrefused') : route.fulfill({
      status: 401, contentType: 'application/json',
      body: JSON.stringify({ message: 'Email or password is incorrect, or the account is temporarily locked.' }),
    })
  })
  await page.goto('/login')
  await page.getByLabel('Email address').fill('connection-check@example.invalid')
  await page.getByLabel(/^Password/).fill('ExamplePassword!12')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Unable to connect to Folio. Please check your connection and try again.')
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Email or password is incorrect')
  expect(attempts).toBe(2)
})

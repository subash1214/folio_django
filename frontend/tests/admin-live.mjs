import { chromium, expect } from '@playwright/test'

// Invoked against the disposable migrated database by Folio.LiveChecks. No route mocks.
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${process.env.FOLIO_TEST_ORIGIN}/admin/login`)
  await page.getByLabel('Email address').fill(process.env.FOLIO_TEST_EMAIL)
  await page.getByLabel(/^Password/).fill(process.env.FOLIO_TEST_PASSWORD)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Library overview' })).toBeVisible()
  for (const [section, heading] of [['Books', 'Care for the collection.'], ['Moderation', 'Review moderation'], ['Users', 'Readers and administrators'], ['System', 'System and audit trail']]) {
    await page.getByRole('navigation', { name: 'Administration', exact: true }).getByRole('link', { name: section, exact: true }).click()
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible()
  }
  await expect(page.getByRole('table', { name: 'Administrator audit trail' })).toContainText('user.role.grant')
  await page.goto(`${process.env.FOLIO_TEST_ORIGIN}/admin/users`)
  await page.getByRole('link', { name: 'Create administrator account', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Create an administrator account' })).toBeVisible()
  const registrationContext = await browser.newContext()
  try {
    const registrationPage = await registrationContext.newPage()
    await registrationPage.goto(`${process.env.FOLIO_TEST_ORIGIN}/admin/register`)
    await expect(registrationPage.getByLabel('Invitation code')).toHaveCount(0)
    await registrationPage.getByLabel('Email address').fill('browser-admin@example.invalid')
    await registrationPage.getByLabel('Display name').fill('New librarian')
    await registrationPage.getByLabel(/^Password/).fill(process.env.FOLIO_TEST_PASSWORD)
    await registrationPage.getByLabel('Confirm password').fill(process.env.FOLIO_TEST_PASSWORD)
    await registrationPage.getByRole('button', { name: 'Create administrator account', exact: true }).click()
    await expect(registrationPage.getByRole('alert')).toContainText('Administrator account created')
    await registrationPage.getByRole('link', { name: 'Back to administrator sign in' }).click()
    await registrationPage.getByLabel('Email address').fill('browser-admin@example.invalid')
    await registrationPage.getByLabel(/^Password/).fill(process.env.FOLIO_TEST_PASSWORD)
    await registrationPage.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(registrationPage.getByRole('heading', { name: 'Library overview' })).toBeVisible()
    await registrationPage.reload()
    await expect(registrationPage.getByRole('heading', { name: 'Library overview' })).toBeVisible()
    console.log('PASS: direct admin registration, login, and session refresh in Chrome')
  } finally { await registrationContext.close() }
  expect(errors).toEqual([])
  console.log('PASS: Live bootstrap admin login, every section, and persisted audit trail')
} finally { await browser.close() }

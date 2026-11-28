import { chromium, expect } from '@playwright/test'

// Opt-in: dotnet run --project tests/Folio.LiveChecks -- --auth-login
// Requires the HTTPS API profile and Vite on port 5173. The runner removes its account.
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  for (const origin of ['http://127.0.0.1:5173', 'http://localhost:5169', 'https://localhost:7201']) {
    const context = await browser.newContext({ ignoreHTTPSErrors: origin.startsWith('https:') })
    try {
      const page = await context.newPage()
      const failures = []
      page.on('requestfailed', request => {
        if (request.url().includes('/api/auth/')) failures.push(request.failure().errorText)
      })
      await page.goto(`${origin}/login`)
      await page.getByLabel('Email address').fill(process.env.FOLIO_TEST_EMAIL)
      await page.getByLabel(/^Password/).fill(process.env.FOLIO_TEST_PASSWORD)
      const loginResponse = page.waitForResponse(`${origin}/api/auth/login`)
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      expect((await loginResponse).status()).toBe(200)
      await expect(page).toHaveURL(`${origin}/onboarding`)
      const refreshResponse = page.waitForResponse(`${origin}/api/auth/refresh`)
      await page.reload()
      expect((await refreshResponse).status()).toBe(200)
      await expect(page).toHaveURL(`${origin}/onboarding`)
      expect(failures).toEqual([])
      console.log(`PASS: login and persisted session at ${origin}`)
    } finally { await context.close() }
  }
} finally { await browser.close() }

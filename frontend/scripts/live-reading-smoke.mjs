import { chromium } from '@playwright/test'

// Run after starting the frontend on 5173 and the API. Uses real public sources.
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('http://127.0.0.1:5173/free-books')
  await page.locator('.free-book-card').first().waitFor({ timeout: 45000 })
  await page.screenshot({ path: '../artifacts/free-library.png', fullPage: false })
  await page.goto('http://127.0.0.1:5173/read/gutenberg-1342')
  await page.locator('.reading-copy').waitFor({ timeout: 45000 })
  await page.getByLabel('Word to look up').fill('wonder')
  await page.getByRole('button', { name: 'Look up word' }).click()
  await page.locator('.word-definition').waitFor({ timeout: 35000 })
  await page.locator('.word-definition').scrollIntoViewIfNeeded()
  await page.screenshot({ path: '../artifacts/reader-definition.png', fullPage: false })
  if (errors.length) throw new Error(errors.join('\n'))
  console.log('PASS: Live free library, full-text reader, and dictionary render without browser exceptions.')
} finally { await browser.close() }

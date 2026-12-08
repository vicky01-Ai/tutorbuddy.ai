import { test, expect } from '@playwright/test'

test.describe('UI Theme, Mobile Viewports & Console Quality Audits', () => {
  test('Defaults to light mode even when browser/OS prefers dark color scheme', async ({ browser }) => {
    const darkOsContext = await browser.newContext({ colorScheme: 'dark' })
    const darkOsPage = await darkOsContext.newPage()
    await darkOsPage.goto('/')
    await darkOsPage.waitForLoadState('networkidle')
    await expect(darkOsPage.locator('html')).toHaveAttribute('data-theme', 'light')
    await darkOsContext.close()
  })

  test('Theme toggle applies dark theme class and data-theme attribute', async ({ page }) => {
    await page.goto('/')

    // Check default light theme
    const html = page.locator('html')
    await expect(html).toHaveAttribute('data-theme', 'light')

    // Find and click theme toggle if available
    const themeBtn = page.getByRole('button', { name: /toggle theme|dark mode|light mode/i })
    if (await themeBtn.isVisible()) {
      await themeBtn.click()
      await expect(html).toHaveAttribute('data-theme', 'dark')
    }
  })

  test('Public routes render with 0 console errors', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text())
      }
    })

    const routes = ['/', '/login', '/signup', '/forgot-password']
    for (const route of routes) {
      consoleErrors.length = 0
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      expect(consoleErrors, `Expected 0 console errors on ${route}`).toHaveLength(0)
    }
  })

  test('Mobile viewport (390x844) renders without horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })

    const routes = ['/', '/login', '/signup', '/forgot-password']
    for (const route of routes) {
      await page.goto(route)
      await page.waitForLoadState('networkidle')

      // Verify no horizontal overflow beyond viewport
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
      const clientWidth = await page.evaluate(() => document.documentElement.clientWidth)
      expect(scrollWidth, `Page ${route} has horizontal scroll: ${scrollWidth} > ${clientWidth}`).toBeLessThanOrEqual(clientWidth + 2)
    }
  })

  test('Signup form displays Zod validation errors on invalid inputs', async ({ page }) => {
    await page.goto('/signup')

    await page.getByLabel('Display Name').fill('A')
    await page.getByLabel('Email Address').fill('invalid-email@domain.com')
    await page.getByLabel('Password', { exact: true }).fill('short')
    await page.getByLabel('Confirm Password').fill('short')

    await page.getByRole('button', { name: /create account/i }).click()

    // Expect Zod validation error for short display name
    await expect(page.getByText(/display name must be at least 2 characters/i)).toBeVisible()
  })

  test('Signup form catches password mismatch', async ({ page }) => {
    await page.goto('/signup')

    await page.getByLabel('Display Name').fill('Alex Student')
    await page.getByLabel('Email Address').fill('alex@test.com')
    await page.getByLabel('Password', { exact: true }).fill('StrongPass123!')
    await page.getByLabel('Confirm Password').fill('DifferentPass123!')

    await page.getByRole('button', { name: /create account/i }).click()
    await expect(page.getByText(/passwords do not match/i)).toBeVisible()
  })

  test('Login form validates invalid email and password', async ({ page }) => {
    await page.goto('/login')

    await page.getByLabel('Email Address').fill('invalid@notreal.com')
    await page.getByLabel('Password', { exact: true }).fill('WrongPass123!')

    await page.getByRole('button', { name: /log in/i }).click()
    await expect(page.getByText(/invalid email or password/i)).toBeVisible()
  })
})

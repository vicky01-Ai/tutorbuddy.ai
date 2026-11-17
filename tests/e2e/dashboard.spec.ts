import { test, expect } from '@playwright/test'

test.describe('Dashboard Security & Route Protection', () => {
  test('redirects unauthenticated user from /dashboard to /login', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/)
  })

  test('cannot bypass route protection with ?test_auth=true on /dashboard', async ({ page }) => {
    await page.goto('/dashboard?test_auth=true')
    await expect(page).toHaveURL(/\/login/)
  })
})

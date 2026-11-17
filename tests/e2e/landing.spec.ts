import { test, expect } from '@playwright/test'

test.describe('Landing Page Visual & Functional QA', () => {
  test('renders hero with headline and CTA buttons', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/TutorBuddy AI/i)

    const heading = page.getByRole('heading', {
      name: /The Intelligent AI Classroom for Your Study Materials/i,
    })
    await expect(heading).toBeVisible()

    const startFreeBtn = page.getByRole('link', { name: /Start Studying Free/i }).first()
    await expect(startFreeBtn).toBeVisible()
    await expect(startFreeBtn).toHaveAttribute('href', '/signup')
  })

  test('navigation links and CTAs link to correct pages', async ({ page }) => {
    await page.goto('/')

    const loginLinks = page.getByRole('link', { name: /^Login$/i })
    await expect(loginLinks.first()).toBeVisible()
    await expect(loginLinks.first()).toHaveAttribute('href', '/login')

    const startForFreeNav = page.getByRole('link', { name: /Start for Free/i })
    await expect(startForFreeNav.first()).toBeVisible()
    await expect(startForFreeNav.first()).toHaveAttribute('href', '/signup')
  })

  test('renders all 3 steps in How It Works section', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByText('How TutorBuddy Teaches You')).toBeVisible()
    await expect(page.getByText('Upload Anything')).toBeVisible()
    await expect(page.getByText('Ask & Understand')).toBeVisible()
    await expect(page.getByText('Practice & Retain')).toBeVisible()
  })

  test('renders pricing tier with $0 free plan', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Forever Free')).toBeVisible()
    await expect(page.getByText('50 AI tutoring queries every day')).toBeVisible()
  })

  test('mobile viewport renders responsive menu button', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto('/')

    const menuBtn = page.getByLabel('Toggle navigation menu')
    await expect(menuBtn).toBeVisible()

    // Click menu button to open mobile drawer
    await menuBtn.click()
    const mobileLogin = page.getByRole('link', { name: 'Login' }).first()
    await expect(mobileLogin).toBeVisible()
  })

  test('renders cleanly with prefers-reduced-motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')

    const heading = page.getByRole('heading', {
      name: /The Intelligent AI Classroom for Your Study Materials/i,
    })
    await expect(heading).toBeVisible()
  })
})

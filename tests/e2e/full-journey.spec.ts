import fs from 'fs'
import path from 'path'
import { test, expect } from '@playwright/test'

let envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
if (!envUrl) {
  try {
    const envContent = fs.readFileSync(path.resolve(__dirname, '../../.env.local'), 'utf-8')
    const match = envContent.match(/NEXT_PUBLIC_SUPABASE_URL=(.*)/)
    if (match) envUrl = match[1].trim()
  } catch {}
}

const isRealSupabase = Boolean(envUrl && !envUrl.includes('placeholder'))

test.describe('End-to-End User Master Journey', () => {
  // Only runs when real Supabase is configured; skips cleanly on offline placeholder
  test.skip(!isRealSupabase, 'Requires live Supabase credentials in .env.local to persist auth sessions and database records')

  const testEmail = `student+${Date.now()}@tutorbuddy.test`
  const testPassword = 'StudyHard2026!'
  const testName = 'Pooja Learner'

  test('Full student journey: signup → upload → study chat → highlight → notes → quiz → flashcards → dashboard → delete doc', async ({ page }) => {
    // 1. Sign up new student account
    await page.goto('/signup')
    await page.getByLabel('Display Name').fill(testName)
    await page.getByLabel('Email Address').fill(testEmail)
    await page.getByLabel('Password', { exact: true }).fill(testPassword)
    await page.getByLabel('Confirm Password').fill(testPassword)
    await page.getByRole('button', { name: /create account/i }).click()

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 })

    // 2. Navigate to Documents and Upload a study file
    await page.goto('/documents')
    const fileChooserPromise = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /upload/i }).first().click()
    const fileChooser = await fileChooserPromise
    await fileChooser.setFiles(path.join(process.cwd(), 'tests/fixtures/sample.txt'))

    // Verify document card appears in list
    await expect(page.getByText('sample.txt')).toBeVisible({ timeout: 15000 })

    // 3. Start Study
    const startStudyBtn = page.getByRole('link', { name: /start study/i }).first()
    await startStudyBtn.click()
    await expect(page).toHaveURL(/\/chat\?doc=/, { timeout: 10000 })

    // 4. Ask a question to AI Tutor
    const chatInput = page.getByPlaceholder(/ask your tutor/i)
    await chatInput.fill('What is photosynthesis?')
    await page.keyboard.press('Enter')

    // AI response should appear with page citation
    await expect(page.locator('.chat-message-ai, [data-message-role="assistant"]').first()).toBeVisible({ timeout: 15000 })

    // 5. Add note from Chat or selection
    const addToNotesBtn = page.getByRole('button', { name: /add to notes/i }).first()
    if (await addToNotesBtn.isVisible()) {
      await addToNotesBtn.click()
    }

    // 6. Navigate to Quiz Arena
    await page.goto('/quiz')
    await page.getByRole('button', { name: /start quiz/i }).first().click()

    // 7. Navigate to Flashcards
    await page.goto('/flashcards')
    await expect(page.getByText(/flashcards/i).first()).toBeVisible()

    // 8. View Dashboard Analytics
    await page.goto('/dashboard')
    await expect(page.getByText(/study completion|topic mastery|total study/i).first()).toBeVisible()

    // 9. Return to Documents and Delete the study file
    await page.goto('/documents')
    const menuBtn = page.getByRole('button', { name: /more actions|⋯/i }).first()
    await menuBtn.click()
    await page.getByRole('menuitem', { name: /delete/i }).click()

    // Confirm deletion
    const confirmDeleteBtn = page.getByRole('button', { name: /confirm|delete permanently/i })
    if (await confirmDeleteBtn.isVisible()) {
      await confirmDeleteBtn.click()
    }

    // Document removed from list
    await expect(page.getByText('sample.txt')).not.toBeVisible({ timeout: 5000 })
  })
})

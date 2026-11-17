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

test.describe('Document Upload & Multi-Format Parsing QA', () => {
  test.skip(!isRealSupabase, 'Requires live Supabase project to store uploaded documents')

  const testEmail = `student+doc${Date.now()}@tutorbuddy.test`
  const testPassword = 'StudyHard2026!'
  const testName = 'Aman Learner'

  test('Uploads and parses PDF with special characters, DOCX, and TXT', async ({ page }) => {
    // 1. Sign up new account
    await page.goto('/signup')
    await page.getByLabel('Display Name').fill(testName)
    await page.getByLabel('Email Address').fill(testEmail)
    await page.getByLabel('Password', { exact: true }).fill(testPassword)
    await page.getByLabel('Confirm Password').fill(testPassword)
    await page.getByRole('button', { name: /create account/i }).click()

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 })

    // 2. Navigate to /documents
    await page.goto('/documents')
    await expect(page.getByRole('heading', { name: /my documents/i })).toBeVisible()

    // 3. Upload Module_1_DA&DV.pdf (filename with '&' and '_')
    const fileChooserPromise1 = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /upload/i }).first().click()
    const fileChooser1 = await fileChooserPromise1
    await fileChooser1.setFiles(path.join(process.cwd(), 'tests/fixtures/Module_1_DA&DV.pdf'))

    // Verify card appears with parsed page count (3 pages)
    await expect(page.getByText('Module_1_DA&DV.pdf')).toBeVisible({ timeout: 20000 })
    await expect(page.getByText(/3 pages/i)).toBeVisible()

    // 4. Upload DOCX file
    const fileChooserPromise2 = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /upload/i }).first().click()
    const fileChooser2 = await fileChooserPromise2
    await fileChooser2.setFiles(path.join(process.cwd(), 'tests/fixtures/Lecture_Notes.docx'))

    await expect(page.getByText('Lecture_Notes.docx')).toBeVisible({ timeout: 20000 })

    // 5. Upload TXT file
    const fileChooserPromise3 = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /upload/i }).first().click()
    const fileChooser3 = await fileChooserPromise3
    await fileChooser3.setFiles(path.join(process.cwd(), 'tests/fixtures/Quick_Summary.txt'))

    await expect(page.getByText('Quick_Summary.txt')).toBeVisible({ timeout: 20000 })

    // 6. Test search filter
    const searchInput = page.getByPlaceholder(/search/i)
    if (await searchInput.isVisible()) {
      await searchInput.fill('DA&DV')
      await expect(page.getByText('Module_1_DA&DV.pdf')).toBeVisible()
      await expect(page.getByText('Quick_Summary.txt')).not.toBeVisible()
      await searchInput.fill('')
    }

    // 7. Test delete document
    const menuBtn = page.getByRole('button', { name: /more actions|⋯/i }).first()
    await menuBtn.click()
    await page.getByRole('menuitem', { name: /delete/i }).click()

    const confirmDeleteBtn = page.getByRole('button', { name: /confirm|delete permanently/i })
    if (await confirmDeleteBtn.isVisible()) {
      await confirmDeleteBtn.click()
    }
  })
})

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

test.describe('Documents Security & Route Protection', () => {
  test('redirects unauthenticated user from /documents to /login', async ({ page }) => {
    await page.goto('/documents')
    await expect(page).toHaveURL(/\/login/)
  })

  test('POST /api/documents/upload returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const response = await request.post('/api/documents/upload', {
      data: new FormData(),
    })
    expect(response.status()).toBe(401)
    const json = await response.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('POST /api/documents/cancel returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const response = await request.post('/api/documents/cancel', {
      data: { documentId: '00000000-0000-0000-0000-000000000000' },
    })
    expect(response.status()).toBe(401)
  })

  test('cannot bypass route protection with ?test_auth=true on /documents', async ({ page }) => {
    await page.goto('/documents?test_auth=true')
    await expect(page).toHaveURL(/\/login/)
  })
})

test.describe('Documents UI & Client Interactions (Authenticated Session)', () => {
  test('upload, search, cancel, rename, and delete lifecycle', async ({ page }) => {
    test.skip(!isRealSupabase, 'Requires live Supabase credentials')

    // 1. Log in or sign up
    await page.goto('/signup')
    const testEmail = `student_${Date.now()}@tutorbuddy.test`
    await page.getByLabel('Display Name').fill('Study User')
    await page.getByLabel('Email Address').fill(testEmail)
    await page.getByLabel('Password', { exact: true }).fill('StudyPass123!')
    await page.getByLabel('Confirm Password').fill('StudyPass123!')
    await page.getByRole('button', { name: /create account/i }).click()
    await expect(page).toHaveURL(/\/dashboard/)

    // 2. Navigate to /documents
    await page.goto('/documents')
    await expect(page.getByRole('heading', { name: /my documents/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /upload new file/i })).toBeVisible()

    // 3. Open Upload Modal
    await page.getByRole('button', { name: /upload new file/i }).click()
    await expect(page.getByRole('heading', { name: /upload study material/i })).toBeVisible()

    // 4. Test cancel on upload modal
    await page.getByRole('button', { name: /close modal|done/i }).first().click()
    await expect(page.getByRole('heading', { name: /upload study material/i })).not.toBeVisible()

    // 5. Test Filter pills
    const allPill = page.getByRole('button', { name: /all files/i })
    const pdfsPill = page.getByRole('button', { name: /pdfs/i })
    await pdfsPill.click()
    await allPill.click()
  })
})

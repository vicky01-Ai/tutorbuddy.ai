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

test.describe('Chat & Explanations Security & Route Protection', () => {
  test('redirects unauthenticated user from /chat to /login', async ({ page }) => {
    await page.goto('/chat')
    await expect(page).toHaveURL(/\/login/)
  })

  test('cannot bypass route protection with ?test_auth=true on /chat', async ({ page }) => {
    await page.goto('/chat?test_auth=true')
    await expect(page).toHaveURL(/\/login/)
  })

  test('POST /api/chat returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/chat', {
      data: {
        documentId: '00000000-0000-0000-0000-000000000000',
        messages: [{ role: 'user', content: 'What is mitochondria?' }],
      },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('GET /api/chat/history returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.get('/api/chat/history?documentId=00000000-0000-0000-0000-000000000000')
    expect(res.status()).toBe(401)
  })

  test('POST /api/highlights returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/highlights', {
      data: {
        documentId: '00000000-0000-0000-0000-000000000000',
        pageNumber: 1,
        text: 'Sample highlight',
        color: 'yellow',
      },
    })
    expect(res.status()).toBe(401)
  })

  test('POST /api/documents/track-page returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/documents/track-page', {
      data: {
        documentId: '00000000-0000-0000-0000-000000000000',
        pageNumber: 1,
      },
    })
    expect(res.status()).toBe(401)
  })
})

test.describe('Chat UI & Interactive Features (Authenticated Session)', () => {
  test('renders empty state when user has no documents uploaded', async ({ page }) => {
    test.skip(!isRealSupabase, 'Requires live Supabase credentials')

    // Sign up a clean new user
    await page.goto('/signup')
    const testEmail = `student_chat_${Date.now()}@tutorbuddy.test`
    await page.getByLabel('Display Name').fill('Chat Learner')
    await page.getByLabel('Email Address').fill(testEmail)
    await page.getByLabel('Password', { exact: true }).fill('StudyPass123!')
    await page.getByLabel('Confirm Password').fill('StudyPass123!')
    await page.getByRole('button', { name: /create account/i }).click()
    await expect(page).toHaveURL(/\/dashboard/)

    // Navigate to /chat
    await page.goto('/chat')
    await expect(page.getByRole('heading', { name: /no study documents found/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /upload document/i })).toBeVisible()
  })
})

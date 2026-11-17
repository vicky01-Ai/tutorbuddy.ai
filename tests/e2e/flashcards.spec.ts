import { test, expect } from '@playwright/test'

test.describe('Flashcards Security & Route Protection', () => {
  test('redirects unauthenticated user from /flashcards to /login', async ({ page }) => {
    await page.goto('/flashcards')
    await expect(page).toHaveURL(/\/login/)
  })

  test('cannot bypass route protection with ?test_auth=true on /flashcards', async ({ page }) => {
    await page.goto('/flashcards?test_auth=true')
    await expect(page).toHaveURL(/\/login/)
  })

  test('POST /api/flashcards/generate returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/flashcards/generate', {
      data: {
        documentId: '00000000-0000-0000-0000-000000000000',
        difficulty: 'medium',
        count: 10,
      },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('GET /api/flashcards/list returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.get('/api/flashcards/list?documentId=00000000-0000-0000-0000-000000000000')
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('POST /api/flashcards/rate returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/flashcards/rate', {
      data: {
        flashcardId: '00000000-0000-0000-0000-000000000000',
        rating: 'knew_it',
      },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })
})

import { test, expect } from '@playwright/test'


test.describe('Quiz Arena Security & Route Protection', () => {
  test('redirects unauthenticated user from /quiz to /login', async ({ page }) => {
    await page.goto('/quiz')
    await expect(page).toHaveURL(/\/login/)
  })

  test('cannot bypass route protection with ?test_auth=true on /quiz', async ({ page }) => {
    await page.goto('/quiz?test_auth=true')
    await expect(page).toHaveURL(/\/login/)
  })

  test('POST /api/quiz/generate returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/quiz/generate', {
      data: {
        documentId: '00000000-0000-0000-0000-000000000000',
        difficulty: 'medium',
        questionCount: 5,
      },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('POST /api/quiz/submit returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/quiz/submit', {
      data: {
        quizId: '00000000-0000-0000-0000-000000000000',
        documentId: '00000000-0000-0000-0000-000000000000',
        answers: [],
      },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('GET /api/quiz/weak-topics returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.get('/api/quiz/weak-topics?documentId=00000000-0000-0000-0000-000000000000')
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })
})

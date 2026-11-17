import { test, expect } from '@playwright/test'

test.describe('Study Tools Security & Route Protection', () => {
  test('redirects unauthenticated user from /study-tools to /login', async ({ page }) => {
    await page.goto('/study-tools')
    await expect(page).toHaveURL(/\/login/)
  })

  test('cannot bypass route protection with ?test_auth=true on /study-tools', async ({ page }) => {
    await page.goto('/study-tools?test_auth=true')
    await expect(page).toHaveURL(/\/login/)
  })

  test('GET /api/study-tools/summary returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.get('/api/study-tools/summary?documentId=00000000-0000-0000-0000-000000000000')
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('POST /api/study-tools/summary returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/study-tools/summary', {
      data: { documentId: '00000000-0000-0000-0000-000000000000' },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('GET /api/study-tools/mindmap returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.get('/api/study-tools/mindmap?documentId=00000000-0000-0000-0000-000000000000')
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('POST /api/study-tools/mindmap returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/study-tools/mindmap', {
      data: { documentId: '00000000-0000-0000-0000-000000000000' },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('GET /api/study-tools/plan returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.get('/api/study-tools/plan?documentId=00000000-0000-0000-0000-000000000000')
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('POST /api/study-tools/plan returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/study-tools/plan', {
      data: {
        documentId: '00000000-0000-0000-0000-000000000000',
        examDate: '2026-12-01',
        hoursPerDay: 2,
      },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('POST /api/study-activity/track returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/study-activity/track', {
      data: { durationSeconds: 60, pagesStudied: 1, xpEarned: 5 },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })
})

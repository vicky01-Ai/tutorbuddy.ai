import { test, expect } from '@playwright/test'

test.describe('Personal Notes Security & Route Protection', () => {
  test('redirects unauthenticated user from /notes to /login', async ({ page }) => {
    await page.goto('/notes')
    await expect(page).toHaveURL(/\/login/)
  })

  test('cannot bypass route protection with ?test_auth=true on /notes', async ({ page }) => {
    await page.goto('/notes?test_auth=true')
    await expect(page).toHaveURL(/\/login/)
  })

  test('GET /api/notes returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.get('/api/notes')
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('POST /api/notes returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.post('/api/notes', {
      data: {
        documentId: '00000000-0000-0000-0000-000000000000',
        content: 'Test note',
        color: 'yellow',
        sourcePage: 1,
      },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('PATCH /api/notes returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.patch('/api/notes', {
      data: {
        noteId: '00000000-0000-0000-0000-000000000000',
        content: 'Updated note',
      },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('DELETE /api/notes returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.delete('/api/notes', {
      data: {
        noteId: '00000000-0000-0000-0000-000000000000',
      },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('GET /api/notes/export returns 401 Unauthorized when unauthenticated', async ({ request }) => {
    const res = await request.get('/api/notes/export')
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })
})

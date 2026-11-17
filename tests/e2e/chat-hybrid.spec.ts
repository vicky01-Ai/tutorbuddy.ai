import { test, expect } from '@playwright/test'

test.describe('Document-First Hybrid AI Chat Security & API Contracts', () => {
  test('POST /api/chat blocks unauthenticated access with 401 Unauthorized', async ({ request }) => {
    const res = await request.post('/api/chat', {
      data: {
        documentId: '00000000-0000-0000-0000-000000000000',
        messages: [{ role: 'user', content: 'Data visualization ke foundations samjhao' }],
      },
    })
    expect(res.status()).toBe(401)
    const json = await res.json()
    expect(json.error).toContain('Unauthorized')
  })

  test('POST /api/chat rejects empty or missing documentId with 400 or 401', async ({ request }) => {
    const res = await request.post('/api/chat', {
      data: {
        documentId: '',
        messages: [{ role: 'user', content: 'What is data analysis?' }],
      },
    })
    expect([400, 401]).toContain(res.status())
  })

  test('POST /api/chat rejects missing messages array with 400 or 401', async ({ request }) => {
    const res = await request.post('/api/chat', {
      data: {
        documentId: '00000000-0000-0000-0000-000000000000',
        messages: [],
      },
    })
    expect([400, 401]).toContain(res.status())
  })
})

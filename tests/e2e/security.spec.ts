import { test, expect } from '@playwright/test'

test.describe('Security & Threat Protection Audits', () => {
  test('HTTP Security Headers are correctly present in responses', async ({ request }) => {
    const res = await request.get('/')
    expect(res.status()).toBe(200)

    const headers = res.headers()
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['x-frame-options']).toBe('DENY')
    expect(headers['x-xss-protection']).toBe('1; mode=block')
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin')
    expect(headers['permissions-policy']).toContain('microphone=(self)')
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  })

  test('Protected routes reject auth bypass parameters (?test_auth=true, ?admin=true)', async ({ page }) => {
    const protectedPaths = [
      '/dashboard',
      '/documents',
      '/chat',
      '/quiz',
      '/flashcards',
      '/notes',
      '/study-tools',
    ]

    for (const path of protectedPaths) {
      await page.goto(`${path}?test_auth=true&admin=1&bypass=true`)
      await expect(page).toHaveURL(/\/login/)
    }
  })

  test('All 19 API endpoints reject unauthenticated requests with 401 Unauthorized', async ({ request }) => {
    const endpoints: Array<{ url: string; method: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: object }> = [
      { url: '/api/documents/list', method: 'GET' },
      { url: '/api/documents/upload', method: 'POST', body: {} },
      { url: '/api/documents/cancel', method: 'POST', body: { documentId: 'invalid-id' } },
      { url: '/api/documents/track-page', method: 'POST', body: { documentId: 'invalid-id', pageNumber: 1 } },
      { url: '/api/chat', method: 'POST', body: { documentId: 'invalid-id', messages: [] } },
      { url: '/api/chat/history?documentId=invalid-id', method: 'GET' },
      { url: '/api/highlights?documentId=invalid-id', method: 'GET' },
      { url: '/api/highlights', method: 'POST', body: { documentId: 'invalid-id', pageNumber: 1, text: 'test', color: 'yellow' } },
      { url: '/api/quiz/generate', method: 'POST', body: { documentId: 'invalid-id', difficulty: 'easy', questionCount: 5 } },
      { url: '/api/quiz/submit', method: 'POST', body: { quizId: 'invalid-id', userAnswers: [], timeSpentSeconds: 10 } },
      { url: '/api/quiz/weak-topics?documentId=invalid-id', method: 'GET' },
      { url: '/api/flashcards/generate', method: 'POST', body: { documentId: 'invalid-id', difficulty: 'easy' } },
      { url: '/api/flashcards/list?documentId=invalid-id', method: 'GET' },
      { url: '/api/flashcards/rate', method: 'POST', body: { cardId: 'invalid-id', rating: 'knew' } },
      { url: '/api/notes', method: 'GET' },
      { url: '/api/notes', method: 'POST', body: { content: 'test note', color: 'blue' } },
      { url: '/api/notes', method: 'PATCH', body: { id: 'invalid-id', content: 'updated' } },
      { url: '/api/notes?id=invalid-id', method: 'DELETE' },
      { url: '/api/notes/export?format=markdown', method: 'GET' },
      { url: '/api/study-tools/summary?documentId=invalid-id', method: 'GET' },
      { url: '/api/study-tools/mindmap?documentId=invalid-id', method: 'GET' },
      { url: '/api/study-tools/plan?documentId=invalid-id', method: 'GET' },
      { url: '/api/study-activity/track', method: 'POST', body: { timeSpentSeconds: 60 } },
    ]

    for (const ep of endpoints) {
      let res
      if (ep.method === 'GET') {
        res = await request.get(ep.url)
      } else if (ep.method === 'POST') {
        res = await request.post(ep.url, { data: ep.body || {} })
      } else if (ep.method === 'PATCH') {
        res = await request.patch(ep.url, { data: ep.body || {} })
      } else if (ep.method === 'DELETE') {
        res = await request.delete(ep.url)
      }
      expect(res!.status(), `Expected 401 for ${ep.method} ${ep.url}`).toBe(401)
    }
  })

  test('Client bundle JavaScript does not contain backend secrets', async ({ page }) => {
    const responses: string[] = []
    page.on('response', async (res) => {
      const url = res.url()
      if (url.includes('/_next/static/') && url.endsWith('.js')) {
        try {
          const text = await res.text()
          responses.push(text)
        } catch {
          // ignore stream errors
        }
      }
    })

    await page.goto('/')
    await page.waitForLoadState('networkidle')

    const combinedJs = responses.join(' ')
    expect(combinedJs).not.toContain('SUPABASE_SERVICE_ROLE_KEY')
    expect(combinedJs).not.toContain('placeholder_service_role_key')
    expect(combinedJs).not.toContain('GEMINI_API_KEY')
    expect(combinedJs).not.toContain('ANTHROPIC_API_KEY')
  })

  test('XSS strings in query params or inputs do not trigger script execution', async ({ page }) => {
    let dialogTriggered = false
    page.on('dialog', async (dialog) => {
      dialogTriggered = true
      await dialog.dismiss()
    })

    const xssPayload = '"><script>alert("XSS")</script><img src=x onerror=alert(1)>'
    await page.goto(`/login?error=${encodeURIComponent(xssPayload)}&returnUrl=${encodeURIComponent(xssPayload)}`)

    // Verify dialog was never triggered
    expect(dialogTriggered).toBe(false)

    // Verify HTML is escaped
    const bodyContent = await page.content()
    expect(bodyContent).not.toContain('<script>alert("XSS")</script>')
  })
})

import { test, expect } from '@playwright/test'

test.describe('Cross-Tenant Storage & Document Isolation Audits', () => {
  const victimUserId = '99999999-9999-9999-9999-999999999999'
  const victimDocId = '88888888-8888-8888-8888-888888888888'

  test('Direct API download for unauthenticated or cross-tenant document is blocked', async ({ request }) => {
    // Attempting to access victim's document via API
    const response = await request.get(`/api/documents/list?docId=${victimDocId}`)
    expect(response.status()).toBe(401)
  })

  test('Attempting to delete another user document returns 401 Unauthorized', async ({ request }) => {
    const response = await request.post('/api/documents/cancel', {
      data: { documentId: victimDocId },
    })
    expect(response.status()).toBe(401)
  })

  test('Attempting to access chat or highlights on another user document is blocked', async ({ request }) => {
    const chatRes = await request.get(`/api/chat/history?documentId=${victimDocId}`)
    expect(chatRes.status()).toBe(401)

    const highlightRes = await request.get(`/api/highlights?documentId=${victimDocId}`)
    expect(highlightRes.status()).toBe(401)
  })

  test('Supabase storage URL cannot be guessed or accessed publicly without authentication', async ({ request }) => {
    // The bucket is strictly private; accessing a raw storage URL without signed token must fail
    const rawStorageUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://pqgeddfbkrnnlbtppavd.supabase.co'}/storage/v1/object/public/documents/${victimUserId}/secret.pdf`
    const res = await request.get(rawStorageUrl)
    // Supabase returns 400, 403, or 404 for public requests on private buckets
    expect([400, 403, 404]).toContain(res.status())
  })
})

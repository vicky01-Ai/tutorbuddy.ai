import { describe, it, expect, vi } from 'vitest'
import {
  checkAndIncrementDailyUsage,
  MAX_PROMPT_LENGTH,
  DEFAULT_DAILY_LIMIT,
} from '@/lib/ai/rate-limiter'
import type { SupabaseClient } from '@supabase/supabase-js'

describe('Rate Limiter & Daily Usage', () => {
  const fakeUserId = '22222222-3333-4444-5555-666666666666'

  it('rejects prompts exceeding maximum length of 2000 chars', async () => {
    const fakeSupabase = {} as unknown as SupabaseClient
    const longPromptLength = MAX_PROMPT_LENGTH + 1

    const result = await checkAndIncrementDailyUsage(fakeSupabase, fakeUserId, longPromptLength)
    expect(result.allowed).toBe(false)
    expect(result.error).toContain('maximum length')
  })

  it('allows prompts within the allowed character limit', async () => {
    const mockSupabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: { query_count: 5 } }),
            }),
          }),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
          }),
        }),
      }),
    } as unknown as SupabaseClient

    const result = await checkAndIncrementDailyUsage(mockSupabase, fakeUserId, 150)
    expect(result.allowed).toBe(true)
    expect(result.limit).toBe(DEFAULT_DAILY_LIMIT)
    expect(result.remaining).toBe(DEFAULT_DAILY_LIMIT - 6)
  })

  it('blocks request when daily limit is reached', async () => {
    const mockSupabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({ data: { query_count: 50 } }),
            }),
          }),
        }),
      }),
    } as unknown as SupabaseClient

    const result = await checkAndIncrementDailyUsage(mockSupabase, fakeUserId, 150)
    expect(result.allowed).toBe(false)
    expect(result.error).toContain('limit reached')
  })
})

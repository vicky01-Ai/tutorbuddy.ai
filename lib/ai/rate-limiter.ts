import type { SupabaseClient } from '@supabase/supabase-js'

export const MAX_PROMPT_LENGTH = 2000
export const DEFAULT_DAILY_LIMIT = 50

export interface RateLimitCheckResult {
  allowed: boolean
  remaining: number
  limit: number
  error?: string
}

/**
 * Validates prompt length and checks/increments daily AI usage in Supabase.
 */
export async function checkAndIncrementDailyUsage(
  supabase: SupabaseClient,
  userId: string,
  promptLength: number
): Promise<RateLimitCheckResult> {
  const limit = parseInt(process.env.AI_DAILY_QUERY_LIMIT || `${DEFAULT_DAILY_LIMIT}`, 10)

  // 1. Length check
  if (promptLength > MAX_PROMPT_LENGTH) {
    return {
      allowed: false,
      remaining: 0,
      limit,
      error: `Your question exceeds the maximum length of ${MAX_PROMPT_LENGTH} characters. Please ask a shorter question.`,
    }
  }

  // 2. Query today's usage
  const today = new Date().toISOString().split('T')[0]

  try {
    const { data: usageRow } = await supabase
      .from('daily_ai_usage')
      .select('query_count')
      .eq('user_id', userId)
      .eq('usage_date', today)
      .maybeSingle()

    const currentCount = usageRow?.query_count || 0

    if (currentCount >= limit) {
      return {
        allowed: false,
        remaining: 0,
        limit,
        error: `Daily AI study limit reached (${limit} queries). Please try again tomorrow.`,
      }
    }

    // Increment or insert count
    if (usageRow) {
      await supabase
        .from('daily_ai_usage')
        .update({
          query_count: currentCount + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
        .eq('usage_date', today)
    } else {
      await supabase.from('daily_ai_usage').insert({
        user_id: userId,
        usage_date: today,
        query_count: 1,
      })
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - (currentCount + 1)),
      limit,
    }
  } catch {
    // If daily_ai_usage table is not yet migrated, allow request gracefully
    return {
      allowed: true,
      remaining: limit,
      limit,
    }
  }
}

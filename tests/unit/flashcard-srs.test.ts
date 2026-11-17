import { describe, it, expect } from 'vitest'
import { calculateNextReview } from '@/lib/srs/spaced-repetition'

describe('Spaced Repetition System (SRS) Calculation', () => {
  const baseDate = new Date('2026-11-17T12:00:00Z')

  it('resets interval to 1 day and awards 5 XP for needs_review', () => {
    const result = calculateNextReview(10, 5, 'needs_review', baseDate)

    expect(result.intervalDays).toBe(1)
    expect(result.reviewCount).toBe(6)
    expect(result.xpEarned).toBe(5)

    const expectedDue = new Date(baseDate.getTime() + 1 * 24 * 60 * 60 * 1000)
    expect(result.nextDue.toISOString()).toBe(expectedDue.toISOString())
  })

  it('moderately increases interval (1.5x) and awards 10 XP for partially_knew', () => {
    // Current interval: 4 days -> 4 * 1.5 = 6 days
    const result = calculateNextReview(4, 2, 'partially_knew', baseDate)

    expect(result.intervalDays).toBe(6)
    expect(result.reviewCount).toBe(3)
    expect(result.xpEarned).toBe(10)

    const expectedDue = new Date(baseDate.getTime() + 6 * 24 * 60 * 60 * 1000)
    expect(result.nextDue.toISOString()).toBe(expectedDue.toISOString())
  })

  it('enforces minimum 2 days for partially_knew when starting from interval 1', () => {
    const result = calculateNextReview(1, 0, 'partially_knew', baseDate)

    expect(result.intervalDays).toBe(2)
    expect(result.reviewCount).toBe(1)
    expect(result.xpEarned).toBe(10)
  })

  it('significantly increases interval (2.5x) and awards 25 XP for knew_it', () => {
    // Current interval: 4 days -> 4 * 2.5 = 10 days
    const result = calculateNextReview(4, 3, 'knew_it', baseDate)

    expect(result.intervalDays).toBe(10)
    expect(result.reviewCount).toBe(4)
    expect(result.xpEarned).toBe(25)

    const expectedDue = new Date(baseDate.getTime() + 10 * 24 * 60 * 60 * 1000)
    expect(result.nextDue.toISOString()).toBe(expectedDue.toISOString())
  })

  it('enforces minimum 3 days for knew_it when starting from interval 1', () => {
    const result = calculateNextReview(1, 0, 'knew_it', baseDate)

    expect(result.intervalDays).toBe(3)
    expect(result.reviewCount).toBe(1)
    expect(result.xpEarned).toBe(25)
  })
})

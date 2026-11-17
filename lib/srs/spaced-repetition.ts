export type FlashcardRating = 'needs_review' | 'partially_knew' | 'knew_it'

export interface SrsCalculationResult {
  intervalDays: number
  reviewCount: number
  nextDue: Date
  xpEarned: number
}

/**
 * Calculates updated spaced repetition interval, review count, and next due date based on rating.
 */
export function calculateNextReview(
  currentIntervalDays: number,
  currentReviewCount: number,
  rating: FlashcardRating,
  baseDate: Date = new Date()
): SrsCalculationResult {
  let intervalDays = 1
  let xpEarned = 5

  if (rating === 'needs_review') {
    // Reset interval back to 1 day
    intervalDays = 1
    xpEarned = 5
  } else if (rating === 'partially_knew') {
    // Moderate increase
    intervalDays = Math.max(2, Math.round((currentIntervalDays || 1) * 1.5))
    xpEarned = 10
  } else if (rating === 'knew_it') {
    // Significant increase
    intervalDays = Math.max(3, Math.round((currentIntervalDays || 1) * 2.5))
    xpEarned = 25
  }

  const nextDue = new Date(baseDate.getTime() + intervalDays * 24 * 60 * 60 * 1000)

  return {
    intervalDays,
    reviewCount: (currentReviewCount || 0) + 1,
    nextDue,
    xpEarned,
  }
}

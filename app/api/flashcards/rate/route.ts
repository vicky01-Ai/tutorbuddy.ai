import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { flashcardRatingSchema } from '@/lib/schemas/flashcard'
import { calculateNextReview } from '@/lib/srs/spaced-repetition'
import { formatDatabaseError } from '@/lib/supabase/db-error'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = flashcardRatingSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 })
    }

    const { flashcardId, rating } = parsed.data

    // 1. Fetch current flashcard
    const { data: card, error: cardErr } = await supabase
      .from('flashcards')
      .select('*')
      .eq('id', flashcardId)
      .eq('user_id', user.id)
      .single()

    if (cardErr || !card) {
      return NextResponse.json({ error: 'Flashcard not found.' }, { status: 404 })
    }

    // 2. Calculate SRS
    const srs = calculateNextReview(card.interval_days || 1, card.review_count || 0, rating)

    // 3. Update flashcard row
    const { error: updateErr } = await supabase
      .from('flashcards')
      .update({
        rating,
        interval_days: srs.intervalDays,
        review_count: srs.reviewCount,
        next_due: srs.nextDue.toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', flashcardId)
      .eq('user_id', user.id)

    if (updateErr) {
      return NextResponse.json(
        { error: formatDatabaseError('flashcards/rate', 'Failed to update flashcard.', updateErr) },
        { status: 500 }
      )
    }

    // 4. Award XP
    if (srs.xpEarned > 0) {
      try {
        const { data: profile } = await supabase
          .from('profiles')
          .select('xp')
          .eq('id', user.id)
          .single()

        const currentXp = profile?.xp || 0
        await supabase
          .from('profiles')
          .update({ xp: currentXp + srs.xpEarned })
          .eq('id', user.id)
      } catch {}
    }

    return NextResponse.json({
      success: true,
      srs,
      xpEarned: srs.xpEarned,
    })
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'
import { formatDatabaseError } from '@/lib/supabase/db-error'

const trackActivitySchema = z.object({
  durationSeconds: z.number().int().min(0).max(86400).default(0),
  pagesStudied: z.number().int().min(0).max(1000).default(0),
  xpEarned: z.number().int().min(0).max(5000).default(0),
})

export async function POST(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = trackActivitySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid activity data.' },
        { status: 400 }
      )
    }

    const { durationSeconds, pagesStudied, xpEarned } = parsed.data
    const todayStr = new Date().toISOString().split('T')[0]

    // Fetch existing activity for today
    const { data: existing } = await supabase
      .from('study_activity')
      .select('id, duration_seconds, pages_studied, xp_earned')
      .eq('user_id', user.id)
      .eq('activity_date', todayStr)
      .maybeSingle()

    if (existing) {
      const { error: updateErr } = await supabase
        .from('study_activity')
        .update({
          duration_seconds: existing.duration_seconds + durationSeconds,
          pages_studied: existing.pages_studied + pagesStudied,
          xp_earned: existing.xp_earned + xpEarned,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)

      if (updateErr) {
        return NextResponse.json(
          { error: formatDatabaseError('study-activity/update', 'Failed to save study activity.', updateErr) },
          { status: 500 }
        )
      }
    } else {
      const { error: insertErr } = await supabase.from('study_activity').insert({
        user_id: user.id,
        activity_date: todayStr,
        duration_seconds: durationSeconds,
        pages_studied: pagesStudied,
        xp_earned: xpEarned,
      })

      if (insertErr) {
        return NextResponse.json(
          { error: formatDatabaseError('study-activity/insert', 'Failed to save study activity.', insertErr) },
          { status: 500 }
        )
      }
    }

    // Increment profile XP if earned
    if (xpEarned > 0) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('xp')
        .eq('id', user.id)
        .single()

      if (profile) {
        await supabase
          .from('profiles')
          .update({ xp: (profile.xp || 0) + xpEarned })
          .eq('id', user.id)
      }
    }

    return NextResponse.json({ success: true, activityDate: todayStr })
  } catch {
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

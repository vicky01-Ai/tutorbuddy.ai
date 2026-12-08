import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { DashboardView } from '@/components/dashboard/DashboardView'
import { calculateStreakStats, type ActivityRecord } from '@/lib/dashboard/streak'
import { computeDashboardAnalytics, type QuizAttemptRecord } from '@/lib/dashboard/analytics'
import type { DocumentRow } from '@/app/actions/documents'

export default async function DashboardPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // 1. Fetch user profile
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, xp')
    .eq('id', user.id)
    .maybeSingle()

  // 2. Fetch user documents
  const { data: docsData } = await supabase
    .from('documents')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  const documents = (docsData as DocumentRow[]) || []

  // 3. Fetch user study activity
  const { data: activityData } = await supabase
    .from('study_activity')
    .select('activity_date, duration_seconds, pages_studied, xp_earned')
    .eq('user_id', user.id)
    .order('activity_date', { ascending: false })

  const activities: ActivityRecord[] = (activityData || []).map(a => ({
    activity_date: a.activity_date,
    duration_seconds: a.duration_seconds || 0,
    pages_studied: a.pages_studied || 0,
    xp_earned: a.xp_earned || 0,
  }))

  const totalStudySeconds = activities.reduce((sum, a) => sum + (a.duration_seconds || 0), 0)
  const streakStats = calculateStreakStats(activities)

  // 4. Fetch quiz attempts, flashcards & notes counts in parallel
  const [attemptsRes, flashcardsRes, notesRes] = await Promise.all([
    supabase
      .from('quiz_attempts')
      .select('score, total_questions, answers, completed_at')
      .eq('user_id', user.id)
      .order('completed_at', { ascending: false }),
    supabase
      .from('flashcards')
      .select('rating, next_due')
      .eq('user_id', user.id),
    supabase
      .from('notes')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id),
  ])

  const quizAttempts: QuizAttemptRecord[] = (attemptsRes.data || []).map(a => ({
    score: a.score || 0,
    total_questions: a.total_questions || 0,
    answers: Array.isArray(a.answers) ? a.answers : [],
    created_at: a.completed_at,
  }))

  // 5. Compute full analytics
  const analytics = computeDashboardAnalytics({
    documents,
    totalStudySeconds,
    quizAttempts,
    xp: profile?.xp || 0,
    flashcards: flashcardsRes.data || [],
    totalNotes: notesRes.count || 0,
  })

  const userDisplayName =
    profile?.display_name || user.email?.split('@')[0] || 'Student'

  return (
    <DashboardView
      analytics={analytics}
      streakStats={streakStats}
      userDisplayName={userDisplayName}
    />
  )
}

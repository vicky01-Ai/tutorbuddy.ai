import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Sidebar } from '@/components/layout/Sidebar'
import { TopBar } from '@/components/layout/TopBar'
import { AppShell } from '@/components/layout/AppShell'
import { DocumentProvider } from '@/components/providers/DocumentProvider'
import { WorkspaceLayoutProvider } from '@/components/providers/WorkspaceLayoutProvider'
import type { DocumentRow } from '@/app/actions/documents'
import { calculateStreakStats, type ActivityRecord } from '@/lib/dashboard/streak'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  // Fetch profile
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, xp')
    .eq('id', user.id)
    .maybeSingle()

  // Fetch study activity to compute live streak
  const { data: activitiesData } = await supabase
    .from('study_activity')
    .select('activity_date, duration_seconds, pages_studied, xp_earned')
    .eq('user_id', user.id)
    .order('activity_date', { ascending: false })

  const activities: ActivityRecord[] = (activitiesData || []).map(a => ({
    activity_date: a.activity_date,
    duration_seconds: a.duration_seconds || 0,
    pages_studied: a.pages_studied || 0,
    xp_earned: a.xp_earned || 0,
  }))

  const streakStats = calculateStreakStats(activities)

  // Fetch initial documents for top bar selector & context
  const { data: documents } = await supabase
    .from('documents')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  const initialDocs = (documents as DocumentRow[]) || []

  return (
    <Suspense fallback={<div className="min-h-screen" style={{ backgroundColor: 'var(--bg-page)' }} />}>
      <DocumentProvider initialDocuments={initialDocs}>
        <WorkspaceLayoutProvider>
          <div className="min-h-dvh w-full overflow-x-hidden" style={{ backgroundColor: 'var(--bg-page)' }}>
            <Sidebar />
            <TopBar
              userDisplayName={profile?.display_name ?? user.email?.split('@')[0] ?? 'User'}
              xp={profile?.xp ?? 0}
              streak={streakStats.currentStreak}
            />
            <AppShell>
              {children}
            </AppShell>
          </div>
        </WorkspaceLayoutProvider>
      </DocumentProvider>
    </Suspense>
  )
}

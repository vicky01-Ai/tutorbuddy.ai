import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Sidebar } from '@/components/layout/Sidebar'
import { TopBar } from '@/components/layout/TopBar'
import { DocumentProvider } from '@/components/providers/DocumentProvider'
import type { DocumentRow } from '@/app/actions/documents'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  // Fetch profile
  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name, xp')
    .eq('id', user.id)
    .single()

  // Fetch initial documents for top bar selector & context
  const { data: documents } = await supabase
    .from('documents')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  const initialDocs = (documents as DocumentRow[]) || []

  return (
    <DocumentProvider initialDocuments={initialDocs}>
      <div className="min-h-screen" style={{ backgroundColor: 'var(--bg-page)' }}>
        <Sidebar />
        <TopBar
          userDisplayName={profile?.display_name ?? user.email?.split('@')[0] ?? 'User'}
          xp={profile?.xp ?? 0}
          streak={0}
        />
        <main className="pl-64 pt-16 min-h-screen">
          <div className="p-8 max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </DocumentProvider>
  )
}

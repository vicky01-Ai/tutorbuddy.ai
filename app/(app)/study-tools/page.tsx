import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { StudyToolsView } from '@/components/study-tools/StudyToolsView'
import type { DocumentRow } from '@/app/actions/documents'
import { Plus, TreeStructure } from '@phosphor-icons/react/dist/ssr'

export default async function StudyToolsPage({
  searchParams,
}: {
  searchParams: Promise<{ doc?: string }>
}) {
  const { doc: docIdQuery } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // 1. Fetch user documents
  const { data: userDocs } = await supabase
    .from('documents')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  const documents = (userDocs as DocumentRow[]) || []

  // 2. Empty state: user has zero documents
  if (documents.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center">
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
          style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
        >
          <TreeStructure size={32} weight="bold" />
        </div>
        <h2 className="text-2xl font-bold mb-2" style={{ color: 'var(--text)' }}>
          No study documents found
        </h2>
        <p className="text-sm mb-6 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          To generate executive summaries, interactive mind-maps, and day-by-day exam roadmaps, please upload your study materials first.
        </p>
        <Link
          href="/documents"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm text-white shadow-sm hover:brightness-105 active:scale-95 transition-all"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          <Plus size={18} weight="bold" />
          <span>Upload Document</span>
        </Link>
      </div>
    )
  }

  // 3. Resolve active document ID
  const activeDocumentId =
    docIdQuery && documents.some(d => d.id === docIdQuery)
      ? docIdQuery
      : documents[0]?.id

  return <StudyToolsView documents={documents} activeDocumentId={activeDocumentId} />
}

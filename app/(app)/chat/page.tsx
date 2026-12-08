import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SplitChatLayout } from '@/components/chat/SplitChatLayout'
import { ChatPanel } from '@/components/chat/ChatPanel'
import type { DocumentRow } from '@/app/actions/documents'
import type { DocumentPageContent } from '@/components/chat/DocumentViewer'
import { Plus, FileText, Sparkle } from '@phosphor-icons/react/dist/ssr'

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ doc?: string; page?: string; mode?: string }>
}) {
  const { doc: docIdQuery, page: pageQuery, mode: modeQuery } = await searchParams
  const parsedPage = pageQuery ? parseInt(pageQuery, 10) : 1
  const initialPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1
  const isExplicitGeneralMode = modeQuery === 'general'
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // General ChatGPT-style mode when explicitly opened without a document
  if (isExplicitGeneralMode) {
    return (
      <div className="h-[calc(100vh-4.5rem)] min-h-[540px] max-w-5xl mx-auto w-full">
        <ChatPanel
          documentId={null}
          documentName="General AI Assistant"
          mode="general"
          layoutMode="full"
        />
      </div>
    )
  }

  // 1. Resolve active document
  let activeDoc: DocumentRow | null = null

  if (docIdQuery) {
    const { data } = await supabase
      .from('documents')
      .select('*')
      .eq('id', docIdQuery)
      .eq('user_id', user.id)
      .single()

    activeDoc = (data as DocumentRow) || null
  }

  // Fallback to latest document if not provided or not found
  if (!activeDoc) {
    const { data: latestDocs } = await supabase
      .from('documents')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)

    if (latestDocs && latestDocs.length > 0) {
      activeDoc = latestDocs[0] as DocumentRow
    }
  }

  // 2. Empty state: user has zero documents
  if (!activeDoc) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center">
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
          style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
        >
          <FileText size={32} weight="bold" />
        </div>
        <h2 className="text-2xl font-bold mb-2" style={{ color: 'var(--text)' }}>
          No study documents found
        </h2>
        <p className="text-sm mb-6 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          To start an AI-powered tutoring session, please upload your study materials first. TutorBuddy AI will extract the pages, format lessons, and answer your questions with citations.
        </p>
        <div className="flex items-center justify-center gap-3 flex-wrap">
          <Link
            href="/documents"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm text-white shadow-sm hover:brightness-105 active:scale-95 transition-all"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Plus size={18} weight="bold" />
            <span>Upload Document</span>
          </Link>
          <Link
            href="/chat?mode=general"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm border shadow-sm hover:bg-black/5 dark:hover:bg-white/5 active:scale-95 transition-all"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <Sparkle size={18} weight="fill" style={{ color: 'var(--primary)' }} />
            <span>Start General AI Chat</span>
          </Link>
        </div>
      </div>
    )
  }

  // 3. Fetch document pages
  const { data: pagesData } = await supabase
    .from('document_pages')
    .select('page_number, content')
    .eq('document_id', activeDoc.id)
    .eq('user_id', user.id)
    .order('page_number', { ascending: true })

  const pages: DocumentPageContent[] = (pagesData || []).map(p => ({
    page_number: p.page_number,
    content: p.content,
  }))

  return <SplitChatLayout document={activeDoc} pages={pages} initialPage={initialPage} />
}

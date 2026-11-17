import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { NotesManager } from '@/components/notes/NotesManager'
import type { DocumentRow } from '@/app/actions/documents'
import type { NoteRecord, NoteDbRow } from '@/lib/schemas/note'

export default async function NotesPage() {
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

  // 2. Fetch user notes
  const { data: notesData } = await supabase
    .from('notes')
    .select('*, documents(name, type)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  const notes: NoteRecord[] = ((notesData as unknown as NoteDbRow[]) || []).map(row => ({
    id: row.id,
    document_id: row.document_id,
    user_id: row.user_id,
    content: row.content,
    color: row.color,
    source_page: row.source_page,
    created_at: row.created_at,
    updated_at: row.updated_at,
    document_name: row.documents?.name || 'Untitled Document',
    document_type: row.documents?.type || 'pdf',
  }))

  return <NotesManager documents={documents} initialNotes={notes} />
}

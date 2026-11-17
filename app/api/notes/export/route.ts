import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { NoteDbRow } from '@/lib/schemas/note'

export async function GET(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const documentId = searchParams.get('documentId')

    let query = supabase
      .from('notes')
      .select('*, documents(name, type)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })

    if (documentId) {
      query = query.eq('document_id', documentId)
    }

    const { data, error } = await query

    if (error) {
      return NextResponse.json({ error: 'Failed to export notes.' }, { status: 500 })
    }

    // Group notes by document
    const rows = (data as unknown as NoteDbRow[]) || []
    const grouped: Record<string, { docName: string; notes: NoteDbRow[] }> = {}

    for (const row of rows) {
      const docId = row.document_id
      const docName = row.documents?.name || 'Untitled Document'
      if (!grouped[docId]) {
        grouped[docId] = { docName, notes: [] }
      }
      grouped[docId].notes.push(row)
    }

    // Build Markdown text
    const lines: string[] = []
    lines.push('# TutorBuddy AI — Personal Notes & Highlights')
    lines.push(`Exported on: ${new Date().toLocaleDateString('en-US', { dateStyle: 'full' })}`)
    lines.push('')

    const docEntries = Object.values(grouped)
    if (docEntries.length === 0) {
      lines.push('*No notes saved.*')
    } else {
      for (const group of docEntries) {
        lines.push(`## 📄 ${group.docName}`)
        lines.push('')
        for (const note of group.notes) {
          const dateStr = new Date(note.created_at).toLocaleDateString()
          lines.push(`### Page ${note.source_page} · ${note.color.toUpperCase()} · ${dateStr}`)
          lines.push('')
          lines.push(note.content)
          lines.push('')
          lines.push('---')
          lines.push('')
        }
      }
    }

    const markdownContent = lines.join('\n')
    const filename = documentId && docEntries[0]
      ? `${docEntries[0].docName.replace(/[^a-zA-Z0-9_-]/g, '_')}_Notes.md`
      : 'TutorBuddy_All_Notes.md'

    return new Response(markdownContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    })
  } catch {
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

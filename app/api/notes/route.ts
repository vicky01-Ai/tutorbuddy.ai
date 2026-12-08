import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { formatDatabaseError } from '@/lib/supabase/db-error'
import {
  createNoteSchema,
  updateNoteSchema,
  deleteNoteSchema,
  type NoteRecord,
  type NoteDbRow,
} from '@/lib/schemas/note'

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
      .order('created_at', { ascending: false })

    if (documentId) {
      query = query.eq('document_id', documentId)
    }

    const { data, error } = await query

    if (error) {
      return NextResponse.json({ error: 'Failed to fetch notes.' }, { status: 500 })
    }

    const rows = (data as unknown as NoteDbRow[]) || []
    const notes: NoteRecord[] = rows.map(row => ({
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

    return NextResponse.json({ notes })
  } catch {
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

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
    const parsed = createNoteSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid note data.' },
        { status: 400 }
      )
    }

    const { documentId, content, color, sourcePage } = parsed.data

    // 1. Verify document ownership
    const { data: doc, error: docError } = await supabase
      .from('documents')
      .select('id, name, type')
      .eq('id', documentId)
      .eq('user_id', user.id)
      .single()

    if (docError || !doc) {
      return NextResponse.json({ error: 'Document not found or access denied.' }, { status: 404 })
    }

    // 2. Prevent accidental duplicate submissions (same doc, page, and content)
    const cleanContent = content.trim()
    const { data: existingMatch } = await supabase
      .from('notes')
      .select('*')
      .eq('user_id', user.id)
      .eq('document_id', documentId)
      .eq('source_page', sourcePage)
      .eq('content', cleanContent)
      .limit(1)
      .maybeSingle()

    if (existingMatch) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        note: {
          ...existingMatch,
          document_name: doc.name,
          document_type: doc.type,
        },
      })
    }

    // 3. Insert note
    const { data: note, error: insertError } = await supabase
      .from('notes')
      .insert({
        user_id: user.id,
        document_id: documentId,
        content: cleanContent,
        color,
        source_page: sourcePage,
      })
      .select()
      .single()

    if (insertError || !note) {
      return NextResponse.json(
        { error: formatDatabaseError('notes/POST', 'Failed to save note.', insertError) },
        { status: 500 }
      )
    }

    const noteRecord: NoteRecord = {
      ...note,
      document_name: doc.name,
      document_type: doc.type,
    }

    return NextResponse.json({ success: true, note: noteRecord })
  } catch {
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = updateNoteSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid update data.' },
        { status: 400 }
      )
    }

    const { noteId, content, color, sourcePage } = parsed.data
    const updateData: Partial<Pick<NoteRecord, 'content' | 'color' | 'source_page'> & { updated_at: string }> = {
      updated_at: new Date().toISOString(),
    }

    if (content !== undefined) updateData.content = content.trim()
    if (color !== undefined) updateData.color = color
    if (sourcePage !== undefined) updateData.source_page = sourcePage

    const { data: updated, error } = await supabase
      .from('notes')
      .update(updateData)
      .eq('id', noteId)
      .eq('user_id', user.id)
      .select('*, documents(name, type)')
      .single()

    if (error || !updated) {
      return NextResponse.json({ error: 'Note not found or update failed.' }, { status: 404 })
    }

    const updatedRow = updated as unknown as NoteDbRow

    const noteRecord: NoteRecord = {
      id: updatedRow.id,
      document_id: updatedRow.document_id,
      user_id: updatedRow.user_id,
      content: updatedRow.content,
      color: updatedRow.color,
      source_page: updatedRow.source_page,
      created_at: updatedRow.created_at,
      updated_at: updatedRow.updated_at,
      document_name: updatedRow.documents?.name || 'Untitled Document',
      document_type: updatedRow.documents?.type || 'pdf',
    }

    return NextResponse.json({ success: true, note: noteRecord })
  } catch {
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please sign in.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = deleteNoteSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid note ID.' },
        { status: 400 }
      )
    }

    const { noteId } = parsed.data

    const { error } = await supabase
      .from('notes')
      .delete()
      .eq('id', noteId)
      .eq('user_id', user.id)

    if (error) {
      return NextResponse.json(
        { error: formatDatabaseError('notes/DELETE', 'Failed to delete note.', error) },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

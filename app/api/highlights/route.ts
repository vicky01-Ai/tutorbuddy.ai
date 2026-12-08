import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { formatDatabaseError } from '@/lib/supabase/db-error'
import { noteColorSchema } from '@/lib/schemas/note'

const rectSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  width: z.number().min(0).max(1),
  height: z.number().min(0).max(1),
})

const createHighlightSchema = z.object({
  documentId: z.string().uuid('Invalid document ID'),
  pageNumber: z.number().int().positive('Page number must be positive'),
  text: z.string().trim().min(1, 'Selected text is required').max(10000),
  color: noteColorSchema,
  rects: z.array(rectSchema).max(200).optional().default([]),
})

const updateHighlightSchema = z
  .object({
    highlightId: z.string().uuid('Invalid highlight ID').optional(),
    highlightIds: z.array(z.string().uuid('Invalid highlight ID')).min(1).max(100).optional(),
    color: noteColorSchema.optional(),
    rects: z.array(rectSchema).max(200).optional(),
  })
  .refine(data => Boolean(data.highlightId || (data.highlightIds && data.highlightIds.length > 0)), {
    message: 'Either highlightId or highlightIds is required.',
  })

interface HighlightDbRow {
  id: string
  document_id: string
  user_id: string
  page_number: number
  text: string
  color: string
  rects: unknown
  created_at: string
  documents?: {
    name: string
    type: 'pdf' | 'docx' | 'txt'
  } | null
}

function mapHighlightRow(row: HighlightDbRow) {
  return {
    id: row.id,
    document_id: row.document_id,
    user_id: row.user_id,
    page_number: row.page_number,
    text: row.text,
    color: row.color,
    rects: Array.isArray(row.rects) ? row.rects : [],
    created_at: row.created_at,
    document_name: row.documents?.name || 'Untitled Document',
    document_type: row.documents?.type || 'pdf',
  }
}

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const documentId = searchParams.get('documentId')
    const fetchAll = searchParams.get('all') === 'true'

    if (!documentId && !fetchAll) {
      return NextResponse.json({ error: 'Missing documentId.' }, { status: 400 })
    }

    let query = supabase
      .from('highlights')
      .select('*, documents(name, type)')
      .eq('user_id', user.id)

    if (documentId) {
      query = query.eq('document_id', documentId).order('page_number', { ascending: true })
    } else {
      query = query.order('created_at', { ascending: false })
    }

    const { data, error } = await query

    if (error) {
      return NextResponse.json(
        { highlights: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    }

    const rows = (data as unknown as HighlightDbRow[]) || []
    const highlights = rows.map(mapHighlightRow)

    return NextResponse.json(
      { highlights },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    return NextResponse.json({ highlights: [] }, { headers: { 'Cache-Control': 'no-store' } })
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = createHighlightSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid highlight payload.' },
        { status: 400 }
      )
    }

    const { documentId, pageNumber, text, color, rects } = parsed.data

    const { data: doc, error: docError } = await supabase
      .from('documents')
      .select('id, name, type')
      .eq('id', documentId)
      .eq('user_id', user.id)
      .single()

    if (docError || !doc) {
      return NextResponse.json({ error: 'Document not found or access denied.' }, { status: 404 })
    }

    const { data: highlight, error } = await supabase
      .from('highlights')
      .insert({
        document_id: documentId,
        user_id: user.id,
        page_number: pageNumber,
        text,
        color,
        rects,
      })
      .select()
      .single()

    if (error || !highlight) {
      return NextResponse.json(
        { error: formatDatabaseError('highlights/POST', 'Failed to save highlight.', error) },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      highlight: {
        ...highlight,
        document_name: doc.name,
        document_type: doc.type,
      },
    })
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = updateHighlightSchema.safeParse(body)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid highlight update payload.' },
        { status: 400 }
      )
    }

    const { highlightId, highlightIds, color, rects } = parsed.data
    const targetIds = highlightIds && highlightIds.length > 0
      ? highlightIds
      : highlightId
        ? [highlightId]
        : []

    const updatePayload: Record<string, unknown> = {}
    if (color !== undefined) updatePayload.color = color
    if (rects !== undefined) updatePayload.rects = rects

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({ error: 'No highlight fields to update.' }, { status: 400 })
    }

    const { data: updatedRows, error } = await supabase
      .from('highlights')
      .update(updatePayload)
      .in('id', targetIds)
      .eq('user_id', user.id)
      .select('*, documents(name, type)')

    if (error || !updatedRows || updatedRows.length === 0) {
      return NextResponse.json({ error: 'Highlight not found or update failed.' }, { status: 404 })
    }

    const highlights = (updatedRows as unknown as HighlightDbRow[]).map(mapHighlightRow)
    return NextResponse.json({
      success: true,
      highlight: highlights[0],
      highlights,
    })
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const idParam = searchParams.get('id')
    const idsParam = searchParams.get('ids')

    let targetIds: string[] = []
    if (idParam) {
      targetIds = [idParam]
    } else if (idsParam) {
      targetIds = idsParam.split(',').map(s => s.trim()).filter(Boolean)
    } else {
      const body = await req.json().catch(() => null)
      if (Array.isArray(body?.highlightIds)) {
        targetIds = body.highlightIds.filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)
      } else if (typeof body?.highlightId === 'string' && body.highlightId) {
        targetIds = [body.highlightId]
      }
    }

    if (targetIds.length === 0) {
      return NextResponse.json({ error: 'Missing highlightId.' }, { status: 400 })
    }

    const { data: deletedRows, error } = await supabase
      .from('highlights')
      .delete()
      .in('id', targetIds)
      .eq('user_id', user.id)
      .select('id')

    if (error) {
      return NextResponse.json(
        { error: formatDatabaseError('highlights/DELETE', 'Failed to delete highlight.', error) },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      deletedIds: (deletedRows || []).map(r => r.id),
    })
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

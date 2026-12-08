import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateStudyPlanRequestSchema } from '@/lib/schemas/study-tools'
import { generateExamStudyPlanAI } from '@/lib/ai/study-tools-generator'
import { formatDatabaseError } from '@/lib/supabase/db-error'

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

    if (!documentId) {
      return NextResponse.json({ error: 'Document ID is required.' }, { status: 400 })
    }

    const { data: cached } = await supabase
      .from('study_summaries')
      .select('content')
      .eq('user_id', user.id)
      .eq('document_id', documentId)
      .eq('tool_type', 'plan')
      .maybeSingle()

    return NextResponse.json({ plan: cached?.content || null })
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
    const parsed = generateStudyPlanRequestSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid request parameters.' },
        { status: 400 }
      )
    }

    const { documentId, examDate, hoursPerDay } = parsed.data

    // 1. Check document ownership
    const { data: doc, error: docError } = await supabase
      .from('documents')
      .select('id, name')
      .eq('id', documentId)
      .eq('user_id', user.id)
      .single()

    if (docError || !doc) {
      return NextResponse.json({ error: 'Document not found or access denied.' }, { status: 404 })
    }

    // 2. Fetch pages
    const { data: pages } = await supabase
      .from('document_pages')
      .select('page_number, content')
      .eq('document_id', documentId)
      .eq('user_id', user.id)
      .order('page_number', { ascending: true })

    const planPayload = await generateExamStudyPlanAI(doc.name, pages || [], examDate, hoursPerDay)

    // 3. Upsert cached plan
    const { error: upsertErr } = await supabase.from('study_summaries').upsert(
      {
        user_id: user.id,
        document_id: documentId,
        tool_type: 'plan',
        content: planPayload,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,document_id,tool_type' }
    )

    if (upsertErr) {
      return NextResponse.json(
        { error: formatDatabaseError('study-tools/plan', 'Failed to save study plan to database.', upsertErr) },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, plan: planPayload })
  } catch {
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

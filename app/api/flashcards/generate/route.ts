import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { flashcardGenerationRequestSchema } from '@/lib/schemas/flashcard'
import { generateFlashcardsWithRetry } from '@/lib/ai/flashcard-generator'
import { checkAndIncrementDailyUsage } from '@/lib/ai/rate-limiter'
import { formatDatabaseError } from '@/lib/supabase/db-error'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = flashcardGenerationRequestSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 })
    }

    const { documentId, difficulty, count } = parsed.data

    // 1. Ownership check
    const { data: doc, error: docErr } = await supabase
      .from('documents')
      .select('id, name')
      .eq('id', documentId)
      .eq('user_id', user.id)
      .single()

    if (docErr || !doc) {
      return NextResponse.json({ error: 'Document not found or access denied.' }, { status: 403 })
    }

    // 2. Rate limit check
    const rateCheck = await checkAndIncrementDailyUsage(supabase, user.id, 50)
    if (!rateCheck.allowed) {
      return NextResponse.json({ error: rateCheck.error }, { status: 429 })
    }

    // 3. Fetch pages
    const { data: pagesData } = await supabase
      .from('document_pages')
      .select('page_number, content')
      .eq('document_id', documentId)
      .eq('user_id', user.id)
      .order('page_number', { ascending: true })

    if (!pagesData || pagesData.length === 0) {
      return NextResponse.json({ error: 'Document contains no parsed pages.' }, { status: 400 })
    }

    const pages = pagesData.map(p => ({
      pageNumber: p.page_number,
      content: p.content,
    }))

    // 4. Generate with AI
    const genResult = await generateFlashcardsWithRetry(doc.name, pages, difficulty, count)
    if (!genResult.success || !genResult.data) {
      return NextResponse.json(
        { error: genResult.error || 'Failed to generate flashcards.' },
        { status: 500 }
      )
    }

    // 5. Insert flashcards into database
    const payload = genResult.data.flashcards.map(f => ({
      document_id: documentId,
      user_id: user.id,
      front_question: f.frontQuestion,
      back_answer: f.backAnswer,
      topic: f.topic || 'General',
      source_page: f.sourcePage || 1,
      difficulty: f.difficulty || difficulty,
      interval_days: 1,
      review_count: 0,
      next_due: new Date().toISOString(),
    }))

    const { data: inserted, error: insertErr } = await supabase
      .from('flashcards')
      .insert(payload)
      .select()

    if (insertErr) {
      return NextResponse.json(
        { error: formatDatabaseError('flashcards/generate', 'Failed to save flashcards.', insertErr) },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, flashcards: inserted || [] })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

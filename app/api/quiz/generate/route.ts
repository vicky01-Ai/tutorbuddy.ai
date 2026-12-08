import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { quizGenerationRequestSchema } from '@/lib/schemas/quiz'
import { generateQuizWithRetry } from '@/lib/ai/quiz-generator'
import { analyzeWeakTopics } from '@/lib/quiz/weak-topics'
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
    const parsed = quizGenerationRequestSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 })
    }

    const { documentId, difficulty, questionCount, weakTopicsOnly } = parsed.data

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

    // 3. Fetch document pages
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

    // 4. Handle weak topics if requested
    let weakTopics: string[] | undefined
    if (weakTopicsOnly) {
      const { data: attempts } = await supabase
        .from('quiz_attempts')
        .select('answers')
        .eq('document_id', documentId)
        .eq('user_id', user.id)

      const allAnswers: Array<{ topic: string; isCorrect: boolean }> = []
      if (attempts) {
        for (const att of attempts) {
          if (Array.isArray(att.answers)) {
            for (const a of att.answers) {
              allAnswers.push({ topic: a.topic, isCorrect: Boolean(a.is_correct) })
            }
          }
        }
      }

      const analyzed = analyzeWeakTopics(allAnswers)
      if (analyzed.weakTopics.length > 0) {
        weakTopics = analyzed.weakTopics
      }
    }

    // 5. Generate with AI & Zod validation
    const genResult = await generateQuizWithRetry(
      doc.name,
      pages,
      difficulty,
      questionCount,
      weakTopics
    )

    if (!genResult.success || !genResult.data) {
      return NextResponse.json(
        { error: genResult.error || 'Failed to generate quiz.' },
        { status: 500 }
      )
    }

    // 6. Save generated quiz to Supabase
    const { data: savedQuiz, error: saveErr } = await supabase
      .from('quizzes')
      .insert({
        document_id: documentId,
        user_id: user.id,
        title: genResult.data.title,
        difficulty,
        questions: genResult.data.questions,
      })
      .select()
      .single()

    if (saveErr || !savedQuiz) {
      return NextResponse.json(
        { error: formatDatabaseError('quiz/generate', 'Failed to save quiz to database.', saveErr) },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true, quiz: savedQuiz })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

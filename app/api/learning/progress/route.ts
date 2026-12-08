import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { analyzeWeakTopics } from '@/lib/quiz/weak-topics'
import { calculateLevelMilestone } from '@/lib/dashboard/analytics'

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const documentId = searchParams.get('documentId')

    let attemptsQuery = supabase
      .from('quiz_attempts')
      .select('score, total_questions, answers')
      .eq('user_id', user.id)
      .order('completed_at', { ascending: false })
      .limit(20)

    let flashcardsQuery = supabase
      .from('flashcards')
      .select('id, topic, rating, next_due')
      .eq('user_id', user.id)

    let notesQuery = supabase
      .from('notes')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)

    if (documentId && documentId !== 'general') {
      attemptsQuery = attemptsQuery.eq('document_id', documentId)
      flashcardsQuery = flashcardsQuery.eq('document_id', documentId)
      notesQuery = notesQuery.eq('document_id', documentId)
    }

    const [profileRes, docRes, attemptsRes, flashcardsRes, notesRes] = await Promise.all([
      supabase.from('profiles').select('xp').eq('id', user.id).maybeSingle(),
      documentId && documentId !== 'general'
        ? supabase
            .from('documents')
            .select('id, name, page_count, studied_pages')
            .eq('id', documentId)
            .eq('user_id', user.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      attemptsQuery,
      flashcardsQuery,
      notesQuery,
    ])

    const doc = docRes.data
    const pageCount = Math.max(1, doc?.page_count || 1)
    const studiedCount = Array.isArray(doc?.studied_pages) ? doc.studied_pages.length : 0
    const completionPercent = doc ? Math.min(100, Math.round((studiedCount / pageCount) * 100)) : 0

    const attempts = attemptsRes.data || []
    let totalQuestions = 0
    let totalCorrect = 0
    const flatAnswers: Array<{ topic: string; isCorrect: boolean }> = []

    for (const att of attempts) {
      totalQuestions += att.total_questions || 0
      totalCorrect += att.score || 0
      if (Array.isArray(att.answers)) {
        for (const a of att.answers) {
          flatAnswers.push({
            topic: a.topic || 'General',
            isCorrect: Boolean(a.is_correct),
          })
        }
      }
    }

    const quizAccuracyPercent =
      totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0
    const { topicStats, weakTopics } = analyzeWeakTopics(flatAnswers)
    const masteredTopics = Object.values(topicStats)
      .filter(t => !t.isWeak)
      .map(t => t.topic)

    const nowIso = new Date().toISOString()
    const flashcards = flashcardsRes.data || []
    const flashcardsMastered = flashcards.filter(f => f.rating === 'knew_it').length
    const flashcardsDue = flashcards.filter(f => !f.next_due || f.next_due <= nowIso).length
    const flashcardReviewTopics = Array.from(
      new Set(
        flashcards
          .filter(f => f.rating === 'needs_review' && f.topic)
          .map(f => String(f.topic))
      )
    )

    const combinedWeakTopics = Array.from(new Set([...weakTopics, ...flashcardReviewTopics])).slice(0, 6)
    const xp = profileRes.data?.xp || 0
    const levelMilestone = calculateLevelMilestone(xp)
    const notesCount = notesRes.count || 0

    let recommendedAction = 'Ask TutorBuddy a question or generate Practice Questions to test your mastery.'
    if (combinedWeakTopics.length > 0) {
      recommendedAction = `Focus next on weak topics: ${combinedWeakTopics.slice(0, 2).join(', ')}.`
    } else if (flashcardsDue > 0) {
      recommendedAction = `Review ${flashcardsDue} due flashcard${flashcardsDue === 1 ? '' : 's'} to lock in long-term retention.`
    } else if (attempts.length === 0) {
      recommendedAction = 'Take a quick 5-question Quiz to benchmark your current understanding.'
    }

    return NextResponse.json({
      xp,
      levelMilestone,
      documentProgress: doc
        ? {
            documentId: doc.id,
            name: doc.name,
            studiedPages: studiedCount,
            totalPages: pageCount,
            completionPercent,
          }
        : null,
      quizStats: {
        attemptsCount: attempts.length,
        accuracyPercent: quizAccuracyPercent,
        masteredTopics,
        weakTopics: combinedWeakTopics,
      },
      flashcardsStats: {
        total: flashcards.length,
        mastered: flashcardsMastered,
        due: flashcardsDue,
      },
      notesCount,
      recommendedAction,
    })
  } catch {
    return NextResponse.json({ error: 'Failed to load learning progress.' }, { status: 500 })
  }
}

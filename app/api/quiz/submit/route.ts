import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { quizAttemptSubmissionSchema, type QuizQuestion } from '@/lib/schemas/quiz'
import { formatDatabaseError } from '@/lib/supabase/db-error'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = quizAttemptSubmissionSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 })
    }

    const { quizId, documentId, answers } = parsed.data

    // 1. Fetch quiz to evaluate correct answers
    const { data: quiz, error: quizErr } = await supabase
      .from('quizzes')
      .select('*')
      .eq('id', quizId)
      .eq('user_id', user.id)
      .single()

    if (quizErr || !quiz) {
      return NextResponse.json({ error: 'Quiz not found or unauthorized.' }, { status: 404 })
    }

    const questions = (quiz.questions || []) as QuizQuestion[]
    let score = 0
    const processedAnswers = answers.map(ans => {
      const q = questions.find(item => item.id === ans.questionId)
      const isCorrect = q ? q.correctOption === ans.selectedOption : false
      if (isCorrect) score += 1
      return {
        question_id: ans.questionId,
        selected_option: ans.selectedOption,
        is_correct: isCorrect,
        topic: ans.topic || q?.topic || 'General',
      }
    })

    const totalQuestions = questions.length || answers.length || 1
    const xpEarned = score * 20 // 20 XP per correct question

    // 2. Save quiz attempt
    const { data: attempt, error: attemptErr } = await supabase
      .from('quiz_attempts')
      .insert({
        quiz_id: quizId,
        document_id: documentId,
        user_id: user.id,
        score,
        total_questions: totalQuestions,
        answers: processedAnswers,
        xp_earned: xpEarned,
      })
      .select()
      .single()

    if (attemptErr) {
      return NextResponse.json(
        { error: formatDatabaseError('quiz/submit', 'Failed to record quiz attempt.', attemptErr) },
        { status: 500 }
      )
    }

    // 3. Update user profile XP
    if (xpEarned > 0) {
      try {
        const { data: profile } = await supabase
          .from('profiles')
          .select('xp')
          .eq('id', user.id)
          .single()

        const currentXp = profile?.xp || 0
        await supabase
          .from('profiles')
          .update({ xp: currentXp + xpEarned })
          .eq('id', user.id)
      } catch {}
    }

    return NextResponse.json({
      success: true,
      score,
      totalQuestions,
      xpEarned,
      percentage: Math.round((score / totalQuestions) * 100),
      attempt,
    })
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

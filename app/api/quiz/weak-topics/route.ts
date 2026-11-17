import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { analyzeWeakTopics } from '@/lib/quiz/weak-topics'

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const documentId = searchParams.get('documentId')

    if (!documentId) {
      return NextResponse.json({ error: 'Missing documentId.' }, { status: 400 })
    }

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
            allAnswers.push({
              topic: a.topic || 'General',
              isCorrect: Boolean(a.is_correct),
            })
          }
        }
      }
    }

    const { topicStats, weakTopics } = analyzeWeakTopics(allAnswers)
    return NextResponse.json({ topicStats, weakTopics })
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

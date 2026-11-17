import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const documentId = searchParams.get('documentId')
    const dueOnly = searchParams.get('dueOnly') === 'true'
    const difficulty = searchParams.get('difficulty')

    if (!documentId) {
      return NextResponse.json({ error: 'Missing documentId.' }, { status: 400 })
    }

    let query = supabase
      .from('flashcards')
      .select('*')
      .eq('document_id', documentId)
      .eq('user_id', user.id)

    if (dueOnly) {
      query = query.lte('next_due', new Date().toISOString())
    }

    if (difficulty && ['easy', 'medium', 'hard'].includes(difficulty)) {
      query = query.eq('difficulty', difficulty)
    }

    const { data: flashcards, error } = await query.order('created_at', { ascending: true })

    if (error) {
      return NextResponse.json({ flashcards: [] })
    }

    return NextResponse.json({ flashcards: flashcards || [] })
  } catch {
    return NextResponse.json({ flashcards: [] })
  }
}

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

    if (!documentId) {
      return NextResponse.json({ error: 'Missing documentId.' }, { status: 400 })
    }

    const { data: highlights, error } = await supabase
      .from('highlights')
      .select('*')
      .eq('document_id', documentId)
      .eq('user_id', user.id)
      .order('page_number', { ascending: true })

    if (error) {
      return NextResponse.json({ highlights: [] })
    }

    return NextResponse.json({ highlights: highlights || [] })
  } catch {
    return NextResponse.json({ highlights: [] })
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
    const { documentId, pageNumber, text, color, rects } = body

    if (!documentId || !pageNumber || !text || !color) {
      return NextResponse.json({ error: 'Invalid highlight payload.' }, { status: 400 })
    }

    const { data: highlight, error } = await supabase
      .from('highlights')
      .insert({
        document_id: documentId,
        user_id: user.id,
        page_number: pageNumber,
        text,
        color,
        rects: rects || [],
      })
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: 'Failed to save highlight.' }, { status: 500 })
    }

    return NextResponse.json({ success: true, highlight })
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

    const body = await req.json()
    const { highlightId } = body

    if (!highlightId) {
      return NextResponse.json({ error: 'Missing highlightId.' }, { status: 400 })
    }

    const { error } = await supabase
      .from('highlights')
      .delete()
      .eq('id', highlightId)
      .eq('user_id', user.id)

    if (error) {
      return NextResponse.json({ error: 'Failed to delete highlight.' }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

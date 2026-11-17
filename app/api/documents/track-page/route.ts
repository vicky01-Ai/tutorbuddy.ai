import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { documentId, pageNumber } = await req.json()

    if (!documentId || typeof pageNumber !== 'number' || pageNumber <= 0) {
      return NextResponse.json({ error: 'Invalid parameters.' }, { status: 400 })
    }

    // Fetch existing studied_pages
    const { data: doc, error: fetchErr } = await supabase
      .from('documents')
      .select('studied_pages, page_count')
      .eq('id', documentId)
      .eq('user_id', user.id)
      .single()

    if (fetchErr || !doc) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 })
    }

    const currentPages = doc.studied_pages || []
    if (!currentPages.includes(pageNumber)) {
      const updatedPages = [...currentPages, pageNumber].sort((a, b) => a - b)
      await supabase
        .from('documents')
        .update({ studied_pages: updatedPages })
        .eq('id', documentId)
        .eq('user_id', user.id)

      return NextResponse.json({
        success: true,
        studiedPages: updatedPages,
        percentStudied: Math.min(100, Math.round((updatedPages.length / (doc.page_count || 1)) * 100)),
      })
    }

    return NextResponse.json({ success: true, studiedPages: currentPages })
  } catch {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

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

    const { data: messages, error } = await supabase
      .from('chat_messages')
      .select('id, role, content, citations, created_at')
      .eq('document_id', documentId)
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })

    if (error) {
      return NextResponse.json({ messages: [] })
    }

    const formatted = (messages || []).map(row => {
      let pages: number[] = []
      let matchType: 'full' | 'partial' | 'none' = 'full'

      if (Array.isArray(row.citations)) {
        pages = row.citations.filter((c: unknown) => typeof c === 'number')
        if (
          pages.length === 0 ||
          row.content.includes('Ye topic aapke document me nahi mila') ||
          row.content.includes('This topic was not found')
        ) {
          matchType = 'none'
        } else if (
          row.content.includes('Aur asaan bhasha me') ||
          row.content.includes('Bahar ke gyaan se') ||
          row.content.includes('In Simpler Terms')
        ) {
          matchType = 'partial'
        } else {
          matchType = 'full'
        }
      } else if (row.citations && typeof row.citations === 'object') {
        const citObj = row.citations as { pages?: number[]; matchType?: 'full' | 'partial' | 'none' }
        pages = Array.isArray(citObj.pages) ? citObj.pages : []
        matchType = citObj.matchType || (pages.length > 0 ? 'full' : 'none')
      }

      return {
        id: row.id,
        role: row.role,
        content: row.content,
        citations: pages,
        matchType,
        created_at: row.created_at,
      }
    })

    return NextResponse.json({ messages: formatted })
  } catch {
    return NextResponse.json({ messages: [] })
  }
}

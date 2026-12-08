import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { retrieveRelevantDocumentContext } from '@/lib/ai/rag'
import { loadOrBuildDocumentChunks } from '@/lib/parsers/index-persistence'
import type { DocumentContextPage } from '@/lib/ai/prompts'

const searchSchema = z.object({
  documentId: z.string().uuid('Invalid document ID.'),
  query: z.string().trim().min(1, 'Search query is required.').max(500),
  topK: z.number().int().min(1).max(20).optional(),
})

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = searchSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid search query.' },
        { status: 400 }
      )
    }

    const { documentId, query, topK = 8 } = parsed.data

    const [docRes, pagesRes] = await Promise.all([
      supabase
        .from('documents')
        .select('id, name')
        .eq('id', documentId)
        .eq('user_id', user.id)
        .single(),
      supabase
        .from('document_pages')
        .select('page_number, content')
        .eq('document_id', documentId)
        .eq('user_id', user.id)
        .order('page_number', { ascending: true }),
    ])

    if (docRes.error || !docRes.data) {
      return NextResponse.json({ error: 'Document not found or access denied.' }, { status: 404 })
    }

    const pages: DocumentContextPage[] = (pagesRes.data || []).map(p => ({
      pageNumber: p.page_number,
      content: p.content,
    }))

    const chunks = await loadOrBuildDocumentChunks({
      supabase,
      documentId,
      userId: user.id,
      pages,
    })

    const ragResult = await retrieveRelevantDocumentContext({
      query,
      pages,
      chunks,
      topK,
    })

    return NextResponse.json({
      hits: ragResult.hits,
      matchLevel: ragResult.matchLevel,
      usedEmbeddings: ragResult.usedEmbeddings,
      totalChunksIndexed: chunks.length,
    })
  } catch {
    return NextResponse.json({ error: 'Failed to search document.' }, { status: 500 })
  }
}

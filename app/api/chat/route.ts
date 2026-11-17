import { NextRequest, NextResponse } from 'next/server'
import { streamText } from 'ai'
import { createClient } from '@/lib/supabase/server'
import { getLLMModel } from '@/lib/ai/provider'
import {
  analyzeQueryRelevance,
  buildTutorSystemPrompt,
  extractCitations,
  type DocumentContextPage,
} from '@/lib/ai/prompts'
import { checkAndIncrementDailyUsage } from '@/lib/ai/rate-limiter'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 })
    }

    const body = await req.json()
    const { documentId, messages } = body

    if (!documentId || !Array.isArray(messages) || messages.length === 0) {
      return NextResponse.json({ error: 'Invalid request parameters.' }, { status: 400 })
    }

    // 1. Verify user owns the requested document
    const { data: document, error: docError } = await supabase
      .from('documents')
      .select('id, name')
      .eq('id', documentId)
      .eq('user_id', user.id)
      .single()

    if (docError || !document) {
      return NextResponse.json(
        { error: 'Document not found or access denied.' },
        { status: 403 }
      )
    }

    // 2. Fetch document pages
    const { data: pagesData } = await supabase
      .from('document_pages')
      .select('page_number, content')
      .eq('document_id', documentId)
      .eq('user_id', user.id)
      .order('page_number', { ascending: true })

    const pages: DocumentContextPage[] = (pagesData || []).map(p => ({
      pageNumber: p.page_number,
      content: p.content,
    }))

    // 3. Extract last user message & check rate limit
    const lastUserMessage = [...messages].reverse().find(m => m.role === 'user')
    const userPrompt = lastUserMessage?.content || ''

    const rateCheck = await checkAndIncrementDailyUsage(supabase, user.id, userPrompt.length)
    if (!rateCheck.allowed) {
      return NextResponse.json({ error: rateCheck.error }, { status: 429 })
    }

    // 4. Save user message to chat_messages table
    try {
      await supabase.from('chat_messages').insert({
        document_id: documentId,
        user_id: user.id,
        role: 'user',
        content: userPrompt,
        citations: [],
      })
    } catch {}

    // 5. Document-First Relevance Check & System Prompt
    const analysis = analyzeQueryRelevance(userPrompt, pages)
    const { matchLevel, contextXml, relevantPages } = analysis
    const systemPrompt = buildTutorSystemPrompt(document.name, contextXml, matchLevel)

    // 6. Get configured LLM provider
    let llm
    try {
      llm = getLLMModel()
    } catch (providerError: unknown) {
      const msg = providerError instanceof Error ? providerError.message : 'AI Provider Error'
      return NextResponse.json({ error: msg }, { status: 503 })
    }

    // 7. Stream response with Vercel AI SDK
    const result = streamText({
      model: llm.model,
      system: systemPrompt,
      messages: messages.map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      onFinish: async ({ text }) => {
        // Save assistant reply with citations & match metadata to chat_messages table
        const citations = extractCitations(text)
        let finalMatch = matchLevel
        if (
          citations.length === 0 ||
          text.startsWith('Ye topic aapke document me nahi mila') ||
          text.startsWith('This topic was not found')
        ) {
          finalMatch = 'none'
        } else if (
          matchLevel === 'partial' ||
          text.includes('Aur asaan bhasha me') ||
          text.includes('Bahar ke gyaan se') ||
          text.includes('In Simpler Terms')
        ) {
          finalMatch = citations.length > 0 ? 'partial' : 'none'
        }

        try {
          await supabase.from('chat_messages').insert({
            document_id: documentId,
            user_id: user.id,
            role: 'assistant',
            content: text,
            citations: {
              pages: citations,
              matchType: finalMatch,
            },
          })
        } catch {}
      },
    })

    return result.toTextStreamResponse({
      headers: {
        'x-document-match': matchLevel,
        'x-relevant-pages': JSON.stringify(relevantPages.map(p => p.pageNumber)),
      },
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

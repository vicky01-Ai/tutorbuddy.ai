import { NextRequest, NextResponse } from 'next/server'
import { streamText } from 'ai'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getLLMModel, resolveChatProvider } from '@/lib/ai/provider'
import { streamOpenAIResponse } from '@/lib/ai/openai-responses'
import {
  buildDocumentContextXml,
  buildTutorSystemPrompt,
  extractCitations,
  type DocumentContextPage,
  type DocumentMatchLevel,
} from '@/lib/ai/prompts'
import { retrieveRelevantDocumentContext } from '@/lib/ai/rag'
import { loadOrBuildDocumentChunks } from '@/lib/parsers/index-persistence'
import type { IndexedDocumentChunk } from '@/lib/parsers/document-indexer'
import {
  executeTutorToolCall,
  selectToolsForQuery,
  type ChatAttachmentInput,
} from '@/lib/ai/tools'
import { analyzeWeakTopics } from '@/lib/quiz/weak-topics'
import { checkAndIncrementDailyUsage } from '@/lib/ai/rate-limiter'
import {
  deriveConversationTitle,
  generateConversationSummaryText,
  isMissingConversationSchemaError,
} from '@/lib/chat/conversations'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const attachmentSchema = z.object({
  kind: z.enum(['image', 'file']),
  name: z.string().trim().min(1).max(160),
  mimeType: z.string().trim().min(1).max(120),
  dataUrl: z.string().max(6_000_000).optional(),
  textContent: z.string().max(120_000).optional(),
})

const chatRequestSchema = z.object({
  documentId: z.string().nullable().optional(),
  conversationId: z.string().nullable().optional(),
  mode: z.enum(['document', 'general']).optional(),
  regenerate: z.boolean().optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      })
    )
    .min(1, 'At least one message is required.'),
  attachments: z.array(attachmentSchema).max(3).optional(),
  teachingLevel: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  model: z.string().trim().optional(),
})

function resolveFinalMatchLevel(
  text: string,
  initialMatch: DocumentMatchLevel,
  isGeneralMode: boolean
): {
  citations: number[]
  finalMatch: DocumentMatchLevel
} {
  if (isGeneralMode) {
    return { citations: [], finalMatch: 'none' }
  }

  const citations = extractCitations(text)
  let finalMatch = initialMatch

  if (
    citations.length === 0 ||
    text.startsWith('Ye topic aapke document me nahi mila') ||
    text.startsWith('This topic was not found')
  ) {
    finalMatch = 'none'
  } else if (
    initialMatch === 'partial' ||
    text.includes('Aur asaan bhasha me') ||
    text.includes('Bahar ke gyaan se') ||
    text.includes('In Simpler Terms')
  ) {
    finalMatch = citations.length > 0 ? 'partial' : 'none'
  }

  return { citations, finalMatch }
}

async function persistAssistantMessage(params: {
  supabase: Awaited<ReturnType<typeof createClient>>
  documentId: string | null
  conversationId: string | null
  userId: string
  text: string
  initialMatch: DocumentMatchLevel
  isGeneralMode: boolean
  modelName: string
  responseId: string | null
  allMessages: Array<{ role: 'user' | 'assistant'; content: string }>
  summarizedUpTo: number
  existingSummary: string
  documentName: string | null
}) {
  const { citations, finalMatch } = resolveFinalMatchLevel(
    params.text,
    params.initialMatch,
    params.isGeneralMode
  )

  try {
    const insertPayload: Record<string, unknown> = {
      document_id: params.documentId,
      user_id: params.userId,
      role: 'assistant',
      content: params.text,
      citations: {
        pages: citations,
        matchType: finalMatch,
      },
      model: params.modelName,
      response_id: params.responseId,
    }

    if (params.conversationId) {
      insertPayload.conversation_id = params.conversationId
    }

    const { error: msgErr } = await params.supabase.from('chat_messages').insert(insertPayload)

    if (msgErr && isMissingConversationSchemaError(msgErr) && params.documentId) {
      await params.supabase.from('chat_messages').insert({
        document_id: params.documentId,
        user_id: params.userId,
        role: 'assistant',
        content: params.text,
        citations: {
          pages: citations,
          matchType: finalMatch,
        },
      })
    } else if (msgErr) {
      console.error('[DB Error] chat/assistant-message:', msgErr.code, msgErr.message)
    }

    if (params.conversationId) {
      const updatedMsgs: Array<{ role: 'user' | 'assistant'; content: string }> = [
        ...params.allMessages,
        { role: 'assistant', content: params.text },
      ]
      const now = new Date().toISOString()
      let nextSummary = params.existingSummary
      let nextSummarizedUpTo = params.summarizedUpTo

      if (updatedMsgs.length - params.summarizedUpTo >= 10) {
        nextSummary = await generateConversationSummaryText({
          messages: updatedMsgs,
          existingSummary: params.existingSummary,
          documentName: params.documentName,
        })
        nextSummarizedUpTo = updatedMsgs.length
      }

      const { error: convUpdateErr } = await params.supabase
        .from('chat_conversations')
        .update({
          message_count: updatedMsgs.length,
          last_message_at: now,
          updated_at: now,
          summary: nextSummary,
          summarized_up_to: nextSummarizedUpTo,
        })
        .eq('id', params.conversationId)
        .eq('user_id', params.userId)

      if (convUpdateErr && !isMissingConversationSchemaError(convUpdateErr)) {
        console.error('[DB Error] chat/conversation-update:', convUpdateErr.code, convUpdateErr.message)
      }
    }
  } catch (err) {
    console.error('[DB Error] chat/assistant-message unexpected:', err)
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 })
    }

    const body = await req.json()
    const parsedBody = chatRequestSchema.safeParse(body)

    if (!parsedBody.success) {
      return NextResponse.json({ error: 'Invalid request parameters.' }, { status: 400 })
    }

    const {
      documentId,
      conversationId,
      mode,
      regenerate,
      messages,
      attachments = [],
      teachingLevel,
      model,
    } = parsedBody.data

    const isGeneralMode = mode === 'general' && (documentId === null || documentId === undefined)

    // Preserve strict validation: empty string documentId (or missing in document mode) -> 400
    if (!isGeneralMode && (!documentId || !documentId.trim())) {
      return NextResponse.json({ error: 'Invalid request parameters.' }, { status: 400 })
    }

    const activeDocumentId = isGeneralMode ? null : documentId!.trim()
    const activeConversationId =
      conversationId && UUID_REGEX.test(conversationId) ? conversationId : null

    const lastUserMessage = [...messages].reverse().find(m => m.role === 'user')
    const userPrompt = lastUserMessage?.content || ''

    if (!userPrompt.trim()) {
      return NextResponse.json({ error: 'Message content cannot be empty.' }, { status: 400 })
    }

    // 1. Parallelize document retrieval, conversation metadata, weak topics, and rate limit
    const [docRes, pagesRes, convRes, rateCheck, weakAttemptsRes] = await Promise.all([
      activeDocumentId
        ? supabase
            .from('documents')
            .select('id, name')
            .eq('id', activeDocumentId)
            .eq('user_id', user.id)
            .single()
        : Promise.resolve({ data: null, error: null }),
      activeDocumentId
        ? supabase
            .from('document_pages')
            .select('page_number, content')
            .eq('document_id', activeDocumentId)
            .eq('user_id', user.id)
            .order('page_number', { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      activeConversationId
        ? supabase
            .from('chat_conversations')
            .select('id, title, summary, summarized_up_to, message_count')
            .eq('id', activeConversationId)
            .eq('user_id', user.id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      checkAndIncrementDailyUsage(supabase, user.id, userPrompt.length),
      supabase
        .from('quiz_attempts')
        .select('answers')
        .eq('user_id', user.id)
        .order('completed_at', { ascending: false })
        .limit(8),
    ])

    const flatWeakAnswers: Array<{ topic: string; isCorrect: boolean }> = []
    if (Array.isArray(weakAttemptsRes?.data)) {
      for (const att of weakAttemptsRes.data) {
        if (Array.isArray(att.answers)) {
          for (const a of att.answers) {
            flatWeakAnswers.push({
              topic: a.topic || 'General',
              isCorrect: Boolean(a.is_correct),
            })
          }
        }
      }
    }
    const { weakTopics } = analyzeWeakTopics(flatWeakAnswers)

    let documentName = 'General AI Session'
    if (activeDocumentId) {
      if (docRes.error || !docRes.data) {
        return NextResponse.json(
          { error: 'Document not found or access denied.' },
          { status: 403 }
        )
      }
      documentName = docRes.data.name
    }

    if (!rateCheck.allowed) {
      return NextResponse.json({ error: rateCheck.error }, { status: 429 })
    }

    const conversationRow =
      convRes.error && isMissingConversationSchemaError(convRes.error) ? null : convRes.data
    const existingSummary = conversationRow?.summary || ''
    const summarizedUpTo = conversationRow?.summarized_up_to || 0

    // Auto-title generic "New Chat" thread on first question & delete trailing reply if regenerating
    if (activeConversationId && conversationRow) {
      if (conversationRow.title === 'New Chat' || conversationRow.message_count === 0) {
        const autoTitle = deriveConversationTitle(userPrompt)
        Promise.resolve(
          supabase
            .from('chat_conversations')
            .update({ title: autoTitle, updated_at: new Date().toISOString() })
            .eq('id', activeConversationId)
            .eq('user_id', user.id)
        ).catch(() => {})
      }

      if (regenerate) {
        const { data: latestAssistant } = await supabase
          .from('chat_messages')
          .select('id')
          .eq('conversation_id', activeConversationId)
          .eq('user_id', user.id)
          .eq('role', 'assistant')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()

        if (latestAssistant?.id) {
          await supabase
            .from('chat_messages')
            .delete()
            .eq('id', latestAssistant.id)
            .eq('user_id', user.id)
        }
      }
    }

    // Save user message asynchronously when not regenerating
    if (!regenerate && (activeDocumentId || activeConversationId)) {
      Promise.resolve(
        supabase
          .from('chat_messages')
          .insert({
            document_id: activeDocumentId,
            ...(activeConversationId ? { conversation_id: activeConversationId } : {}),
            user_id: user.id,
            role: 'user',
            content: userPrompt,
            citations: [],
          })
          .then(async ({ error }) => {
            if (error && isMissingConversationSchemaError(error) && activeDocumentId) {
              await supabase.from('chat_messages').insert({
                document_id: activeDocumentId,
                user_id: user.id,
                role: 'user',
                content: userPrompt,
                citations: [],
              })
            } else if (error) {
              console.error('[DB Error] chat/user-message:', error.code, error.message)
            }
          })
      ).catch(err => console.error('[DB Error] chat/user-message unexpected:', err))
    }

    const pages: DocumentContextPage[] = (pagesRes.data || []).map(p => ({
      pageNumber: p.page_number,
      content: p.content,
    }))

    // 2. Hybrid Semantic + Lexical RAG Relevance Check + Intelligent Tool Selection
    let indexedChunks: IndexedDocumentChunk[] = []
    const analysis =
      !isGeneralMode && activeDocumentId
        ? await (async () => {
            indexedChunks = await loadOrBuildDocumentChunks({
              supabase,
              documentId: activeDocumentId,
              userId: user.id,
              pages,
            })
            return retrieveRelevantDocumentContext({
              query: userPrompt,
              pages,
              chunks: indexedChunks,
              conversationHistory: messages,
              topK: 8,
            })
          })()
        : {
            matchLevel: 'none' as DocumentMatchLevel,
            relevantPages: [] as DocumentContextPage[],
            contextXml: buildDocumentContextXml([]),
          }

    const sanitizedAttachments: ChatAttachmentInput[] = attachments.map(a => ({
      kind: a.kind,
      name: a.name,
      mimeType: a.mimeType,
      dataUrl: a.dataUrl && a.dataUrl.startsWith('data:image/') ? a.dataUrl : undefined,
      textContent: a.textContent,
    }))

    const toolSelection = selectToolsForQuery({
      query: userPrompt,
      hasDocument: Boolean(!isGeneralMode && activeDocumentId),
      attachments: sanitizedAttachments,
    })

    const { matchLevel, contextXml, relevantPages } = analysis
    const resolvedLevel = teachingLevel || 'beginner'
    const systemPrompt = buildTutorSystemPrompt(documentName, contextXml, matchLevel, {
      query: userPrompt,
      conversationHistory: messages,
      conversationSummary: existingSummary,
      generalMode: isGeneralMode,
      teachingLevel: resolvedLevel,
      weakTopics,
    })

    // 3. Resolve configured AI Engine (Official OpenAI Responses API primary)
    let engine
    try {
      engine = resolveChatProvider(model)
    } catch (providerError: unknown) {
      const msg = providerError instanceof Error ? providerError.message : 'AI Provider Error'
      return NextResponse.json({ error: msg }, { status: 503 })
    }

    const baseHeaders = {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'x-ai-provider': engine.mode,
      'x-ai-model': engine.modelName,
      'x-document-match': matchLevel,
      'x-relevant-pages': JSON.stringify(relevantPages.map(p => p.pageNumber)),
      'x-tools-selected': JSON.stringify(toolSelection.selectedKinds),
      'x-teaching-level': resolvedLevel,
    }

    if (engine.mode === 'openai-responses') {
      const stream = await streamOpenAIResponse({
        instructions: systemPrompt,
        messages,
        model: engine.modelName,
        temperature: 0.45,
        safetyIdentifier: user.id,
        tools: toolSelection.openAiTools,
        attachments: sanitizedAttachments,
        onToolCall: (toolName, argsJson) =>
          executeTutorToolCall(toolName, argsJson, {
            pages,
            chunks: indexedChunks,
            attachments: sanitizedAttachments,
          }),
        signal: req.signal,
        onFinish: async ({ text, responseId, model: usedModel }) => {
          await persistAssistantMessage({
            supabase,
            documentId: activeDocumentId,
            conversationId: activeConversationId,
            userId: user.id,
            text,
            initialMatch: matchLevel,
            isGeneralMode,
            modelName: usedModel,
            responseId,
            allMessages: messages,
            summarizedUpTo,
            existingSummary,
            documentName: activeDocumentId ? documentName : null,
          })
        },
      })

      return new Response(stream, { headers: baseHeaders })
    }

    // 4. Fallback streaming when OPENAI_API_KEY is not yet configured
    const fileContextText = sanitizedAttachments
      .filter(a => a.kind === 'file' && a.textContent)
      .map(a => `\n\n<attached_file name="${a.name}">\n${a.textContent!.slice(0, 6000)}\n</attached_file>`)
      .join('')

    const llm = getLLMModel()
    const result = streamText({
      model: llm.model,
      system: systemPrompt,
      temperature: 0.45,
      abortSignal: req.signal,
      messages: messages.map((m, idx) => ({
        role: m.role,
        content:
          fileContextText && m.role === 'user' && idx === messages.length - 1
            ? `${m.content}${fileContextText}`
            : m.content,
      })),
      onFinish: async ({ text }) => {
        await persistAssistantMessage({
          supabase,
          documentId: activeDocumentId,
          conversationId: activeConversationId,
          userId: user.id,
          text,
          initialMatch: matchLevel,
          isGeneralMode,
          modelName: llm.modelName,
          responseId: null,
          allMessages: messages,
          summarizedUpTo,
          existingSummary,
          documentName: activeDocumentId ? documentName : null,
        })
      },
    })

    return result.toTextStreamResponse({
      headers: baseHeaders,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

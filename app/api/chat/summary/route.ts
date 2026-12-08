import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import {
  generateConversationSummaryText,
  isMissingConversationSchemaError,
} from '@/lib/chat/conversations'

const summaryRequestSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  documentId: z.string().uuid().optional().nullable(),
  documentName: z.string().optional().nullable(),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      })
    )
    .optional(),
})

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = summaryRequestSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid summary request.' }, { status: 400 })
    }

    const { conversationId, documentId, documentName, messages: clientMessages } = parsed.data
    let messagesToSummarize = clientMessages || []
    let existingSummary = ''

    if (conversationId) {
      const { data: conv } = await supabase
        .from('chat_conversations')
        .select('id, summary')
        .eq('id', conversationId)
        .eq('user_id', user.id)
        .maybeSingle()

      if (conv?.summary) existingSummary = conv.summary

      if (messagesToSummarize.length === 0) {
        const { data: dbMsgs } = await supabase
          .from('chat_messages')
          .select('role, content')
          .eq('conversation_id', conversationId)
          .eq('user_id', user.id)
          .order('created_at', { ascending: true })

        messagesToSummarize = (dbMsgs || [])
          .filter(m => m.role === 'user' || m.role === 'assistant')
          .map(m => ({
            role: m.role as 'user' | 'assistant',
            content: m.content,
          }))
      }
    } else if (documentId && messagesToSummarize.length === 0) {
      const { data: dbMsgs } = await supabase
        .from('chat_messages')
        .select('role, content')
        .eq('document_id', documentId)
        .eq('user_id', user.id)
        .order('created_at', { ascending: true })

      messagesToSummarize = (dbMsgs || [])
        .filter(m => m.role === 'user' || m.role === 'assistant')
        .map(m => ({
          role: m.role as 'user' | 'assistant',
          content: m.content,
        }))
    }

    const summary = await generateConversationSummaryText({
      messages: messagesToSummarize,
      existingSummary,
      documentName,
    })

    if (conversationId) {
      const { error: updateErr } = await supabase
        .from('chat_conversations')
        .update({
          summary,
          summarized_up_to: messagesToSummarize.length,
          updated_at: new Date().toISOString(),
        })
        .eq('id', conversationId)
        .eq('user_id', user.id)

      if (updateErr && !isMissingConversationSchemaError(updateErr)) {
        console.error('[DB Error] chat/summary update:', updateErr.code, updateErr.message)
      }
    }

    return NextResponse.json({ summary })
  } catch {
    return NextResponse.json({ error: 'Failed to summarize conversation.' }, { status: 500 })
  }
}

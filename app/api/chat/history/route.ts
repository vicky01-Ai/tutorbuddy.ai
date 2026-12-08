import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  formatChatMessageRow,
  isMissingConversationSchemaError,
} from '@/lib/chat/conversations'

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const conversationId = searchParams.get('conversationId')
    const documentId = searchParams.get('documentId')

    if (!conversationId && !documentId) {
      return NextResponse.json({ error: 'Missing conversationId or documentId.' }, { status: 400 })
    }

    // 1. Conversation-scoped load (Phase 3 multi-thread history)
    if (conversationId) {
      const { data: conv, error: convErr } = await supabase
        .from('chat_conversations')
        .select('id, document_id, title, summary, summarized_up_to, message_count, last_message_at, created_at, updated_at')
        .eq('id', conversationId)
        .eq('user_id', user.id)
        .maybeSingle()

      if (convErr && isMissingConversationSchemaError(convErr)) {
        return NextResponse.json({ messages: [], conversation: null, schemaReady: false })
      }

      if (!conv) {
        return NextResponse.json({ messages: [], conversation: null, schemaReady: true })
      }

      const { data: messages, error: msgErr } = await supabase
        .from('chat_messages')
        .select('id, role, content, citations, feedback, created_at')
        .eq('conversation_id', conversationId)
        .eq('user_id', user.id)
        .order('created_at', { ascending: true })

      if (msgErr) {
        if (isMissingConversationSchemaError(msgErr)) {
          return NextResponse.json({ messages: [], conversation: conv, schemaReady: false })
        }
        return NextResponse.json({ messages: [], conversation: conv, schemaReady: true })
      }

      return NextResponse.json({
        messages: (messages || []).map(formatChatMessageRow),
        conversation: conv,
        schemaReady: true,
      })
    }

    // 2. Document-level default load (uses most recent conversation if available, else legacy messages)
    let activeConversation = null
    if (documentId && documentId !== 'general') {
      const { data: latestConv, error: convErr } = await supabase
        .from('chat_conversations')
        .select('id, document_id, title, summary, summarized_up_to, message_count, last_message_at, created_at, updated_at')
        .eq('document_id', documentId)
        .eq('user_id', user.id)
        .order('last_message_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (!convErr && latestConv) {
        activeConversation = latestConv
      }
    }

    let query = supabase
      .from('chat_messages')
      .select('id, role, content, citations, feedback, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true })

    if (activeConversation) {
      query = query.eq('conversation_id', activeConversation.id)
    } else if (documentId === 'general') {
      query = query.is('document_id', null)
    } else if (documentId) {
      query = query.eq('document_id', documentId)
    }

    const { data: messages, error } = await query

    if (error) {
      // Retry without Phase 3 feedback column if migration 008 is not yet applied
      if (isMissingConversationSchemaError(error) && documentId && documentId !== 'general') {
        const { data: legacyMsgs } = await supabase
          .from('chat_messages')
          .select('id, role, content, citations, created_at')
          .eq('document_id', documentId)
          .eq('user_id', user.id)
          .order('created_at', { ascending: true })

        return NextResponse.json({
          messages: (legacyMsgs || []).map(formatChatMessageRow),
          conversation: null,
          schemaReady: false,
        })
      }
      return NextResponse.json({ messages: [], conversation: activeConversation })
    }

    return NextResponse.json({
      messages: (messages || []).map(formatChatMessageRow),
      conversation: activeConversation,
      schemaReady: true,
    })
  } catch {
    return NextResponse.json({ messages: [], conversation: null })
  }
}

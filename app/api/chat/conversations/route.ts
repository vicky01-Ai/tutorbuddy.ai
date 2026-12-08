import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import {
  deriveConversationTitle,
  isMissingConversationSchemaError,
} from '@/lib/chat/conversations'

const createConversationSchema = z.object({
  documentId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(120).optional(),
})

const renameConversationSchema = z.object({
  conversationId: z.string().uuid('Invalid conversation ID.'),
  title: z.string().trim().min(1, 'Conversation title cannot be empty.').max(120),
})

const deleteConversationSchema = z.object({
  conversationId: z.string().uuid('Invalid conversation ID.'),
})

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const documentId = searchParams.get('documentId')

    let query = supabase
      .from('chat_conversations')
      .select('id, document_id, title, summary, summarized_up_to, message_count, last_message_at, created_at, updated_at')
      .eq('user_id', user.id)
      .order('last_message_at', { ascending: false })
      .limit(50)

    if (documentId === 'general') {
      query = query.is('document_id', null)
    } else if (documentId) {
      query = query.eq('document_id', documentId)
    }

    const { data, error } = await query

    if (error) {
      if (isMissingConversationSchemaError(error)) {
        return NextResponse.json({ conversations: [], schemaReady: false })
      }
      return NextResponse.json({ error: 'Failed to load conversations.' }, { status: 500 })
    }

    return NextResponse.json({
      conversations: data || [],
      schemaReady: true,
    })
  } catch {
    return NextResponse.json({ conversations: [], schemaReady: false })
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({}))
    const parsed = createConversationSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid conversation payload.' }, { status: 400 })
    }

    const { documentId = null, title } = parsed.data

    if (documentId) {
      const { data: doc, error: docErr } = await supabase
        .from('documents')
        .select('id')
        .eq('id', documentId)
        .eq('user_id', user.id)
        .single()

      if (docErr || !doc) {
        return NextResponse.json({ error: 'Document not found or access denied.' }, { status: 403 })
      }
    }

    const cleanTitle = title ? deriveConversationTitle(title, 80) : 'New Chat'

    const { data, error } = await supabase
      .from('chat_conversations')
      .insert({
        user_id: user.id,
        document_id: documentId,
        title: cleanTitle,
      })
      .select('id, document_id, title, summary, summarized_up_to, message_count, last_message_at, created_at, updated_at')
      .single()

    if (error) {
      if (isMissingConversationSchemaError(error)) {
        return NextResponse.json({
          conversation: {
            id: `local_${Date.now()}`,
            document_id: documentId,
            title: cleanTitle,
            summary: '',
            summarized_up_to: 0,
            message_count: 0,
            last_message_at: new Date().toISOString(),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
          schemaReady: false,
        })
      }
      return NextResponse.json({ error: 'Failed to create conversation.' }, { status: 500 })
    }

    return NextResponse.json({ conversation: data, schemaReady: true }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await req.json()
    const parsed = renameConversationSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid rename payload.' },
        { status: 400 }
      )
    }

    const { conversationId, title } = parsed.data

    const { data, error } = await supabase
      .from('chat_conversations')
      .update({
        title: title.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', conversationId)
      .eq('user_id', user.id)
      .select('id, document_id, title, summary, summarized_up_to, message_count, last_message_at, created_at, updated_at')
      .single()

    if (error) {
      if (isMissingConversationSchemaError(error)) {
        return NextResponse.json({ renamed: true, schemaReady: false })
      }
      return NextResponse.json({ error: 'Could not rename conversation.' }, { status: 500 })
    }

    return NextResponse.json({ conversation: data, renamed: true, schemaReady: true })
  } catch {
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const queryId = searchParams.get('conversationId')
    const body = queryId ? { conversationId: queryId } : await req.json().catch(() => ({}))

    const parsed = deleteConversationSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Valid conversationId is required.' }, { status: 400 })
    }

    const { error } = await supabase
      .from('chat_conversations')
      .delete()
      .eq('id', parsed.data.conversationId)
      .eq('user_id', user.id)

    if (error) {
      if (isMissingConversationSchemaError(error)) {
        return NextResponse.json({ deleted: true, schemaReady: false })
      }
      return NextResponse.json({ error: 'Failed to delete conversation.' }, { status: 500 })
    }

    return NextResponse.json({ deleted: true, schemaReady: true })
  } catch {
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

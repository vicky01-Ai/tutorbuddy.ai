import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { isMissingConversationSchemaError } from '@/lib/chat/conversations'

const feedbackSchema = z.object({
  messageId: z.string().min(1, 'Message ID is required.'),
  feedback: z.enum(['up', 'down']).nullable(),
})

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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
    const parsed = feedbackSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid feedback payload.' }, { status: 400 })
    }

    const { messageId, feedback } = parsed.data

    // Client-generated IDs (streaming turns prior to reload) acknowledge locally cleanly
    if (!uuidPattern.test(messageId)) {
      return NextResponse.json({ ok: true, feedback, persisted: false })
    }

    const { error } = await supabase
      .from('chat_messages')
      .update({ feedback })
      .eq('id', messageId)
      .eq('user_id', user.id)

    if (error) {
      if (isMissingConversationSchemaError(error)) {
        return NextResponse.json({ ok: true, feedback, persisted: false, schemaReady: false })
      }
      return NextResponse.json({ error: 'Failed to save feedback.' }, { status: 500 })
    }

    return NextResponse.json({ ok: true, feedback, persisted: true, schemaReady: true })
  } catch {
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 })
  }
}

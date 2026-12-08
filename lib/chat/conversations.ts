import type { PostgrestErrorLike } from '@/lib/supabase/db-error'
import { generateUnifiedText } from '@/lib/ai/provider'

export type MessageFeedback = 'up' | 'down' | null

export interface ChatConversation {
  id: string
  user_id?: string
  document_id: string | null
  title: string
  summary: string
  summarized_up_to: number
  message_count: number
  last_message_at: string
  created_at: string
  updated_at: string
}

export interface FormattedChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations: number[]
  matchType: 'full' | 'partial' | 'none'
  feedback?: MessageFeedback
  created_at?: string
}

/**
 * Checks whether a Supabase error indicates that migration 008_conversations.sql
 * has not been applied yet, allowing API routes to gracefully fall back.
 */
export function isMissingConversationSchemaError(
  error: PostgrestErrorLike | null | undefined
): boolean {
  if (!error) return false
  const msg = (error.message || '').toLowerCase()
  return (
    error.code === 'PGRST204' ||
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    error.code === '42703' ||
    msg.includes('chat_conversations') ||
    msg.includes('conversation_id') ||
    msg.includes('feedback') ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  )
}

/**
 * Derives a clean, ChatGPT-style conversation title from the first user prompt.
 */
export function deriveConversationTitle(firstPrompt: string, maxLen: number = 48): string {
  const cleaned = firstPrompt
    .replace(/[`*_#>\[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!cleaned) return 'New Chat'
  if (cleaned.length <= maxLen) return cleaned

  const sliced = cleaned.slice(0, maxLen)
  const lastSpace = sliced.lastIndexOf(' ')
  return (lastSpace > 18 ? sliced.slice(0, lastSpace) : sliced).trim() + '...'
}

/**
 * Normalizes a raw `chat_messages` row into the frontend message shape.
 */
export function formatChatMessageRow(row: {
  id: string
  role: string
  content: string
  citations: unknown
  feedback?: string | null
  created_at?: string
}): FormattedChatMessage {
  let pages: number[] = []
  let matchType: 'full' | 'partial' | 'none' = 'full'

  if (Array.isArray(row.citations)) {
    pages = row.citations.filter((c): c is number => typeof c === 'number')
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
    const citObj = row.citations as {
      pages?: unknown[]
      matchType?: 'full' | 'partial' | 'none'
    }
    pages = Array.isArray(citObj.pages)
      ? citObj.pages.filter((c): c is number => typeof c === 'number')
      : []
    matchType = citObj.matchType || (pages.length > 0 ? 'full' : 'none')
  }

  const feedback: MessageFeedback =
    row.feedback === 'up' || row.feedback === 'down' ? row.feedback : null

  return {
    id: row.id,
    role: row.role === 'user' ? 'user' : 'assistant',
    content: row.content,
    citations: pages,
    matchType,
    feedback,
    created_at: row.created_at,
  }
}

/**
 * Generates a concise structured conversation summary from chat messages,
 * optionally extending an existing rolling summary.
 */
export async function generateConversationSummaryText(options: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
  existingSummary?: string
  documentName?: string | null
}): Promise<string> {
  const usable = options.messages.filter(m => m.content && m.content.trim().length > 0)
  if (usable.length === 0) {
    return 'No discussion to summarize yet.'
  }

  const transcript = usable
    .slice(-18)
    .map(m => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content.slice(0, 700)}`)
    .join('\n\n')

  const priorSection = options.existingSummary?.trim()
    ? `Previous summary:\n${options.existingSummary.trim()}\n\n`
    : ''

  const docContextNote = options.documentName
    ? `Study document: "${options.documentName}".`
    : 'General tutoring conversation.'

  try {
    const { text } = await generateUnifiedText({
      instructions:
        'You summarize student-tutor conversations accurately and concisely in 3-5 bullet points covering topics discussed, key answers/formulas/code established, and pending questions. Keep under 160 words.',
      prompt: `${docContextNote}\n\n${priorSection}Recent messages:\n${transcript}\n\nWrite a crisp updated conversation summary:`,
      temperature: 0.25,
    })

    if (text && text.trim().length > 0) {
      return text.trim()
    }
  } catch {
    // Graceful extractive fallback when AI credentials are unavailable
  }

  const userQuestions = usable
    .filter(m => m.role === 'user')
    .slice(-4)
    .map(m => `- ${m.content.replace(/\s+/g, ' ').trim().slice(0, 110)}`)

  return userQuestions.length > 0
    ? `Topics covered in this session:\n${userQuestions.join('\n')}`
    : 'Session summary ready once questions are asked.'
}

import OpenAI from 'openai'
import type {
  ResponseCreateParamsNonStreaming,
  ResponseCreateParamsStreaming,
  ResponseInput,
  ResponseInputContent,
  ResponseStreamEvent,
  Tool,
} from 'openai/resources/responses/responses'
import type { ChatAttachmentInput } from '@/lib/ai/tools'

export const DEFAULT_OPENAI_MODEL = 'gpt-4.1'
export const DEFAULT_OPENAI_REASONING_EFFORT = 'medium' as const
export type OpenAIReasoningEffort = 'low' | 'medium' | 'high'

export interface ConversationTurn {
  role: 'user' | 'assistant'
  content: string
}

export interface StreamOpenAIResponseOptions {
  instructions: string
  messages: ConversationTurn[]
  model?: string
  temperature?: number
  reasoningEffort?: OpenAIReasoningEffort
  maxOutputTokens?: number
  previousResponseId?: string
  safetyIdentifier?: string
  tools?: Tool[]
  attachments?: ChatAttachmentInput[]
  onToolCall?: (name: string, argsJson: string) => Promise<string>
  signal?: AbortSignal
  client?: OpenAI
  onFinish?: (result: {
    text: string
    responseId: string | null
    model: string
  }) => Promise<void> | void
}

export interface GenerateOpenAITextOptions {
  instructions?: string
  prompt: string
  model?: string
  temperature?: number
  reasoningEffort?: OpenAIReasoningEffort
  maxOutputTokens?: number
  client?: OpenAI
}

/**
 * Prevents importing or invoking OpenAI APIs from client-side browser bundles.
 */
export function assertServerOnly(): void {
  if (typeof window !== 'undefined' && !process.env.VITEST) {
    throw new Error('OpenAI Responses API client must only be executed on the server.')
  }
}

/**
 * Returns the configured OpenAI model ID for Responses API calls.
 */
export function getConfiguredOpenAIModel(override?: string): string {
  const candidate = override?.trim() || process.env.OPENAI_MODEL?.trim()
  return candidate && candidate.length > 0 ? candidate : DEFAULT_OPENAI_MODEL
}

/**
 * Identifies OpenAI reasoning models (o-series / gpt-5) whose Responses API
 * parameters use `reasoning.effort` rather than `temperature`.
 */
export function isReasoningModel(model: string): boolean {
  return /^(o1|o3|o4|gpt-5)/i.test(model.trim())
}

/**
 * Creates a server-side OpenAI SDK instance using process.env.OPENAI_API_KEY.
 */
export function getOpenAIClient(apiKeyOverride?: string): OpenAI {
  assertServerOnly()
  const apiKey = (apiKeyOverride ?? process.env.OPENAI_API_KEY)?.trim()
  if (!apiKey) {
    throw new Error(
      'OPENAI_API_KEY is not configured in .env.local. Please add your OpenAI API key to continue.'
    )
  }
  return new OpenAI({ apiKey })
}

/**
 * Normalizes chat history into bounded OpenAI Responses API input items while
 * preserving recent multi-turn follow-up context and optional image/file attachments.
 */
export function formatConversationInput(
  messages: ConversationTurn[],
  maxMessages: number = 24,
  maxTotalChars: number = 32000,
  attachments: ChatAttachmentInput[] = []
): ResponseInput {
  const recent = messages
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map(m => ({ role: m.role, content: m.content.trim() }))
    .filter(m => m.content.length > 0)
    .slice(-maxMessages)

  // Always retain at least the newest user turn, trimming older turns from the front if huge
  const selected: ConversationTurn[] = []
  let charBudget = 0
  for (let i = recent.length - 1; i >= 0; i--) {
    const item = recent[i]
    const nextSize = charBudget + item.content.length
    if (selected.length > 0 && nextSize > maxTotalChars) {
      break
    }
    selected.unshift(item)
    charBudget = nextSize
  }

  return selected.map((item, idx): ResponseInput[number] => {
    const isLastUser =
      item.role === 'user' &&
      idx === selected.length - 1 &&
      attachments.length > 0

    if (!isLastUser) {
      return {
        role: item.role,
        content: item.content,
      }
    }

    const parts: ResponseInputContent[] = []
    const fileSnippets = attachments
      .filter(a => a.kind === 'file' && a.textContent)
      .map(a => `<attached_file name="${a.name}">\n${a.textContent!.slice(0, 6000)}\n</attached_file>`)
      .join('\n\n')

    const combinedText = fileSnippets ? `${item.content}\n\n${fileSnippets}` : item.content
    parts.push({ type: 'input_text', text: combinedText })

    for (const att of attachments) {
      if (att.kind === 'image' && att.dataUrl && att.dataUrl.startsWith('data:image/')) {
        parts.push({
          type: 'input_image',
          image_url: att.dataUrl,
          detail: 'auto',
        })
      }
    }

    return {
      role: 'user',
      content: parts,
    }
  })
}

/**
 * Builds typed Responses API parameters with reasoning / temperature handling.
 */
export function buildResponseParams(options: {
  model: string
  instructions?: string
  input: string | ResponseInput
  temperature?: number
  reasoningEffort?: OpenAIReasoningEffort
  maxOutputTokens?: number
  previousResponseId?: string
  safetyIdentifier?: string
  tools?: Tool[]
}): Omit<ResponseCreateParamsBaseShape, 'stream'> {
  const reasoningEnabled = isReasoningModel(options.model)
  const effort =
    options.reasoningEffort ||
    ((process.env.OPENAI_REASONING_EFFORT?.trim() as OpenAIReasoningEffort | undefined) ??
      DEFAULT_OPENAI_REASONING_EFFORT)

  return {
    model: options.model,
    ...(options.instructions ? { instructions: options.instructions } : {}),
    input: options.input,
    ...(options.maxOutputTokens ? { max_output_tokens: options.maxOutputTokens } : {}),
    ...(options.previousResponseId ? { previous_response_id: options.previousResponseId } : {}),
    ...(options.safetyIdentifier ? { safety_identifier: options.safetyIdentifier } : {}),
    ...(options.tools && options.tools.length > 0 ? { tools: options.tools } : {}),
    ...(reasoningEnabled
      ? { reasoning: { effort } }
      : typeof options.temperature === 'number'
        ? { temperature: options.temperature }
        : {}),
  }
}

type ResponseCreateParamsBaseShape = ResponseCreateParamsNonStreaming

/**
 * Streams a tutor response directly from the official OpenAI Responses API,
 * handling multi-step tool calls (Math, Code Execution, Data Analysis, RAG, File Analysis, Web Search)
 * and invoking `onFinish` with the assembled text once complete.
 */
export async function streamOpenAIResponse(
  options: StreamOpenAIResponseOptions
): Promise<ReadableStream<Uint8Array>> {
  const client = options.client ?? getOpenAIClient()
  const model = getConfiguredOpenAIModel(options.model)
  const initialInput = formatConversationInput(options.messages, 24, 32000, options.attachments || [])

  const encoder = new TextEncoder()
  let activeStream: { controller?: AbortController } | null = null

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      let fullText = ''
      let responseId: string | null = options.previousResponseId || null
      let currentInput: string | ResponseInput = initialInput
      const MAX_TOOL_ROUNDS = 3

      try {
        for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
          if (options.signal?.aborted) break

          const params: ResponseCreateParamsStreaming = {
            ...buildResponseParams({
              model,
              instructions: options.instructions,
              input: currentInput,
              temperature: options.temperature ?? 0.45,
              reasoningEffort: options.reasoningEffort,
              maxOutputTokens: options.maxOutputTokens,
              previousResponseId: responseId || undefined,
              safetyIdentifier: options.safetyIdentifier,
              tools: options.tools,
            }),
            stream: true,
          }

          const stream = await client.responses.create(params, {
            signal: options.signal,
          })
          activeStream = stream as { controller?: AbortController }

          const pendingFunctionCalls: Array<{
            call_id: string
            name: string
            arguments: string
          }> = []

          for await (const event of stream as AsyncIterable<ResponseStreamEvent>) {
            if (options.signal?.aborted) break

            if (event.type === 'response.created') {
              responseId = event.response?.id || responseId
            } else if (event.type === 'response.output_text.delta') {
              const delta = event.delta || ''
              if (delta.length > 0) {
                fullText += delta
                controller.enqueue(encoder.encode(delta))
              }
            } else if (
              event.type === 'response.output_item.done' &&
              event.item?.type === 'function_call'
            ) {
              pendingFunctionCalls.push({
                call_id: event.item.call_id,
                name: event.item.name,
                arguments: event.item.arguments,
              })
            } else if (event.type === 'response.completed') {
              responseId = event.response?.id || responseId
              if (!fullText && event.response?.output_text && pendingFunctionCalls.length === 0) {
                fullText = event.response.output_text
                controller.enqueue(encoder.encode(fullText))
              }
            } else if (event.type === 'response.failed') {
              const reason = event.response?.error?.message || 'OpenAI response generation failed.'
              throw new Error(reason)
            } else if (event.type === 'error') {
              throw new Error(event.message || 'OpenAI streaming error.')
            }
          }

          if (pendingFunctionCalls.length === 0 || !options.onToolCall || round === MAX_TOOL_ROUNDS) {
            break
          }

          const toolOutputs = await Promise.all(
            pendingFunctionCalls.map(async call => ({
              type: 'function_call_output' as const,
              call_id: call.call_id,
              output: await options.onToolCall!(call.name, call.arguments),
            }))
          )

          currentInput = toolOutputs
        }

        if (fullText.trim().length > 0 && options.onFinish) {
          await options.onFinish({
            text: fullText,
            responseId,
            model,
          })
        }

        controller.close()
      } catch (err) {
        if (options.signal?.aborted) {
          if (fullText.trim().length > 0 && options.onFinish) {
            try {
              await options.onFinish({ text: fullText, responseId, model })
            } catch {}
          }
          controller.close()
          return
        }
        controller.error(err)
      }
    },
    cancel() {
      if (activeStream?.controller && !activeStream.controller.signal.aborted) {
        activeStream.controller.abort()
      }
    },
  })
}

/**
 * Executes a non-streaming OpenAI Responses API call for structured generators
 * (Quizzes, Flashcards, Summaries, Mind Maps, Study Plans).
 */
export async function generateOpenAIText(
  options: GenerateOpenAITextOptions
): Promise<{ text: string; responseId: string; model: string }> {
  const client = options.client ?? getOpenAIClient()
  const model = getConfiguredOpenAIModel(options.model)

  const params: ResponseCreateParamsNonStreaming = {
    ...buildResponseParams({
      model,
      instructions: options.instructions,
      input: options.prompt,
      temperature: options.temperature ?? 0.3,
      reasoningEffort: options.reasoningEffort,
      maxOutputTokens: options.maxOutputTokens,
    }),
    stream: false,
  }

  const response = await client.responses.create(params)
  return {
    text: response.output_text || '',
    responseId: response.id,
    model,
  }
}

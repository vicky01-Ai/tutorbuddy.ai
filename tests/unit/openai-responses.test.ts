// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  assertServerOnly,
  buildResponseParams,
  formatConversationInput,
  generateOpenAIText,
  getConfiguredOpenAIModel,
  getOpenAIClient,
  isReasoningModel,
  streamOpenAIResponse,
} from '@/lib/ai/openai-responses'
import { resolveChatProvider } from '@/lib/ai/provider'
import type OpenAI from 'openai'

describe('OpenAI Responses API Integration', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.resetModules()
    process.env = { ...originalEnv }
  })

  afterEach(() => {
    process.env = originalEnv
  })

  it('enforces server-only execution and throws clear error when OPENAI_API_KEY is missing', () => {
    expect(() => assertServerOnly()).not.toThrow()
    delete process.env.OPENAI_API_KEY
    expect(() => getOpenAIClient()).toThrowError(/OPENAI_API_KEY is not configured/)
  })

  it('resolves OpenAI Responses engine when OPENAI_API_KEY is set or LLM_PROVIDER=openai', () => {
    process.env.LLM_PROVIDER = 'openai'
    delete process.env.OPENAI_API_KEY
    expect(() => resolveChatProvider()).toThrowError(/OPENAI_API_KEY is not configured/)

    process.env.OPENAI_API_KEY = 'sk-test-12345'
    process.env.OPENAI_MODEL = 'gpt-4.1'
    const engine = resolveChatProvider()
    expect(engine.mode).toBe('openai-responses')
    expect(engine.provider).toBe('openai')
    expect(engine.modelName).toBe('gpt-4.1')
  })

  it('uses reasoning options for reasoning models and temperature for standard models', () => {
    expect(isReasoningModel('o4-mini')).toBe(true)
    expect(isReasoningModel('o3')).toBe(true)
    expect(isReasoningModel('gpt-5-mini')).toBe(true)
    expect(isReasoningModel('gpt-4.1')).toBe(false)
    expect(getConfiguredOpenAIModel()).toBe('gpt-4.1')

    const standardParams = buildResponseParams({
      model: 'gpt-4.1',
      instructions: 'Teach clearly.',
      input: [{ role: 'user', content: 'Hi' }],
      temperature: 0.45,
    })
    expect(standardParams.temperature).toBe(0.45)
    expect(standardParams.reasoning).toBeUndefined()

    const reasoningParams = buildResponseParams({
      model: 'o4-mini',
      instructions: 'Solve carefully.',
      input: [{ role: 'user', content: 'Prove P vs NP' }],
      temperature: 0.45,
      reasoningEffort: 'high',
    })
    expect(reasoningParams.reasoning).toEqual({ effort: 'high' })
    expect(reasoningParams.temperature).toBeUndefined()
  })

  it('formats multi-turn conversation history safely within bounds', () => {
    const formatted = formatConversationInput([
      { role: 'user', content: '   Explain binary search   ' },
      { role: 'assistant', content: 'Binary search splits a sorted array in half.' },
      { role: 'user', content: 'Write Python code for it' },
    ])

    expect(formatted).toHaveLength(3)
    expect(formatted[0]).toEqual({ role: 'user', content: 'Explain binary search' })
    expect(formatted[2]).toEqual({ role: 'user', content: 'Write Python code for it' })
  })

  it('streams output_text deltas from Responses API and calls onFinish with full response', async () => {
    async function* mockEventStream() {
      yield { type: 'response.created', response: { id: 'resp_test_1' } }
      yield { type: 'response.output_text.delta', delta: 'Hello ' }
      yield { type: 'response.output_text.delta', delta: 'from ' }
      yield { type: 'response.output_text.delta', delta: 'OpenAI!' }
      yield {
        type: 'response.completed',
        response: { id: 'resp_test_1', output_text: 'Hello from OpenAI!' },
      }
    }

    const createMock = vi.fn().mockResolvedValue(mockEventStream())
    const fakeClient = {
      responses: { create: createMock },
    } as unknown as OpenAI

    const onFinish = vi.fn()
    const stream = await streamOpenAIResponse({
      client: fakeClient,
      model: 'gpt-4.1',
      instructions: 'You are TutorBuddy AI.',
      messages: [
        { role: 'user', content: 'What is recursion?' },
        { role: 'assistant', content: 'A function calling itself.' },
        { role: 'user', content: 'Show an example' },
      ],
      onFinish,
    })

    const reader = stream.getReader()
    const decoder = new TextDecoder()
    let collected = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      collected += decoder.decode(value, { stream: true })
    }

    expect(collected).toBe('Hello from OpenAI!')
    expect(createMock).toHaveBeenCalledTimes(1)
    expect(onFinish).toHaveBeenCalledWith({
      text: 'Hello from OpenAI!',
      responseId: 'resp_test_1',
      model: 'gpt-4.1',
    })
  })

  it('generates structured text via non-streaming Responses API', async () => {
    const createMock = vi.fn().mockResolvedValue({
      id: 'resp_sync_1',
      output_text: '{"ok":true}',
    })
    const fakeClient = {
      responses: { create: createMock },
    } as unknown as OpenAI

    const result = await generateOpenAIText({
      client: fakeClient,
      model: 'gpt-4.1',
      prompt: 'Return JSON',
    })

    expect(result.text).toBe('{"ok":true}')
    expect(result.responseId).toBe('resp_sync_1')
    expect(result.model).toBe('gpt-4.1')
  })
})

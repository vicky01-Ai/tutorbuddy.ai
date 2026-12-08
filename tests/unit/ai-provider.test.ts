import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { getLLMModel } from '@/lib/ai/provider'

describe('getLLMModel provider abstraction', () => {
  const originalEnv = process.env

  beforeEach(() => {
    vi.resetModules()
    process.env = { ...originalEnv }
  })

  afterEach(() => {
    process.env = originalEnv
  })

  it('throws clear error when GEMINI_API_KEY is not configured', () => {
    process.env.LLM_PROVIDER = 'gemini'
    delete process.env.GEMINI_API_KEY
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY

    expect(() => getLLMModel()).toThrowError(/GEMINI_API_KEY is not configured/)
  })

  it('throws clear error when ANTHROPIC_API_KEY is not configured', () => {
    process.env.LLM_PROVIDER = 'anthropic'
    delete process.env.ANTHROPIC_API_KEY

    expect(() => getLLMModel()).toThrowError(/ANTHROPIC_API_KEY is not configured/)
  })

  it('initializes Gemini provider model when GEMINI_API_KEY is present', () => {
    process.env.LLM_PROVIDER = 'gemini'
    process.env.GEMINI_API_KEY = 'test_gemini_api_key'

    const result = getLLMModel()
    expect(result.provider).toBe('gemini')
    expect(result.modelName).toBe('gemini-flash-lite-latest')
  })

  it('initializes Anthropic provider model when ANTHROPIC_API_KEY is present', () => {
    process.env.LLM_PROVIDER = 'anthropic'
    process.env.ANTHROPIC_API_KEY = 'test_anthropic_api_key'

    const result = getLLMModel()
    expect(result.provider).toBe('anthropic')
    expect(result.modelName).toBe('claude-3-5-sonnet-20241022')
  })
})

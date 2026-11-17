import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createAnthropic } from '@ai-sdk/anthropic'
import type { LanguageModel } from 'ai'

export type LLMProviderType = 'gemini' | 'anthropic'

export interface ModelProviderResult {
  model: LanguageModel
  provider: LLMProviderType
  modelName: string
}

/**
 * Returns a configured Vercel AI SDK LanguageModel based on environment settings.
 */
export function getLLMModel(): ModelProviderResult {
  const provider = (process.env.LLM_PROVIDER || 'gemini').toLowerCase() as LLMProviderType

  if (provider === 'anthropic') {
    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey || apiKey.trim() === '') {
      throw new Error(
        'ANTHROPIC_API_KEY is not configured in .env.local. Please add your key to continue.'
      )
    }
    const anthropic = createAnthropic({ apiKey })
    return {
      model: anthropic('claude-3-5-sonnet-20241022'),
      provider: 'anthropic',
      modelName: 'claude-3-5-sonnet-20241022',
    }
  }

  // Default to Gemini
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY
  if (!apiKey || apiKey.trim() === '') {
    throw new Error(
      'GEMINI_API_KEY is not configured in .env.local. Please add your key to continue.'
    )
  }

  const google = createGoogleGenerativeAI({ apiKey })
  return {
    model: google('gemini-flash-lite-latest'),
    provider: 'gemini',
    modelName: 'gemini-flash-lite-latest',
  }
}

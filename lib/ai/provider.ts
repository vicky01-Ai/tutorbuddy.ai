import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createAnthropic } from '@ai-sdk/anthropic'
import { generateText, type LanguageModel } from 'ai'
import {
  generateOpenAIText,
  getConfiguredOpenAIModel,
} from '@/lib/ai/openai-responses'

export type LLMProviderType = 'openai' | 'gemini' | 'anthropic'

export interface ModelProviderResult {
  model: LanguageModel
  provider: Exclude<LLMProviderType, 'openai'>
  modelName: string
}

export interface ChatEngineResolution {
  mode: 'openai-responses' | 'vercel-ai'
  provider: LLMProviderType
  modelName: string
}

/**
 * Returns whether an OpenAI API key is configured on the server.
 */
export function isOpenAIConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY.trim().length > 0)
}

/**
 * Resolves the active AI backend engine for Chat and Generation.
 * Prioritizes official OpenAI Responses API when LLM_PROVIDER=openai or OPENAI_API_KEY is present.
 */
export function resolveChatProvider(modelOverride?: string): ChatEngineResolution {
  const configuredProvider = (process.env.LLM_PROVIDER || '').trim().toLowerCase()

  if (configuredProvider === 'openai') {
    if (!isOpenAIConfigured()) {
      throw new Error(
        'OPENAI_API_KEY is not configured in .env.local. Please add your OpenAI API key to continue.'
      )
    }
    return {
      mode: 'openai-responses',
      provider: 'openai',
      modelName: getConfiguredOpenAIModel(modelOverride),
    }
  }

  if (isOpenAIConfigured() && configuredProvider !== 'gemini-only' && configuredProvider !== 'anthropic-only') {
    return {
      mode: 'openai-responses',
      provider: 'openai',
      modelName: getConfiguredOpenAIModel(modelOverride),
    }
  }

  const legacy = getLLMModel()
  return {
    mode: 'vercel-ai',
    provider: legacy.provider,
    modelName: legacy.modelName,
  }
}

/**
 * Returns a configured Vercel AI SDK LanguageModel based on environment settings.
 * Preserved for Gemini / Anthropic compatibility and fallback generation.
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

  // Default / fallback to Gemini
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

/**
 * Unified non-streaming text generation helper used by Quiz, Flashcard, and Study Tool generators.
 * Uses OpenAI Responses API when configured, otherwise falls back to the configured Vercel AI model.
 */
export async function generateUnifiedText(options: {
  prompt: string
  instructions?: string
  temperature?: number
  modelOverride?: string
}): Promise<{ text: string; provider: LLMProviderType; modelName: string }> {
  const engine = resolveChatProvider(options.modelOverride)

  if (engine.mode === 'openai-responses') {
    const res = await generateOpenAIText({
      prompt: options.prompt,
      instructions: options.instructions,
      temperature: options.temperature,
      model: engine.modelName,
    })
    return {
      text: res.text,
      provider: 'openai',
      modelName: res.model,
    }
  }

  const llm = getLLMModel()
  const { text } = await generateText({
    model: llm.model,
    ...(options.instructions ? { system: options.instructions } : {}),
    prompt: options.prompt,
    ...(typeof options.temperature === 'number' ? { temperature: options.temperature } : {}),
  })

  return {
    text,
    provider: llm.provider,
    modelName: llm.modelName,
  }
}

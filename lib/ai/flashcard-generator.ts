import { generateUnifiedText } from '@/lib/ai/provider'
import { buildDocumentContextXml, type DocumentContextPage } from '@/lib/ai/prompts'
import { parseAiJsonWithSchema, selectPromptPages } from '@/lib/ai/json-helper'
import {
  generatedFlashcardsPayloadSchema,
  type GeneratedFlashcardsPayload,
} from '@/lib/schemas/flashcard'

/**
 * Generates an AI-grounded deck of flashcards from document pages with Zod validation and retry.
 */
export async function generateFlashcardsWithRetry(
  documentName: string,
  pages: DocumentContextPage[],
  difficulty: 'easy' | 'medium' | 'hard',
  count: number = 10
): Promise<{ success: boolean; data?: GeneratedFlashcardsPayload; error?: string }> {
  const sampledPages = selectPromptPages(pages, 24)
  const contextXml = buildDocumentContextXml(sampledPages)

  const basePrompt = `You are an expert tutor creating a high-yield study flashcard deck strictly from the document "${documentName}".

SOURCE DOCUMENT:
${contextXml}

INSTRUCTIONS:
1. Generate exactly ${count} flashcards of "${difficulty}" difficulty.
2. Front of each card must pose a clear question testing a core concept, definition, mechanism, or formula.
3. Back of each card must provide a direct, concise, and complete answer.
4. Each flashcard must include:
   - "frontQuestion": question prompt (at least 5 chars)
   - "backAnswer": direct answer (at least 5 chars)
   - "topic": specific topic (e.g. "Glycolysis", "Cell Membranes")
   - "sourcePage": positive integer page number where this concept appears (>= 1)
   - "difficulty": "${difficulty}"
5. Return ONLY a valid JSON object with the following schema:
{
  "flashcards": [
    {
      "frontQuestion": "...",
      "backAnswer": "...",
      "topic": "...",
      "sourcePage": 1,
      "difficulty": "${difficulty}"
    }
  ]
}
`

  let currentPrompt = basePrompt
  const MAX_RETRIES = 2

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const { text } = await generateUnifiedText({
        prompt: currentPrompt,
      })

      const result = parseAiJsonWithSchema(text, generatedFlashcardsPayloadSchema)
      if (result.success) {
        return { success: true, data: result.data }
      }

      currentPrompt = `${basePrompt}\n\nATTEMPT ${attempt} FAILED: ${result.error}. Please generate strictly conforming JSON.`
    } catch (err: unknown) {
      if (attempt === MAX_RETRIES) {
        const msg = err instanceof Error ? err.message : 'Failed to generate flashcards.'
        return { success: false, error: msg }
      }
    }
  }

  return { success: false, error: 'Could not generate valid flashcards after multiple attempts.' }
}

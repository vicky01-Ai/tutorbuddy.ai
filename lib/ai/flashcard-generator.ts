import { generateText } from 'ai'
import { getLLMModel } from '@/lib/ai/provider'
import { buildDocumentContextXml, type DocumentContextPage } from '@/lib/ai/prompts'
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
  const contextXml = buildDocumentContextXml(pages)

  const basePrompt = `You are an expert tutor creating a high-yield study flashcard deck strictly from the document "${documentName}".

SOURCE DOCUMENT:
${contextXml}

INSTRUCTIONS:
1. Generate exactly ${count} flashcards of "${difficulty}" difficulty.
2. Front of each card must pose a clear question testing a core concept, definition, mechanism, or formula.
3. Back of each card must provide a direct, concise, and complete answer.
4. Each flashcard must include:
   - "frontQuestion": question prompt
   - "backAnswer": direct answer
   - "topic": specific topic (e.g. "Glycolysis", "Cell Membranes")
   - "sourcePage": page number where this concept appears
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
      const llm = getLLMModel()
      const { text } = await generateText({
        model: llm.model,
        prompt: currentPrompt,
      })

      const cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*$/gi, '').trim()
      const parsedJson = JSON.parse(cleaned)

      const validation = generatedFlashcardsPayloadSchema.safeParse(parsedJson)
      if (validation.success) {
        return { success: true, data: validation.data }
      }

      currentPrompt = `${basePrompt}\n\nATTEMPT ${attempt} FAILED: ${validation.error.message}. Please generate strictly conforming JSON.`
    } catch (err: unknown) {
      if (attempt === MAX_RETRIES) {
        const msg = err instanceof Error ? err.message : 'Failed to generate flashcards.'
        return { success: false, error: msg }
      }
    }
  }

  return { success: false, error: 'Could not generate valid flashcards after multiple attempts.' }
}

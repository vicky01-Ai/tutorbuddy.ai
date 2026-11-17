import { generateText } from 'ai'
import { getLLMModel } from '@/lib/ai/provider'
import { buildDocumentContextXml, type DocumentContextPage } from '@/lib/ai/prompts'
import {
  generatedQuizPayloadSchema,
  type GeneratedQuizPayload,
} from '@/lib/schemas/quiz'

/**
 * Generates an AI-grounded quiz from document pages with Zod validation and retry.
 */
export async function generateQuizWithRetry(
  documentName: string,
  pages: DocumentContextPage[],
  difficulty: 'easy' | 'medium' | 'hard',
  questionCount: number,
  weakTopics?: string[]
): Promise<{ success: boolean; data?: GeneratedQuizPayload; error?: string }> {
  const contextXml = buildDocumentContextXml(pages)
  const weakTopicInstruction =
    weakTopics && weakTopics.length > 0
      ? `CRITICAL EMPHASIS: Focus questions heavily on the student's weak topics: ${weakTopics.join(', ')}.`
      : ''

  const basePrompt = `You are an expert academic examiner and tutor creating a quiz strictly based on the study document titled "${documentName}".

SOURCE DOCUMENT:
${contextXml}

INSTRUCTIONS:
1. Generate exactly ${questionCount} multiple choice questions (MCQ) of "${difficulty}" difficulty.
2. ${weakTopicInstruction}
3. Answer strictly based on the document content above.
4. Each question must include:
   - "id": a unique string (e.g. "q1", "q2")
   - "question": clear question prompt
   - "options": an array of exactly 4 strings (options A, B, C, D)
   - "correctOption": the 0-based index (0, 1, 2, or 3) of the correct option
   - "explanation": thorough teacher explanation of the concept
   - "whyCorrect": explicit explanation of why the correct option is right
   - "whyIncorrect": explanation of why the distractor options are incorrect
   - "topic": concise subject topic (e.g. "Cellular Respiration", "Kreb's Cycle", "Osmosis")
   - "sourcePage": the exact page number from the document where this fact is found
5. Return ONLY a valid JSON object with the following schema:
{
  "title": "${documentName} - Quiz",
  "questions": [
    {
      "id": "q1",
      "question": "...",
      "options": ["A", "B", "C", "D"],
      "correctOption": 1,
      "explanation": "...",
      "whyCorrect": "...",
      "whyIncorrect": "...",
      "topic": "...",
      "sourcePage": 1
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

      // Strip markdown code fences if model returned ```json ... ```
      const cleaned = text.replace(/```json\s*/gi, '').replace(/```\s*$/gi, '').trim()
      const parsedJson = JSON.parse(cleaned)

      const validation = generatedQuizPayloadSchema.safeParse(parsedJson)
      if (validation.success) {
        return { success: true, data: validation.data }
      }

      // Retry with validation feedback
      currentPrompt = `${basePrompt}\n\nATTEMPT ${attempt} FAILED VALIDATION: ${validation.error.message}. Please generate strictly conforming JSON.`
    } catch (err: unknown) {
      if (attempt === MAX_RETRIES) {
        const msg = err instanceof Error ? err.message : 'Failed to generate quiz.'
        return { success: false, error: msg }
      }
    }
  }

  return { success: false, error: 'Could not generate valid quiz after multiple attempts.' }
}

import type { z } from 'zod'
import type { DocumentContextPage } from '@/lib/ai/prompts'

/**
 * Strips markdown fences and safely extracts the outermost JSON object from LLM text,
 * then validates it against a Zod schema.
 */
export function parseAiJsonWithSchema<T>(
  rawText: string,
  schema: z.ZodType<T>
): { success: true; data: T } | { success: false; error: string } {
  const trimmed = rawText.trim()
  const fenceStripped = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()

  const candidates: string[] = [fenceStripped]
  const firstBrace = fenceStripped.indexOf('{')
  const lastBrace = fenceStripped.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(fenceStripped.slice(firstBrace, lastBrace + 1))
  }

  let lastError = 'Invalid JSON structure returned by AI.'
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate)
      const validated = schema.safeParse(parsed)
      if (validated.success) {
        return { success: true, data: validated.data }
      }
      lastError = validated.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')
    } catch (err: unknown) {
      if (err instanceof Error) lastError = err.message
    }
  }

  return { success: false, error: lastError }
}

/**
 * Evenly samples up to `maxPages` across a document so large PDFs fit comfortably within LLM context limits.
 */
export function selectContextPages<T extends { pageNumber?: number; page_number?: number }>(
  pages: T[],
  maxPages = 24
): T[] {
  if (!pages || pages.length <= maxPages) return pages || []

  const indices = new Set<number>()
  for (let i = 0; i < Math.min(6, pages.length); i++) indices.add(i)
  for (let i = Math.max(0, pages.length - 2); i < pages.length; i++) indices.add(i)

  const step = Math.max(1, Math.floor(pages.length / maxPages))
  for (let i = 6; i < pages.length - 2 && indices.size < maxPages; i += step) {
    indices.add(i)
  }

  return Array.from(indices)
    .sort((a, b) => a - b)
    .slice(0, maxPages)
    .map(idx => pages[idx])
}

/**
 * Ensures page count is bounded before formatting XML context.
 */
export function selectPromptPages(
  pages: DocumentContextPage[],
  maxPages = 24
): DocumentContextPage[] {
  return selectContextPages(pages, maxPages)
}

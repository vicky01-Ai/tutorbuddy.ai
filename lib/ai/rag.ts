import type { PostgrestErrorLike } from '@/lib/supabase/db-error'
import {
  analyzeQueryRelevance,
  buildDocumentContextXml,
  detectQueryCapabilities,
  type ConversationMessageSummary,
  type DocumentContextPage,
  type DocumentMatchLevel,
} from '@/lib/ai/prompts'
import {
  chunkDocumentPages,
  extractTopKeywords,
  generateTextEmbeddings,
  type IndexedDocumentChunk,
} from '@/lib/parsers/document-indexer'

export interface RagSearchHit {
  pageNumber: number
  chunkIndex: number
  sectionTitle: string
  snippet: string
  content: string
  score: number
  semanticScore: number
  lexicalScore: number
}

export interface HybridRagResult {
  hits: RagSearchHit[]
  matchLevel: DocumentMatchLevel
  relevantPages: DocumentContextPage[]
  contextXml: string
  usedEmbeddings: boolean
}

export function isMissingRagSchemaError(error: PostgrestErrorLike | null | undefined): boolean {
  if (!error) return false
  const msg = (error.message || '').toLowerCase()
  return (
    error.code === '42P01' ||
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    error.code === 'PGRST205' ||
    msg.includes('document_chunks') ||
    msg.includes('document_chapters') ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  )
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  if (!vecA.length || !vecB.length || vecA.length !== vecB.length) return 0
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < vecA.length; i++) {
    dot += vecA[i] * vecB[i]
    normA += vecA[i] * vecA[i]
    normB += vecB[i] * vecB[i]
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB)
  if (denom === 0) return 0
  return Math.max(0, Math.min(1, dot / denom))
}

function makeSnippet(text: string, queryTokens: string[], maxLen: number = 220): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean

  const lower = clean.toLowerCase()
  let hitPos = -1
  for (const tok of queryTokens) {
    const idx = lower.indexOf(tok)
    if (idx !== -1) {
      hitPos = idx
      break
    }
  }

  if (hitPos <= 40) {
    return `${clean.slice(0, maxLen).trim()}...`
  }

  const start = Math.max(0, hitPos - 60)
  const prefix = start > 0 ? '...' : ''
  const slice = clean.slice(start, start + maxLen).trim()
  const suffix = start + maxLen < clean.length ? '...' : ''
  return `${prefix}${slice}${suffix}`
}

/**
 * Scores an indexed chunk against query terms, exact phrases, section headings,
 * and explicit page-number requests.
 */
export function scoreChunkLexical(
  rawQuery: string,
  queryTokens: string[],
  chunk: IndexedDocumentChunk
): number {
  const lowerContent = chunk.content.toLowerCase()
  const lowerHeading = (chunk.sectionTitle || '').toLowerCase()
  const cleanQuery = rawQuery.trim().toLowerCase()

  let score = 0

  // Exact explicit page request boost (e.g., "explain page 4", "p. 12")
  const pageReqMatch = cleanQuery.match(/\b(?:page|pg|p\.?)\s*(\d+)\b/i)
  if (pageReqMatch) {
    const requestedPage = parseInt(pageReqMatch[1], 10)
    if (requestedPage === chunk.pageNumber) {
      score += 6.0
    }
  }

  // Exact multi-word phrase match
  if (cleanQuery.length >= 6 && lowerContent.includes(cleanQuery)) {
    score += 4.0
  }

  // Keyword BM25-like saturated frequency + section heading bonus
  for (const token of queryTokens) {
    const stem = token.length > 4 && token.endsWith('s') ? token.slice(0, -1) : token
    let count = 0
    let idx = lowerContent.indexOf(stem)
    while (idx !== -1 && count < 6) {
      count++
      idx = lowerContent.indexOf(stem, idx + stem.length)
    }

    if (count > 0) {
      // Saturating TF: 1 -> 1.3, 2 -> 1.8, 3+ -> ~2.1
      score += (2.5 * count) / (count + 1.2)
    }

    if (lowerHeading.includes(stem)) {
      score += 2.0
    }

    if (chunk.keywords.includes(token) || chunk.keywords.includes(stem)) {
      score += 0.8
    }
  }

  return score
}

/**
 * Performs hybrid semantic (vector cosine when available) + lexical RAG retrieval
 * over indexed chunks, preserving accurate Document-First page citations and hybrid match classification.
 */
export async function retrieveRelevantDocumentContext(options: {
  query: string
  pages: DocumentContextPage[]
  chunks?: IndexedDocumentChunk[]
  conversationHistory?: ConversationMessageSummary[]
  topK?: number
  computeQueryEmbedding?: boolean
}): Promise<HybridRagResult> {
  const topK = options.topK ?? 6
  const baseAnalysis = analyzeQueryRelevance(
    options.query,
    options.pages,
    options.conversationHistory || []
  )

  const indexedChunks =
    options.chunks && options.chunks.length > 0
      ? options.chunks
      : chunkDocumentPages(options.pages)

  if (indexedChunks.length === 0) {
    return {
      hits: [],
      matchLevel: baseAnalysis.matchLevel,
      relevantPages: baseAnalysis.relevantPages,
      contextXml: baseAnalysis.contextXml,
      usedEmbeddings: false,
    }
  }

  // Build normalized query tokens (including follow-up keywords when referencing prior turns)
  const capabilities = detectQueryCapabilities(options.query, options.conversationHistory || [])
  let queryKeywords = extractTopKeywords(options.query, 16)

  if (capabilities.isFollowUp && options.conversationHistory && options.conversationHistory.length > 0) {
    const priorUserPrompts = options.conversationHistory
      .filter(m => m.role === 'user' && m.content.trim() !== options.query.trim())
      .slice(-2)
    const carried = priorUserPrompts.flatMap(p => extractTopKeywords(p.content, 6))
    queryKeywords = Array.from(new Set([...queryKeywords, ...carried]))
  }

  // Compute query embedding if chunks have stored embeddings and API key exists
  const chunksHaveEmbeddings = indexedChunks.some(
    c => Array.isArray(c.embedding) && c.embedding.length > 0
  )
  let queryEmbedding: number[] | null = null
  if (chunksHaveEmbeddings && options.computeQueryEmbedding !== false) {
    const [emb] = await generateTextEmbeddings([options.query])
    queryEmbedding = emb
  }

  const usedEmbeddings = Boolean(queryEmbedding && chunksHaveEmbeddings)

  // Score every chunk
  const rawScored = indexedChunks.map(chunk => {
    const lexical = scoreChunkLexical(options.query, queryKeywords, chunk)
    const semantic =
      usedEmbeddings && queryEmbedding && Array.isArray(chunk.embedding)
        ? cosineSimilarity(queryEmbedding, chunk.embedding)
        : 0
    return { chunk, lexical, semantic }
  })

  const maxLexical = Math.max(1, ...rawScored.map(s => s.lexical))
  const ranked = rawScored
    .map(item => {
      const normalizedLexical = item.lexical / maxLexical
      const hybridScore = usedEmbeddings
        ? item.semantic * 0.65 + normalizedLexical * 0.35
        : normalizedLexical
      return {
        ...item,
        score: Number(hybridScore.toFixed(4)),
      }
    })
    .filter(item => (usedEmbeddings ? item.score > 0.15 : item.lexical > 0))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)

  const hits: RagSearchHit[] = ranked.map(item => ({
    pageNumber: item.chunk.pageNumber,
    chunkIndex: item.chunk.chunkIndex,
    sectionTitle: item.chunk.sectionTitle,
    snippet: makeSnippet(item.chunk.content, queryKeywords),
    content: item.chunk.content,
    score: item.score,
    semanticScore: Number(item.semantic.toFixed(4)),
    lexicalScore: Number(item.lexical.toFixed(4)),
  }))

  // Derive final match level: upgrade to partial/full when strong semantic match succeeded
  let finalMatchLevel = baseAnalysis.matchLevel
  if (finalMatchLevel === 'none' && usedEmbeddings && hits.length > 0 && hits[0].semanticScore >= 0.45) {
    finalMatchLevel = 'partial'
  }

  // Merge top RAG chunk pages with base analysis pages so context preserves rich document coverage
  const selectedPageNumbers = new Set<number>()
  for (const h of hits) selectedPageNumbers.add(h.pageNumber)
  for (const p of baseAnalysis.relevantPages) selectedPageNumbers.add(p.pageNumber)

  const orderedPages = options.pages
    .filter(p => selectedPageNumbers.has(p.pageNumber))
    .slice(0, 14)

  const finalPages = orderedPages.length > 0 ? orderedPages : baseAnalysis.relevantPages

  // Build context XML combining selected pages plus focused RAG section tags when large doc
  const contextXml =
    hits.length > 0 && options.pages.length > 15
      ? [
          hits
            .map(
              h =>
                `<document_context page="${h.pageNumber}" section="${h.sectionTitle}" chunk="${h.chunkIndex}">\n${h.content}\n</document_context>`
            )
            .join('\n\n'),
          buildDocumentContextXml(finalPages.slice(0, 6)),
        ].join('\n\n')
      : buildDocumentContextXml(finalPages)

  return {
    hits,
    matchLevel: finalMatchLevel,
    relevantPages: finalPages,
    contextXml,
    usedEmbeddings,
  }
}

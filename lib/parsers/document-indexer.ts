import { getOpenAIClient, assertServerOnly } from '@/lib/ai/openai-responses'
import { isOpenAIConfigured } from '@/lib/ai/provider'
import type { DocumentContextPage } from '@/lib/ai/prompts'

export interface IndexedDocumentChunk {
  id?: string
  pageNumber: number
  chunkIndex: number
  sectionTitle: string
  content: string
  keywords: string[]
  embedding?: number[] | null
}

export interface DocumentChapterOutline {
  chapterIndex: number
  title: string
  startPage: number
  endPage: number
  summary: string
}

const DEFAULT_CHUNK_CHARS = 900
const DEFAULT_CHUNK_OVERLAP = 150
const DEFAULT_EMBEDDING_MODEL = 'text-embedding-3-small'

const INDEX_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'have', 'will', 'your',
  'about', 'which', 'their', 'there', 'what', 'when', 'where', 'were', 'been', 'being',
  'are', 'was', 'has', 'had', 'not', 'but', 'can', 'use', 'used', 'using', 'such',
  'page', 'chapter', 'section', 'unit', 'module', 'figure', 'table',
])

const HEADING_PATTERNS = [
  /^(?:chapter|unit|module|part|lesson)\s+\d+(?:[:.\-\s]+.+)?$/i,
  /^(?:section)\s+\d+(?:\.\d+)*(?:[:.\-\s]+.+)?$/i,
  /^#{1,3}\s+.+$/,
  /^\d+(?:\.\d+){0,2}\s+[A-Z][A-Za-z0-9\s,&:\-()/]{3,70}$/,
]

export function extractTopKeywords(text: string, maxKeywords: number = 12): string[] {
  const tokens = text
    .toLowerCase()
    .replace(/[^\w\s\u0900-\u097F]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length > 2 && !INDEX_STOP_WORDS.has(t))

  const freq = new Map<string, number>()
  for (const token of tokens) {
    freq.set(token, (freq.get(token) || 0) + 1)
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxKeywords)
    .map(([kw]) => kw)
}

function detectPageHeading(content: string): string | null {
  const lines = content
    .split('\n')
    .map(l => l.trim())
    .filter(l => l.length >= 3 && l.length <= 100)
    .slice(0, 8)

  for (const line of lines) {
    if (HEADING_PATTERNS.some(rx => rx.test(line))) {
      return line.replace(/^#{1,3}\s+/, '').trim()
    }
  }

  return null
}

/**
 * Splits parsed pages into overlapping semantic chunks for high-precision RAG retrieval.
 */
export function chunkDocumentPages(
  pages: DocumentContextPage[],
  chunkSize: number = DEFAULT_CHUNK_CHARS,
  overlap: number = DEFAULT_CHUNK_OVERLAP
): IndexedDocumentChunk[] {
  const chunks: IndexedDocumentChunk[] = []
  let activeSection = 'Introduction'

  for (const page of pages) {
    const raw = (page.content || '').replace(/\s+/g, ' ').trim()
    if (!raw) continue

    const detectedHeading = detectPageHeading(page.content)
    if (detectedHeading) {
      activeSection = detectedHeading
    }

    if (raw.length <= chunkSize) {
      chunks.push({
        pageNumber: page.pageNumber,
        chunkIndex: 0,
        sectionTitle: detectedHeading || activeSection,
        content: raw,
        keywords: extractTopKeywords(raw),
        embedding: null,
      })
      continue
    }

    let start = 0
    let chunkIdx = 0
    const step = Math.max(200, chunkSize - overlap)

    while (start < raw.length) {
      const end = Math.min(raw.length, start + chunkSize)
      let slice = raw.slice(start, end)

      // Try breaking cleanly on sentence/word boundary if not at end
      if (end < raw.length) {
        const lastPeriod = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf(' '))
        if (lastPeriod > chunkSize * 0.55) {
          slice = slice.slice(0, lastPeriod + 1)
        }
      }

      const trimmedSlice = slice.trim()
      if (trimmedSlice.length > 0) {
        chunks.push({
          pageNumber: page.pageNumber,
          chunkIndex: chunkIdx++,
          sectionTitle: detectedHeading || activeSection,
          content: trimmedSlice,
          keywords: extractTopKeywords(trimmedSlice),
          embedding: null,
        })
      }

      if (end >= raw.length) break
      start += step
    }
  }

  return chunks
}

/**
 * Extracts a structured chapter/section outline from document pages.
 * Falls back to balanced page sections when explicit headings are scarce.
 */
export function extractChapterOutline(pages: DocumentContextPage[]): DocumentChapterOutline[] {
  if (!pages || pages.length === 0) return []

  const sortedPages = [...pages].sort((a, b) => a.pageNumber - b.pageNumber)
  const detectedStarts: Array<{ pageNumber: number; title: string }> = []

  for (const page of sortedPages) {
    const heading = detectPageHeading(page.content)
    if (heading) {
      const prev = detectedStarts[detectedStarts.length - 1]
      if (!prev || (prev.title.toLowerCase() !== heading.toLowerCase() && page.pageNumber > prev.pageNumber)) {
        detectedStarts.push({ pageNumber: page.pageNumber, title: heading })
      }
    }
  }

  // If fewer than 2 headings found on multi-page docs, group into balanced 4-6 page sections
  if (detectedStarts.length < 2) {
    const firstPage = sortedPages[0].pageNumber
    const lastPage = sortedPages[sortedPages.length - 1].pageNumber
    const total = sortedPages.length
    const groupSize = total <= 4 ? total : Math.max(3, Math.ceil(total / 5))
    const chapters: DocumentChapterOutline[] = []

    for (let i = 0; i < sortedPages.length; i += groupSize) {
      const group = sortedPages.slice(i, i + groupSize)
      const sPage = group[0].pageNumber
      const ePage = group[group.length - 1].pageNumber
      const firstLine = group[0].content
        .split('\n')
        .map(l => l.trim())
        .find(l => l.length > 6 && l.length < 90)
      const label =
        detectedStarts[0] && chapters.length === 0
          ? detectedStarts[0].title
          : firstLine || `Section ${chapters.length + 1} (Pages ${sPage}–${ePage})`

      chapters.push({
        chapterIndex: chapters.length,
        title: label.slice(0, 85),
        startPage: Math.max(firstPage, sPage),
        endPage: Math.min(lastPage, ePage),
        summary: '',
      })
    }
    return chapters
  }

  // Convert heading start pages into contiguous page ranges
  const lastPage = sortedPages[sortedPages.length - 1].pageNumber
  return detectedStarts.map((entry, idx) => {
    const next = detectedStarts[idx + 1]
    const endPage = next ? Math.max(entry.pageNumber, next.pageNumber - 1) : lastPage
    return {
      chapterIndex: idx,
      title: entry.title.slice(0, 100),
      startPage: entry.pageNumber,
      endPage,
      summary: '',
    }
  })
}

/**
 * Generates semantic vector embeddings via OpenAI Embeddings API when configured.
 * Returns null entries gracefully when OPENAI_API_KEY is unset.
 */
export async function generateTextEmbeddings(texts: string[]): Promise<Array<number[] | null>> {
  assertServerOnly()
  if (texts.length === 0 || !isOpenAIConfigured()) {
    return texts.map(() => null)
  }

  try {
    const client = getOpenAIClient()
    const batchInputs = texts.slice(0, 64).map(t => t.slice(0, 6000))
    const response = await client.embeddings.create({
      model: process.env.OPENAI_EMBEDDING_MODEL?.trim() || DEFAULT_EMBEDDING_MODEL,
      input: batchInputs,
    })

    return texts.map((_, idx) => response.data[idx]?.embedding ?? null)
  } catch {
    return texts.map(() => null)
  }
}

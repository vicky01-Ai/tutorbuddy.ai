import type { SupabaseClient } from '@supabase/supabase-js'
import type { DocumentContextPage } from '@/lib/ai/prompts'
import {
  chunkDocumentPages,
  extractChapterOutline,
  generateTextEmbeddings,
  type DocumentChapterOutline,
  type IndexedDocumentChunk,
} from '@/lib/parsers/document-indexer'
import { isMissingRagSchemaError } from '@/lib/ai/rag'

/**
 * Indexes a document's pages into semantic chunks (+ optional OpenAI embeddings) and chapter outline,
 * persisting to Supabase when migration 009_document_rag.sql is active.
 */
export async function indexDocumentForRag(params: {
  supabase: SupabaseClient
  documentId: string
  userId: string
  pages: DocumentContextPage[]
}): Promise<{
  chunks: IndexedDocumentChunk[]
  chapters: DocumentChapterOutline[]
  persisted: boolean
}> {
  const chunks = chunkDocumentPages(params.pages)
  const chapters = extractChapterOutline(params.pages)

  // Compute OpenAI embeddings for chunks (up to 64 chunks cleanly) if OPENAI_API_KEY is configured
  if (chunks.length > 0) {
    const embeddings = await generateTextEmbeddings(chunks.map(c => c.content))
    for (let i = 0; i < chunks.length; i++) {
      chunks[i].embedding = embeddings[i] ?? null
    }
  }

  try {
    if (chunks.length > 0) {
      const chunkRows = chunks.map(c => ({
        document_id: params.documentId,
        user_id: params.userId,
        page_number: c.pageNumber,
        chunk_index: c.chunkIndex,
        section_title: c.sectionTitle,
        content: c.content,
        keywords: c.keywords,
        embedding: c.embedding ?? null,
      }))

      const { error: chunkErr } = await params.supabase
        .from('document_chunks')
        .upsert(chunkRows, { onConflict: 'document_id,page_number,chunk_index' })

      if (chunkErr) {
        if (isMissingRagSchemaError(chunkErr)) {
          return { chunks, chapters, persisted: false }
        }
        console.error('[DB Error] indexDocumentForRag/chunks:', chunkErr.code, chunkErr.message)
      }
    }

    if (chapters.length > 0) {
      const chapterRows = chapters.map(ch => ({
        document_id: params.documentId,
        user_id: params.userId,
        chapter_index: ch.chapterIndex,
        title: ch.title,
        start_page: ch.startPage,
        end_page: ch.endPage,
        summary: ch.summary,
      }))

      const { error: chapterErr } = await params.supabase
        .from('document_chapters')
        .upsert(chapterRows, { onConflict: 'document_id,chapter_index' })

      if (chapterErr && !isMissingRagSchemaError(chapterErr)) {
        console.error('[DB Error] indexDocumentForRag/chapters:', chapterErr.code, chapterErr.message)
      }
    }

    return { chunks, chapters, persisted: true }
  } catch {
    return { chunks, chapters, persisted: false }
  }
}

/**
 * Loads pre-indexed chunks for a document, automatically indexing existing pages if absent.
 */
export async function loadOrBuildDocumentChunks(params: {
  supabase: SupabaseClient
  documentId: string
  userId: string
  pages: DocumentContextPage[]
}): Promise<IndexedDocumentChunk[]> {
  try {
    const { data, error } = await params.supabase
      .from('document_chunks')
      .select('id, page_number, chunk_index, section_title, content, keywords, embedding')
      .eq('document_id', params.documentId)
      .eq('user_id', params.userId)
      .order('page_number', { ascending: true })
      .order('chunk_index', { ascending: true })

    if (!error && data && data.length > 0) {
      return data.map(row => ({
        id: row.id,
        pageNumber: row.page_number,
        chunkIndex: row.chunk_index,
        sectionTitle: row.section_title || '',
        content: row.content,
        keywords: Array.isArray(row.keywords) ? row.keywords : [],
        embedding: Array.isArray(row.embedding) ? (row.embedding as number[]) : null,
      }))
    }

    if (error && isMissingRagSchemaError(error)) {
      return chunkDocumentPages(params.pages)
    }

    // Backfill index lazily for pre-Phase-5 documents
    if (params.pages.length > 0) {
      const indexed = await indexDocumentForRag(params)
      return indexed.chunks
    }
  } catch {}

  return chunkDocumentPages(params.pages)
}

import { extractText } from 'unpdf'
import mammoth from 'mammoth'
import type { AllowedDocType } from '@/lib/security/file-validation'

export interface ParsedPage {
  pageNumber: number
  content: string
}

export interface ParseResult {
  success: boolean
  error?: string
  pages: ParsedPage[]
  pageCount: number
}

const CHUNK_SIZE = 2500 // ~400-500 words per page

/**
 * Splits plain text or paragraphs into sequential page chunks.
 */
function splitTextIntoPages(rawText: string): ParsedPage[] {
  const paragraphs = rawText.split(/\n\s*\n/)
  const pages: ParsedPage[] = []
  let currentPageText = ''
  let pageNum = 1

  for (const para of paragraphs) {
    const trimmed = para.trim()
    if (!trimmed) continue

    if (currentPageText.length + trimmed.length > CHUNK_SIZE && currentPageText.length > 0) {
      pages.push({ pageNumber: pageNum++, content: currentPageText.trim() })
      currentPageText = trimmed + '\n\n'
    } else {
      currentPageText += trimmed + '\n\n'
    }
  }

  if (currentPageText.trim().length > 0) {
    pages.push({ pageNumber: pageNum, content: currentPageText.trim() })
  }

  // Fallback for single small text or unseparated block
  if (pages.length === 0 && rawText.trim().length > 0) {
    pages.push({ pageNumber: 1, content: rawText.trim() })
  }

  return pages
}

/**
 * Parses PDF, DOCX, or TXT file buffer into page-wise text content.
 */
export async function parseDocument(
  buffer: Buffer,
  docType: AllowedDocType
): Promise<ParseResult> {
  try {
    if (docType === 'pdf') {
      // Pass a fresh Uint8Array copy so unpdf/pdfjs transferables never detach caller's Buffer
      const pdfBytesCopy = new Uint8Array(buffer)
      const { totalPages, text: pageTexts } = await extractText(pdfBytesCopy, { mergePages: false })

      if (!totalPages || totalPages === 0 || !pageTexts || pageTexts.length === 0) {
        return {
          success: false,
          error: 'Could not read PDF structure or document has no pages.',
          pages: [],
          pageCount: 0,
        }
      }

      const pages: ParsedPage[] = []
      let totalTextLength = 0

      for (let i = 0; i < pageTexts.length; i++) {
        const text = (pageTexts[i] || '').trim()
        totalTextLength += text.length
        pages.push({
          pageNumber: i + 1,
          content: text,
        })
      }

      // Check for scanned / image-only or empty PDF
      if (totalTextLength < 20) {
        return {
          success: false,
          error:
            'No readable text found in PDF. The document might be scanned, image-only, or password-protected.',
          pages: [],
          pageCount: 0,
        }
      }

      return {
        success: true,
        pages,
        pageCount: pages.length,
      }
    } else if (docType === 'docx') {
      const result = await mammoth.extractRawText({ buffer })
      const rawText = (result.value || '').trim()

      if (rawText.length < 5) {
        return {
          success: false,
          error: 'No readable text found in DOCX file.',
          pages: [],
          pageCount: 0,
        }
      }

      const pages = splitTextIntoPages(rawText)
      return {
        success: true,
        pages,
        pageCount: pages.length,
      }
    } else if (docType === 'txt') {
      const rawText = buffer.toString('utf-8').trim()

      if (rawText.length === 0) {
        return {
          success: false,
          error: 'Text file is empty.',
          pages: [],
          pageCount: 0,
        }
      }

      const pages = splitTextIntoPages(rawText)
      return {
        success: true,
        pages,
        pageCount: pages.length,
      }
    }

    return {
      success: false,
      error: `Unsupported document type: ${docType}`,
      pages: [],
      pageCount: 0,
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown parsing error'
    return {
      success: false,
      error: `Failed to parse document: ${message}`,
      pages: [],
      pageCount: 0,
    }
  }
}

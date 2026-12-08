import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import {
  chunkDocumentPages,
  extractChapterOutline,
} from '@/lib/parsers/document-indexer'
import {
  cosineSimilarity,
  isMissingRagSchemaError,
  retrieveRelevantDocumentContext,
} from '@/lib/ai/rag'
import { DocumentIntelligencePanel } from '@/components/chat/DocumentIntelligencePanel'
import { PdfContextMenu } from '@/components/chat/PdfContextMenu'

describe('Phase 5 – PDF Intelligence (Indexing, RAG & Chapters)', () => {
  const samplePages = [
    {
      pageNumber: 1,
      content: 'Chapter 1: Foundations of Machine Learning\nSupervised learning uses labeled datasets to train models.',
    },
    {
      pageNumber: 2,
      content: 'Linear regression minimizes mean squared error (MSE) across training examples.',
    },
    {
      pageNumber: 3,
      content: 'Chapter 2: Neural Networks & Backpropagation\nActivation functions such as ReLU and Sigmoid introduce non-linearity.',
    },
    {
      pageNumber: 4,
      content: 'Gradient descent updates weights iteratively using partial derivatives and learning rate eta.',
    },
  ]

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('chunks document pages with section titles, keywords, and chapter outlines', () => {
    const chunks = chunkDocumentPages(samplePages, 120, 20)
    expect(chunks.length).toBeGreaterThanOrEqual(4)
    expect(chunks[0].sectionTitle).toContain('Foundations of Machine Learning')
    expect(chunks[0].keywords).toContain('supervised')

    const chapters = extractChapterOutline(samplePages)
    expect(chapters).toHaveLength(2)
    expect(chapters[0]).toMatchObject({
      title: 'Chapter 1: Foundations of Machine Learning',
      startPage: 1,
      endPage: 2,
    })
    expect(chapters[1]).toMatchObject({
      title: 'Chapter 2: Neural Networks & Backpropagation',
      startPage: 3,
      endPage: 4,
    })
  })

  it('retrieves relevant passages using hybrid lexical + semantic cosine scoring', async () => {
    expect(cosineSimilarity([1, 0, 0], [1, 0, 0])).toBeCloseTo(1)
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0)
    expect(isMissingRagSchemaError({ code: 'PGRST205', message: 'table document_chunks missing' })).toBe(true)

    const result = await retrieveRelevantDocumentContext({
      query: 'How does gradient descent update weights?',
      pages: samplePages,
      computeQueryEmbedding: false,
      topK: 3,
    })

    expect(result.matchLevel).not.toBe('none')
    expect(result.hits.length).toBeGreaterThan(0)
    expect(result.hits[0].pageNumber).toBe(4)
    expect(result.contextXml).toContain('<document_context page="4">')
  })

  it('renders Semantic Search and Chapter Summaries in DocumentIntelligencePanel', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      if (url === '/api/documents/search') {
        return {
          ok: true,
          json: async () => ({
            hits: [
              {
                pageNumber: 4,
                sectionTitle: 'Chapter 2: Neural Networks & Backpropagation',
                snippet: 'Gradient descent updates weights iteratively using partial derivatives.',
                score: 0.94,
              },
            ],
          }),
        } as Response
      }
      if (url.startsWith('/api/documents/chapters') && (!init?.method || init.method === 'GET')) {
        return {
          ok: true,
          json: async () => ({
            chapters: [
              {
                chapterIndex: 0,
                title: 'Chapter 1: Foundations',
                startPage: 1,
                endPage: 2,
                summary: '',
              },
            ],
          }),
        } as Response
      }
      if (url === '/api/documents/chapters' && init?.method === 'POST') {
        return {
          ok: true,
          json: async () => ({
            summary: 'Supervised models minimize MSE [p. 1] [p. 2].',
            chapterIndex: 0,
          }),
        } as Response
      }
      return { ok: true, json: async () => ({}) } as Response
    })

    global.fetch = fetchMock as unknown as typeof fetch
    const onJumpToPage = vi.fn()
    const onAskTutor = vi.fn()

    const { rerender } = render(
      <DocumentIntelligencePanel
        documentId="doc-rag-1"
        pages={samplePages.map(p => ({ page_number: p.pageNumber, content: p.content }))}
        activeTab="search"
        onClose={vi.fn()}
        onJumpToPage={onJumpToPage}
        onAskTutor={onAskTutor}
      />
    )

    fireEvent.change(screen.getByTestId('pdf-search-input'), {
      target: { value: 'gradient descent' },
    })
    fireEvent.click(screen.getByTestId('pdf-search-submit'))

    await waitFor(() => {
      expect(screen.getByTestId('pdf-search-results')).not.toBeNull()
    })

    fireEvent.click(screen.getByText(/Page 4/i))
    expect(onJumpToPage).toHaveBeenCalledWith(4)

    rerender(
      <DocumentIntelligencePanel
        documentId="doc-rag-1"
        pages={samplePages.map(p => ({ page_number: p.pageNumber, content: p.content }))}
        activeTab="chapters"
        onClose={vi.fn()}
        onJumpToPage={onJumpToPage}
        onAskTutor={onAskTutor}
      />
    )

    await waitFor(() => {
      expect(screen.getByTestId('chapter-item-0')).not.toBeNull()
    })

    fireEvent.click(screen.getByTestId('summarize-chapter-btn-0'))
    await waitFor(() => {
      expect(screen.getByTestId('chapter-summary-0')).not.toBeNull()
    })
    expect(screen.getByText(/Supervised models minimize MSE/i)).not.toBeNull()
  })

  it('supports Explain with AI action in PdfContextMenu for selected PDF text', () => {
    const onExplain = vi.fn()

    render(
      <PdfContextMenu
        position={{ x: 100, y: 120 }}
        onSelectColor={vi.fn()}
        onAddToNotes={vi.fn()}
        onCopyText={vi.fn()}
        onExplainSelection={onExplain}
        onClose={vi.fn()}
      />
    )

    const explainBtn = screen.getByTestId('ctx-menu-explain')
    expect(explainBtn).not.toBeNull()
    fireEvent.click(explainBtn)
    expect(onExplain).toHaveBeenCalledTimes(1)
  })
})

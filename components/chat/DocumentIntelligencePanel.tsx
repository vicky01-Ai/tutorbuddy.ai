'use client'

import { useState, useEffect } from 'react'
import { MagnifyingGlass, BookBookmark, Sparkle, X, ArrowRight } from '@phosphor-icons/react'
import type { DocumentPageContent } from './DocumentViewer'
import type { DocumentChapterOutline } from '@/lib/parsers/document-indexer'
import { MarkdownMessage } from './MarkdownMessage'

interface SearchHitItem {
  pageNumber: number
  sectionTitle: string
  snippet: string
  score: number
}

interface DocumentIntelligencePanelProps {
  documentId: string
  pages: DocumentPageContent[]
  activeTab: 'search' | 'chapters' | null
  onClose: () => void
  onJumpToPage: (pageNumber: number) => void
  onAskTutor?: (question: string) => void
}

export function DocumentIntelligencePanel({
  documentId,
  pages,
  activeTab,
  onClose,
  onJumpToPage,
  onAskTutor,
}: DocumentIntelligencePanelProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [searchHits, setSearchHits] = useState<SearchHitItem[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  const [chapters, setChapters] = useState<DocumentChapterOutline[]>([])
  const [chaptersLoadedForDoc, setChaptersLoadedForDoc] = useState<string | null>(null)
  const [summarizingIdx, setSummarizingIdx] = useState<number | null>(null)
  const [expandedChapterIdx, setExpandedChapterIdx] = useState<number | null>(null)

  const isLoadingChapters = activeTab === 'chapters' && chaptersLoadedForDoc !== documentId

  useEffect(() => {
    if (activeTab !== 'chapters' || chaptersLoadedForDoc === documentId) return
    let cancelled = false

    fetch(`/api/documents/chapters?documentId=${encodeURIComponent(documentId)}`)
      .then(res => (res?.ok ? res.json().catch(() => null) : null))
      .then(json => {
        if (cancelled) return
        if (json && Array.isArray(json.chapters)) {
          setChapters(json.chapters)
        }
        setChaptersLoadedForDoc(documentId)
      })
      .catch(() => {
        if (!cancelled) setChaptersLoadedForDoc(documentId)
      })

    return () => {
      cancelled = true
    }
  }, [activeTab, chaptersLoadedForDoc, documentId])

  if (!activeTab) return null

  const runSearch = async () => {
    const q = searchQuery.trim()
    if (!q || isSearching) return

    setIsSearching(true)
    setHasSearched(true)
    try {
      const res = await fetch('/api/documents/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId, query: q, topK: 8 }),
      })
      if (res?.ok) {
        const json = await res.json().catch(() => null)
        if (json && Array.isArray(json.hits)) {
          setSearchHits(json.hits)
          return
        }
      }
    } catch {} finally {
      setIsSearching(false)
    }

    // Client fallback lexical scan if network unavailable
    const qLower = q.toLowerCase()
    const fallbackHits = pages
      .filter(p => p.content.toLowerCase().includes(qLower))
      .slice(0, 6)
      .map(p => ({
        pageNumber: p.page_number,
        sectionTitle: `Page ${p.page_number}`,
        snippet: p.content.replace(/\s+/g, ' ').slice(0, 180) + '...',
        score: 1,
      }))
    setSearchHits(fallbackHits)
  }

  const handleSummarizeChapter = async (chapter: DocumentChapterOutline) => {
    if (chapter.summary) {
      setExpandedChapterIdx(curr => (curr === chapter.chapterIndex ? null : chapter.chapterIndex))
      return
    }

    setSummarizingIdx(chapter.chapterIndex)
    try {
      const res = await fetch('/api/documents/chapters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId,
          chapterIndex: chapter.chapterIndex,
          title: chapter.title,
          startPage: chapter.startPage,
          endPage: chapter.endPage,
        }),
      })
      if (res?.ok) {
        const json = await res.json().catch(() => null)
        if (json?.summary) {
          setChapters(prev =>
            prev.map(c =>
              c.chapterIndex === chapter.chapterIndex ? { ...c, summary: json.summary } : c
            )
          )
          setExpandedChapterIdx(chapter.chapterIndex)
        }
      }
    } catch {} finally {
      setSummarizingIdx(null)
    }
  }

  return (
    <div
      data-testid="pdf-intelligence-panel"
      className="border-b px-3 py-2.5 flex-shrink-0 max-h-64 overflow-y-auto"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border)',
      }}
    >
      {activeTab === 'search' ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
              <MagnifyingGlass size={14} weight="bold" style={{ color: 'var(--primary)' }} />
              Semantic Document Search
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close search panel"
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={13} />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              data-testid="pdf-search-input"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') runSearch()
              }}
              placeholder="Search concepts, formulas, or keywords..."
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-xs outline-none"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            />
            <button
              type="button"
              data-testid="pdf-search-submit"
              onClick={runSearch}
              disabled={isSearching || !searchQuery.trim()}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-45 cursor-pointer"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {isSearching ? 'Searching...' : 'Search'}
            </button>
          </div>

          {hasSearched && searchHits.length === 0 && !isSearching && (
            <p className="text-xs py-1" style={{ color: 'var(--text-muted)' }}>
              No matching passages found in this document.
            </p>
          )}

          {searchHits.length > 0 && (
            <div className="space-y-1.5" data-testid="pdf-search-results">
              {searchHits.map((hit, idx) => (
                <button
                  key={`${hit.pageNumber}-${idx}`}
                  type="button"
                  onClick={() => onJumpToPage(hit.pageNumber)}
                  className="w-full text-left p-2 rounded-xl border text-xs transition-colors hover:border-blue-500 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--surface)',
                    borderColor: 'var(--border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="font-bold truncate" style={{ color: 'var(--primary)' }}>
                      Page {hit.pageNumber}
                      {hit.sectionTitle ? ` • ${hit.sectionTitle}` : ''}
                    </span>
                    <ArrowRight size={12} style={{ color: 'var(--text-muted)' }} />
                  </div>
                  <p className="line-clamp-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {hit.snippet}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2" data-testid="pdf-chapters-panel">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
              <BookBookmark size={14} weight="bold" style={{ color: 'var(--primary)' }} />
              Chapters &amp; Section Summaries
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chapters panel"
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={13} />
            </button>
          </div>

          {isLoadingChapters ? (
            <p className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>
              Extracting chapter structure...
            </p>
          ) : chapters.length === 0 ? (
            <p className="text-xs py-2" style={{ color: 'var(--text-muted)' }}>
              No chapters detected for this document yet.
            </p>
          ) : (
            <div className="space-y-1.5">
              {chapters.map(ch => {
                const isExpanded = expandedChapterIdx === ch.chapterIndex
                const isBusy = summarizingIdx === ch.chapterIndex
                return (
                  <div
                    key={ch.chapterIndex}
                    data-testid={`chapter-item-${ch.chapterIndex}`}
                    className="rounded-xl border p-2 text-xs"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onJumpToPage(ch.startPage)}
                        className="font-semibold text-left truncate flex-1 min-w-0 hover:underline cursor-pointer"
                        style={{ color: 'var(--text)' }}
                        title={`Jump to Page ${ch.startPage}`}
                      >
                        {ch.title}{' '}
                        <span className="font-normal text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          (p. {ch.startPage}–{ch.endPage})
                        </span>
                      </button>

                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          data-testid={`summarize-chapter-btn-${ch.chapterIndex}`}
                          onClick={() => handleSummarizeChapter(ch)}
                          disabled={isBusy}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold hover:bg-black/5 cursor-pointer"
                          style={{
                            borderColor: 'var(--border)',
                            color: 'var(--primary)',
                          }}
                        >
                          <Sparkle size={11} weight="fill" />
                          <span>
                            {isBusy
                              ? 'Summarizing...'
                              : isExpanded
                                ? 'Hide Summary'
                                : ch.summary
                                  ? 'View Summary'
                                  : 'Summarize'}
                          </span>
                        </button>

                        {onAskTutor && (
                          <button
                            type="button"
                            onClick={() =>
                              onAskTutor(
                                `Explain chapter "${ch.title}" (Pages ${ch.startPage}–${ch.endPage}) clearly with citations.`
                              )
                            }
                            className="px-2 py-0.5 rounded-lg text-[11px] font-semibold text-white cursor-pointer"
                            style={{ backgroundColor: 'var(--primary)' }}
                          >
                            Ask AI
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && ch.summary && (
                      <div
                        data-testid={`chapter-summary-${ch.chapterIndex}`}
                        className="mt-2 pt-2 border-t text-xs"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <MarkdownMessage content={ch.summary} onCitationClick={onJumpToPage} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

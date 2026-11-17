'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import {
  MagnifyingGlassPlus,
  MagnifyingGlassMinus,
  CaretLeft,
  CaretRight,
  DownloadSimple,
  SpeakerHigh,
  Trash,
  CheckCircle,
  Eye,
  BookOpen,
} from '@phosphor-icons/react'
import type { DocumentRow } from '@/app/actions/documents'
import { getDocumentDownloadUrl, getDocumentViewUrl } from '@/app/actions/documents'

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink' | 'purple' | 'orange'

export interface HighlightItem {
  id: string
  document_id: string
  page_number: number
  text: string
  color: HighlightColor
  created_at: string
}

export interface DocumentPageContent {
  page_number: number
  content: string
}

interface DocumentViewerProps {
  document: DocumentRow
  pages: DocumentPageContent[]
  targetPage?: number | null
  onAskTutor?: (question: string) => void
}

const HIGHLIGHT_COLORS: Record<HighlightColor, { bg: string; border: string; label: string }> = {
  yellow: { bg: '#FEF08A', border: '#FACC15', label: 'Yellow' },
  green: { bg: '#BBF7D0', border: '#4ADE80', label: 'Green' },
  blue: { bg: '#BFDBFE', border: '#60A5FA', label: 'Blue' },
  pink: { bg: '#FBCFE8', border: '#F472B6', label: 'Pink' },
  purple: { bg: '#E9D5FF', border: '#C084FC', label: 'Purple' },
  orange: { bg: '#FED7AA', border: '#FB923C', label: 'Orange' },
}

export function DocumentViewer({
  document: doc,
  pages,
  targetPage,
  onAskTutor,
}: DocumentViewerProps) {
  const [currentPage, setCurrentPage] = useState(1)
  const [zoom, setZoom] = useState(100)
  const [highlights, setHighlights] = useState<HighlightItem[]>([])
  const [selectedText, setSelectedText] = useState('')
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null)
  const [noteSavedFeedback, setNoteSavedFeedback] = useState(false)

  // Original PDF viewing state
  const [documentViewUrl, setDocumentViewUrl] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'pdf' | 'text'>(doc.type === 'pdf' ? 'pdf' : 'text')
  const [isLoadingPdf, setIsLoadingPdf] = useState(doc.type === 'pdf')

  const viewerContainerRef = useRef<HTMLDivElement>(null)
  const totalPages = Math.max(doc.page_count || 1, pages.length || 1)

  // 1. Fetch signed URL for original PDF viewing
  useEffect(() => {
    let isMounted = true
    if (doc.type === 'pdf') {
      getDocumentViewUrl(doc.id)
        .then(res => {
          if (!isMounted) return
          if (res.url) {
            setDocumentViewUrl(res.url)
            setViewMode('pdf')
          } else {
            setViewMode('text')
          }
        })
        .catch(() => {
          if (isMounted) setViewMode('text')
        })
        .finally(() => {
          if (isMounted) setIsLoadingPdf(false)
        })
    }
    return () => {
      isMounted = false
    }
  }, [doc.id, doc.type])

  // 2. Fetch saved highlights
  const fetchHighlights = useCallback(async () => {
    try {
      const res = await fetch(`/api/highlights?documentId=${doc.id}`)
      if (res.ok) {
        const json = await res.json()
        requestAnimationFrame(() => {
          setHighlights(json.highlights || [])
        })
      }
    } catch {}
  }, [doc.id])

  useEffect(() => {
    fetchHighlights()
  }, [fetchHighlights])

  // 3. Track studied pages
  const trackPage = useCallback(
    async (pageNum: number) => {
      try {
        await fetch('/api/documents/track-page', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ documentId: doc.id, pageNumber: pageNum }),
        })
      } catch {}
    },
    [doc.id]
  )

  useEffect(() => {
    trackPage(currentPage)
  }, [currentPage, trackPage])

  // 4. Scroll to target page when citation is clicked
  useEffect(() => {
    if (targetPage && targetPage > 0 && targetPage <= totalPages) {
      requestAnimationFrame(() => {
        setCurrentPage(targetPage)
      })
      const pageEl = document.getElementById(`doc-page-${targetPage}`)
      if (pageEl) {
        pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' })
        pageEl.classList.add('ring-4', 'ring-blue-400')
        setTimeout(() => {
          pageEl.classList.remove('ring-4', 'ring-blue-400')
        }, 1500)
      }
    }
  }, [targetPage, totalPages])

  // 5. Handle text selection in Reader Mode
  const handleMouseUp = () => {
    if (viewMode !== 'text') return
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) {
      setMenuPosition(null)
      setSelectedText('')
      return
    }

    const text = selection.toString().trim()
    if (text.length > 0) {
      const range = selection.getRangeAt(0)
      const rect = range.getBoundingClientRect()
      setSelectedText(text)
      setMenuPosition({
        x: Math.max(10, rect.left + rect.width / 2 - 120),
        y: Math.max(10, rect.top - 80),
      })
    }
  }

  // Add highlight to text
  const addHighlight = async (color: HighlightColor) => {
    if (!selectedText) return

    try {
      const res = await fetch('/api/highlights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: doc.id,
          pageNumber: currentPage,
          text: selectedText,
          color,
        }),
      })

      if (res.ok) {
        const json = await res.json()
        setHighlights(prev => [...prev, json.highlight])
      }
    } catch {}

    setMenuPosition(null)
    window.getSelection()?.removeAllRanges()
  }

  // Remove highlight
  const removeHighlight = async (highlightId: string) => {
    try {
      await fetch(`/api/highlights?id=${highlightId}`, { method: 'DELETE' })
      setHighlights(prev => prev.filter(h => h.id !== highlightId))
    } catch {}
  }

  // Read aloud selected text
  const readAloud = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(text)
      utterance.rate = 1.0
      window.speechSynthesis.speak(utterance)
    }
    setMenuPosition(null)
  }

  // Download document
  const handleDownload = async () => {
    const res = await getDocumentDownloadUrl(doc.id)
    if (res.url) {
      const a = document.createElement('a')
      a.href = res.url
      a.download = doc.name
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    }
  }

  // Save selected text to Notes
  const handleSaveToNotes = async () => {
    if (!selectedText) return
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: doc.id,
          content: selectedText,
          color: 'yellow',
          sourcePage: currentPage,
        }),
      })
      if (res.ok) {
        setNoteSavedFeedback(true)
        setTimeout(() => {
          setNoteSavedFeedback(false)
          setMenuPosition(null)
          window.getSelection()?.removeAllRanges()
        }, 1500)
      }
    } catch {}
  }

  const currentPageData = pages.find(p => p.page_number === currentPage)
  const pageHighlights = highlights.filter(h => h.page_number === currentPage)

  return (
    <div
      className="flex flex-col h-full rounded-2xl overflow-hidden border shadow-sm relative select-text"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      {/* Viewer Top Bar */}
      <div
        className="flex items-center justify-between px-5 py-3 border-b flex-shrink-0 gap-2 flex-wrap"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm truncate max-w-[200px]" style={{ color: 'var(--text)' }}>
            {doc.name}
          </span>
          <span
            className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            {doc.type}
          </span>
        </div>

        {/* View Mode Switcher (Original PDF vs Study Text) */}
        {doc.type === 'pdf' && (
          <div
            className="flex items-center p-0.5 rounded-xl border text-xs font-semibold"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <button
              onClick={() => setViewMode('pdf')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all cursor-pointer ${
                viewMode === 'pdf'
                  ? 'bg-primary text-white shadow-2xs font-bold'
                  : 'hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              style={{ color: viewMode === 'pdf' ? '#FFFFFF' : 'var(--text-muted)' }}
              title="View original uploaded PDF layout and graphics"
            >
              <Eye size={14} weight="bold" />
              <span>Original PDF</span>
            </button>

            <button
              onClick={() => setViewMode('text')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all cursor-pointer ${
                viewMode === 'text'
                  ? 'bg-primary text-white shadow-2xs font-bold'
                  : 'hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              style={{ color: viewMode === 'text' ? '#FFFFFF' : 'var(--text-muted)' }}
              title="View clean text with highlighting tools and annotations"
            >
              <BookOpen size={14} weight="bold" />
              <span>Study Text</span>
            </button>
          </div>
        )}

        {/* Zoom & Download */}
        <div className="flex items-center gap-2">
          {viewMode === 'text' && (
            <div className="flex items-center border rounded-lg bg-surface" style={{ borderColor: 'var(--border)' }}>
              <button
                onClick={() => setZoom(z => Math.max(70, z - 10))}
                aria-label="Zoom out"
                className="p-1.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <MagnifyingGlassMinus size={16} />
              </button>
              <span className="text-xs px-2 font-mono font-medium" style={{ color: 'var(--text)' }}>
                {zoom}%
              </span>
              <button
                onClick={() => setZoom(z => Math.min(150, z + 10))}
                aria-label="Zoom in"
                className="p-1.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <MagnifyingGlassPlus size={16} />
              </button>
            </div>
          )}

          <button
            onClick={handleDownload}
            aria-label="Download original document"
            className="p-1.5 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            title="Download original document"
          >
            <DownloadSimple size={16} />
          </button>
        </div>
      </div>

      {/* Main Document Content Canvas */}
      {viewMode === 'pdf' && documentViewUrl ? (
        <div className="flex-1 w-full h-full bg-zinc-200 dark:bg-zinc-950 p-2 sm:p-4 flex flex-col items-center overflow-hidden">
          <div
            className="w-full h-full max-w-5xl bg-white dark:bg-zinc-900 rounded-xl shadow-lg border overflow-hidden flex flex-col"
            style={{ borderColor: 'var(--border)' }}
          >
            <div
              className="flex items-center justify-between px-4 py-2 border-b text-xs font-semibold"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
            >
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span style={{ color: 'var(--text)' }}>Original PDF Visual View</span>
              </div>
              <span style={{ color: 'var(--text-muted)' }}>Page {currentPage} of {totalPages}</span>
            </div>

            <iframe
              key={`${doc.id}-p${currentPage}`}
              src={`${documentViewUrl}#page=${currentPage}&toolbar=1&navpanes=0`}
              title={doc.name}
              className="w-full flex-1 border-0 min-h-[600px] bg-white"
            />
          </div>
        </div>
      ) : isLoadingPdf ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8">
          <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Loading original PDF viewer...
          </p>
        </div>
      ) : (
        /* Study Text Mode (Selectable Highlights & Notes) */
        <div
          ref={viewerContainerRef}
          onMouseUp={handleMouseUp}
          className="flex-1 overflow-y-auto p-8 flex justify-center bg-zinc-100 dark:bg-zinc-950/40 relative"
        >
          <div
            id={`doc-page-${currentPage}`}
            className="w-full max-w-2xl bg-white dark:bg-zinc-900 rounded-xl shadow-md p-10 min-h-[680px] transition-all flex flex-col justify-between border"
            style={{
              borderColor: 'var(--border)',
              transform: `scale(${zoom / 100})`,
              transformOrigin: 'top center',
            }}
          >
            <div>
              <div
                className="flex items-center justify-between pb-4 mb-6 border-b text-xs text-muted"
                style={{ borderColor: 'var(--border)' }}
              >
                <span className="font-semibold uppercase tracking-wider">{doc.name}</span>
                <span>Page {currentPage} of {totalPages}</span>
              </div>

              {/* Document Text Body */}
              <div
                className="prose dark:prose-invert max-w-none text-sm leading-relaxed whitespace-pre-line font-sans"
                style={{ color: 'var(--text)' }}
              >
                {currentPageData?.content || 'No text extracted for this page.'}
              </div>

              {/* Highlights on this page */}
              {pageHighlights.length > 0 && (
                <div className="mt-8 pt-4 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
                  <span
                    className="text-xs font-semibold uppercase tracking-wider block"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Highlights on this page ({pageHighlights.length})
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {pageHighlights.map(h => (
                      <div
                        key={h.id}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all shadow-sm"
                        style={{
                          backgroundColor: HIGHLIGHT_COLORS[h.color]?.bg || '#FEF08A',
                          color: '#08101B',
                          border: `1px solid ${HIGHLIGHT_COLORS[h.color]?.border || '#FACC15'}`,
                        }}
                      >
                        <span className="max-w-[180px] truncate">&quot;{h.text}&quot;</span>
                        <button
                          onClick={e => {
                            e.stopPropagation()
                            removeHighlight(h.id)
                          }}
                          className="hover:text-red-600 cursor-pointer"
                          title="Remove highlight"
                        >
                          <Trash size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-6 mt-8 border-t text-center text-xs text-muted" style={{ borderColor: 'var(--border)' }}>
              TutorBuddy Study Text View • Page {currentPage}
            </div>
          </div>
        </div>
      )}

      {/* Floating Text Selection Context Menu (Reader Mode) */}
      {menuPosition && selectedText && (
        <div
          className="fixed z-50 rounded-2xl shadow-2xl p-2.5 flex flex-col gap-2 border bg-surface backdrop-blur-md animate-in fade-in zoom-in-95 duration-150"
          style={{
            top: `${menuPosition.y}px`,
            left: `${menuPosition.x}px`,
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
          }}
        >
          {/* Colors row */}
          <div className="flex items-center gap-1.5 pb-2 border-b justify-center" style={{ borderColor: 'var(--border)' }}>
            {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map(c => (
              <button
                key={c}
                onClick={() => addHighlight(c)}
                className="w-5 h-5 rounded-full transition-transform hover:scale-125 border cursor-pointer"
                style={{
                  backgroundColor: HIGHLIGHT_COLORS[c].bg,
                  borderColor: HIGHLIGHT_COLORS[c].border,
                }}
                title={`Highlight in ${HIGHLIGHT_COLORS[c].label}`}
              />
            ))}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1 text-xs">
            <button
              onClick={() => readAloud(selectedText)}
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors font-medium cursor-pointer"
              style={{ color: 'var(--text)' }}
            >
              <SpeakerHigh size={14} />
              <span>Read Aloud</span>
            </button>

            <button
              onClick={() => {
                onAskTutor?.(`Explain this in Hindi: "${selectedText}"`)
                setMenuPosition(null)
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors font-medium cursor-pointer"
              style={{ color: 'var(--text)' }}
            >
              <span>Explain</span>
            </button>

            <button
              onClick={handleSaveToNotes}
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors font-medium cursor-pointer"
              style={{ color: noteSavedFeedback ? 'var(--success)' : 'var(--text)' }}
            >
              {noteSavedFeedback ? <CheckCircle size={14} weight="fill" /> : null}
              <span>{noteSavedFeedback ? 'Saved!' : 'Add to Notes'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Viewer Bottom Navigation Bar */}
      <div
        className="flex items-center justify-between px-6 py-3 border-t flex-shrink-0"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
      >
        <button
          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
          disabled={currentPage <= 1}
          aria-label="Previous page"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border hover:bg-black/5 dark:hover:bg-white/5 transition-all disabled:opacity-30 cursor-pointer"
          style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
        >
          <CaretLeft size={14} weight="bold" />
          <span>Previous</span>
        </button>

        <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
          Page {currentPage} of {totalPages}
        </span>

        <button
          onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
          disabled={currentPage >= totalPages}
          aria-label="Next page"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border hover:bg-black/5 dark:hover:bg-white/5 transition-all disabled:opacity-30 cursor-pointer"
          style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
        >
          <span>Next</span>
          <CaretRight size={14} weight="bold" />
        </button>
      </div>
    </div>
  )
}

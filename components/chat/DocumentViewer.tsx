'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import {
  MagnifyingGlassPlus,
  MagnifyingGlassMinus,
  CaretLeft,
  CaretRight,
  DownloadSimple,
  SpeakerHigh,
  Translate,
  ChatCircle,
  NotePencil,
  Trash,
  CheckCircle,
} from '@phosphor-icons/react'
import type { DocumentRow } from '@/app/actions/documents'
import { getDocumentDownloadUrl } from '@/app/actions/documents'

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

  const viewerContainerRef = useRef<HTMLDivElement>(null)
  const totalPages = Math.max(doc.page_count || 1, pages.length || 1)

  // 1. Fetch saved highlights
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

  // 2. Track studied pages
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

  // 3. Scroll to target page when citation is clicked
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

  // 4. Handle text selection
  const handleMouseUp = () => {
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
        y: Math.max(10, rect.top - 85),
      })
    }
  }

  // 5. Save highlight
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
          rects: [],
        }),
      })
      if (res.ok) {
        await fetchHighlights()
      }
    } finally {
      setMenuPosition(null)
      setSelectedText('')
      window.getSelection()?.removeAllRanges()
    }
  }

  // 6. Save selection as Personal Note
  const handleAddToNotes = async () => {
    if (!selectedText) return
    const textToSave = selectedText
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: doc.id,
          content: textToSave,
          color: 'yellow',
          sourcePage: currentPage,
        }),
      })
      if (res.ok) {
        setNoteSavedFeedback(true)
        setTimeout(() => setNoteSavedFeedback(false), 2500)
      }
    } finally {
      setMenuPosition(null)
      setSelectedText('')
      window.getSelection()?.removeAllRanges()
    }
  }

  // 6. Delete highlight
  const removeHighlight = async (highlightId: string) => {
    try {
      const res = await fetch('/api/highlights', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ highlightId }),
      })
      if (res.ok) {
        await fetchHighlights()
      }
    } catch {}
  }

  // 7. Text-To-Speech (Read Aloud)
  const readAloud = (textToRead: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(textToRead)
      utterance.rate = 0.95
      window.speechSynthesis.speak(utterance)
    }
    setMenuPosition(null)
  }

  // 8. Download Document
  const handleDownload = async () => {
    const res = await getDocumentDownloadUrl(doc.id)
    if (res.url) {
      window.open(res.url, '_blank')
    }
  }

  // Filter highlights for current page
  const pageHighlights = highlights.filter(h => h.page_number === currentPage)
  const currentPageData = pages.find(p => p.page_number === currentPage) || pages[currentPage - 1]

  return (
    <div
      className="flex flex-col h-full rounded-2xl overflow-hidden border shadow-sm relative select-text"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      {/* Viewer Top Bar */}
      <div
        className="flex items-center justify-between px-5 py-3 border-b flex-shrink-0"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
      >
        <div className="flex items-center gap-2">
          <span className="font-semibold text-sm truncate max-w-[220px]" style={{ color: 'var(--text)' }}>
            {doc.name}
          </span>
          <span
            className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            {doc.type}
          </span>
        </div>

        {/* Zoom & Download */}
        <div className="flex items-center gap-2">
          <div className="flex items-center border rounded-lg bg-surface" style={{ borderColor: 'var(--border)' }}>
            <button
              onClick={() => setZoom(z => Math.max(70, z - 10))}
              aria-label="Zoom out"
              className="p-1.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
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
              className="p-1.5 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              style={{ color: 'var(--text-muted)' }}
            >
              <MagnifyingGlassPlus size={16} />
            </button>
          </div>

          <button
            onClick={handleDownload}
            aria-label="Download original document"
            className="p-1.5 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            title="Download document"
          >
            <DownloadSimple size={16} />
          </button>
        </div>
      </div>

      {/* Main Document Content Canvas / Sheet */}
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
          {/* Header of sheet */}
          <div>
            <div className="flex items-center justify-between pb-4 mb-6 border-b text-xs text-muted" style={{ borderColor: 'var(--border)' }}>
              <span className="font-semibold uppercase tracking-wider">{doc.name}</span>
              <span>Page {currentPage} of {totalPages}</span>
            </div>

            {/* Document Text Body with Selectable Highlights */}
            <div className="prose dark:prose-invert max-w-none text-sm leading-relaxed whitespace-pre-line" style={{ color: 'var(--text)' }}>
              {currentPageData?.content || 'No text extracted for this page.'}
            </div>

            {/* Saved Highlights List on this page */}
            {pageHighlights.length > 0 && (
              <div className="mt-8 pt-4 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
                <span className="text-xs font-semibold uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>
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
                        className="hover:text-red-600"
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

          {/* Footer of sheet */}
          <div className="pt-6 mt-8 border-t text-center text-xs text-muted" style={{ borderColor: 'var(--border)' }}>
            TutorBuddy Verified Document View • Page {currentPage}
          </div>
        </div>
      </div>

      {/* Floating Text Selection Context Menu */}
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
                className="w-5 h-5 rounded-full transition-transform hover:scale-125 border"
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
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors font-medium"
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
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors font-medium"
              style={{ color: 'var(--text)' }}
            >
              <Translate size={14} />
              <span>Hindi</span>
            </button>

            <button
              onClick={() => {
                onAskTutor?.(`Explain this in English: "${selectedText}"`)
                setMenuPosition(null)
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors font-medium"
              style={{ color: 'var(--text)' }}
            >
              <Translate size={14} />
              <span>English</span>
            </button>

            <button
              onClick={() => {
                onAskTutor?.(`Can you explain: "${selectedText}"?`)
                setMenuPosition(null)
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors font-medium"
              style={{ color: 'var(--primary)' }}
            >
              <ChatCircle size={14} />
              <span>Ask Tutor</span>
            </button>

            <button
              onClick={handleAddToNotes}
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors font-medium"
              style={{ color: 'var(--text)' }}
              title="Add selection to Personal Notes"
            >
              <NotePencil size={14} />
              <span>Notes</span>
            </button>
          </div>
        </div>
      )}

      {/* Note Saved Feedback Toast */}
      {noteSavedFeedback && (
        <div
          className="absolute top-16 right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg animate-in fade-in slide-in-from-top-2"
          style={{ backgroundColor: 'var(--success)', color: '#FFFFFF' }}
        >
          <CheckCircle size={16} weight="fill" />
          <span>Saved to Personal Notes!</span>
        </div>
      )}

      {/* Bottom Page Navigation Controls */}
      <div
        className="flex items-center justify-between px-5 py-3 border-t flex-shrink-0"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
      >
        <button
          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
          disabled={currentPage <= 1}
          aria-label="Previous page"
          className="flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 transition-all"
          style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
        >
          <CaretLeft size={14} />
          <span>Previous</span>
        </button>

        <span className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
          Page {currentPage} of {totalPages}
        </span>

        <button
          onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
          disabled={currentPage >= totalPages}
          aria-label="Next page"
          className="flex items-center gap-1 px-3 py-1.5 rounded-xl border text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 transition-all"
          style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
        >
          <span>Next</span>
          <CaretRight size={14} />
        </button>
      </div>
    </div>
  )
}

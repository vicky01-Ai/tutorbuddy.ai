'use client'

import { memo, useEffect, useMemo, useState, useRef, useCallback } from 'react'
import dynamic from 'next/dynamic'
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
  Copy,
  NotePencil,
  MagnifyingGlass,
  BookBookmark,
} from '@phosphor-icons/react'
import { Maximize2, Minimize2 } from 'lucide-react'
import type { DocumentRow } from '@/app/actions/documents'
import { getDocumentDownloadUrl } from '@/app/actions/documents'
import type { NoteColor } from '@/lib/schemas/note'
import {
  ANNOTATION_COLORS,
  copyTextWithFallback,
  encodePdfNoteContent,
  extractAccurateSelectionText,
  type HighlightRecord,
  type NormalizedHighlightRect,
} from '@/lib/notes/annotation-format'
import { PdfContextMenu } from './PdfContextMenu'
import { AddPdfNoteModal } from './AddPdfNoteModal'
import { DocumentIntelligencePanel } from './DocumentIntelligencePanel'

const PdfCanvasViewer = dynamic(
  () => import('./PdfCanvasViewer').then(mod => mod.PdfCanvasViewer),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex flex-col items-center justify-center p-12 gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
          Loading original PDF viewer...
        </p>
      </div>
    ),
  }
)

export type HighlightColor = NoteColor
export type HighlightItem = HighlightRecord

export interface DocumentPageContent {
  page_number: number
  content: string
}

interface DocumentViewerProps {
  document: DocumentRow
  pages: DocumentPageContent[]
  initialPage?: number | null
  targetPage?: number | null
  onAskTutor?: (question: string) => void
  isFullMode?: boolean
  onToggleFullMode?: () => void
  isVisible?: boolean
  isResizing?: boolean
}

const COLOR_KEYS: NoteColor[] = ['yellow', 'green', 'blue', 'pink', 'purple', 'orange']
const PDF_ZOOM_STORAGE_KEY = 'pdfZoom'
const MIN_PDF_ZOOM = 50
const MAX_PDF_ZOOM = 300
const PDF_ZOOM_STEP = 10

function clampPdfZoom(value: number): number {
  if (!Number.isFinite(value)) return 100
  return Math.min(MAX_PDF_ZOOM, Math.max(MIN_PDF_ZOOM, Math.round(value / PDF_ZOOM_STEP) * PDF_ZOOM_STEP))
}

export const DocumentViewer = memo(function DocumentViewer({
  document: doc,
  pages,
  initialPage = 1,
  targetPage,
  onAskTutor,
  isFullMode = false,
  onToggleFullMode,
  isVisible = true,
  isResizing = false,
}: DocumentViewerProps) {
  const totalPages = Math.max(doc.page_count || 1, pages.length || 1)
  const clampedInitialPage = Math.min(Math.max(1, initialPage || 1), totalPages)

  const [currentPage, setCurrentPage] = useState(clampedInitialPage)
  const [zoom, setZoom] = useState(100)
  const [highlights, setHighlights] = useState<HighlightRecord[]>([])
  const [selectedText, setSelectedText] = useState('')
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null)

  // PDF text selection & contextual menu state
  const [pdfSelection, setPdfSelection] = useState<{
    text: string
    rects: NormalizedHighlightRect[]
  } | null>(null)
  const [matchedHighlights, setMatchedHighlights] = useState<HighlightRecord[]>([])
  const [pdfContextMenuPos, setPdfContextMenuPos] = useState<{ x: number; y: number } | null>(null)
  const [isSavingHighlight, setIsSavingHighlight] = useState(false)

  // Add to Notes modal state
  const [noteModalOpen, setNoteModalOpen] = useState(false)
  const [noteModalText, setNoteModalText] = useState('')
  const [noteModalPage, setNoteModalPage] = useState(1)
  const [isSavingNote, setIsSavingNote] = useState(false)
  const [noteSaveError, setNoteSaveError] = useState<string | null>(null)

  // Toast feedback
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const [intelligenceTab, setIntelligenceTab] = useState<'search' | 'chapters' | null>(null)

  // View mode: PDF mode for PDFs, Study Text for others
  const [viewMode, setViewMode] = useState<'pdf' | 'text'>(doc.type === 'pdf' ? 'pdf' : 'text')

  const viewerRootRef = useRef<HTMLDivElement>(null)
  const viewportHostRef = useRef<HTMLDivElement>(null)
  const viewerContainerRef = useRef<HTMLDivElement>(null)
  const zoomLabelRef = useRef<HTMLSpanElement>(null)
  const textScrollTopRef = useRef(0)
  const liveZoomRef = useRef<number>(100)
  const renderedZoomRef = useRef<number>(100)
  const zoomRafRef = useRef<number | null>(null)
  const zoomCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pinchStateRef = useRef<{ startDist: number; startZoom: number } | null>(null)

  // Restore saved PDF zoom from localStorage on mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PDF_ZOOM_STORAGE_KEY)
      if (saved !== null) {
        const parsed = clampPdfZoom(parseFloat(saved))
        liveZoomRef.current = parsed
        renderedZoomRef.current = parsed
        requestAnimationFrame(() => {
          setZoom(parsed)
          if (viewportHostRef.current) {
            viewportHostRef.current.style.setProperty('--pdf-live-ratio', '1')
            viewportHostRef.current.style.setProperty('--study-text-scale', String(parsed / 100))
          }
        })
      }
    } catch {}
  }, [])

  const getActiveScrollContainer = useCallback((): HTMLElement | null => {
    if (viewMode === 'text') return viewerContainerRef.current
    return (
      (viewportHostRef.current?.querySelector('[data-testid="pdf-scroll-container"]') as HTMLElement | null) ||
      null
    )
  }, [viewMode])

  const commitPdfZoom = useCallback((nextZoom: number) => {
    const clamped = clampPdfZoom(nextZoom)
    liveZoomRef.current = clamped
    setZoom(clamped)
    try {
      window.localStorage.setItem(PDF_ZOOM_STORAGE_KEY, String(clamped))
    } catch {}
  }, [])

  const applyPdfZoom = useCallback(
    (
      nextZoom: number,
      options?: { anchor?: { x: number; y: number }; immediateCommit?: boolean }
    ) => {
      const prevZoom = liveZoomRef.current
      const clamped = clampPdfZoom(nextZoom)
      if (clamped === prevZoom && !options?.immediateCommit) return

      liveZoomRef.current = clamped
      const anchor = options?.anchor

      const applyDomZoom = () => {
        if (zoomLabelRef.current) {
          zoomLabelRef.current.textContent = `${clamped}%`
        }
        if (viewportHostRef.current) {
          const ratio = renderedZoomRef.current > 0 ? clamped / renderedZoomRef.current : 1
          viewportHostRef.current.style.setProperty('--pdf-live-ratio', String(ratio))
          viewportHostRef.current.style.setProperty('--study-text-scale', String(clamped / 100))
        }

        const scrollEl = getActiveScrollContainer()
        if (scrollEl && prevZoom > 0 && clamped !== prevZoom) {
          const scaleFactor = clamped / prevZoom
          const rect = scrollEl.getBoundingClientRect()
          const anchorX = anchor ? anchor.x - rect.left : rect.width / 2
          const anchorY = anchor ? anchor.y - rect.top : rect.height / 2
          scrollEl.scrollLeft = Math.max(0, (scrollEl.scrollLeft + anchorX) * scaleFactor - anchorX)
          scrollEl.scrollTop = Math.max(0, (scrollEl.scrollTop + anchorY) * scaleFactor - anchorY)
        }
      }

      if (zoomRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(zoomRafRef.current)
      }
      if (typeof requestAnimationFrame === 'function') {
        zoomRafRef.current = requestAnimationFrame(() => {
          zoomRafRef.current = null
          applyDomZoom()
        })
      } else {
        applyDomZoom()
      }

      if (zoomCommitTimerRef.current) {
        clearTimeout(zoomCommitTimerRef.current)
        zoomCommitTimerRef.current = null
      }

      if (options?.immediateCommit) {
        commitPdfZoom(clamped)
      } else {
        zoomCommitTimerRef.current = setTimeout(() => {
          zoomCommitTimerRef.current = null
          commitPdfZoom(liveZoomRef.current)
        }, 150)
      }
    },
    [commitPdfZoom, getActiveScrollContainer]
  )

  const handlePdfZoomRendered = useCallback((renderedZoom: number) => {
    renderedZoomRef.current = renderedZoom
    if (viewportHostRef.current) {
      const ratio = renderedZoom > 0 ? liveZoomRef.current / renderedZoom : 1
      viewportHostRef.current.style.setProperty('--pdf-live-ratio', String(ratio))
    }
  }, [])

  useEffect(() => {
    return () => {
      if (zoomRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(zoomRafRef.current)
      }
      if (zoomCommitTimerRef.current) {
        clearTimeout(zoomCommitTimerRef.current)
      }
    }
  }, [])

  // Wheel zoom (Ctrl/Cmd + wheel + trackpad pinch) & two-finger touch pinch on PDF/document viewport
  useEffect(() => {
    const el = viewportHostRef.current
    if (!el) return

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      if (e.deltaY === 0) return

      const delta = e.deltaY < 0 ? PDF_ZOOM_STEP : -PDF_ZOOM_STEP
      applyPdfZoom(liveZoomRef.current + delta, {
        anchor: { x: e.clientX, y: e.clientY },
      })
    }

    const getTouchDist = (t0: Touch, t1: Touch) =>
      Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY)

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchStateRef.current = {
          startDist: getTouchDist(e.touches[0], e.touches[1]),
          startZoom: liveZoomRef.current,
        }
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinchStateRef.current) return
      e.preventDefault()
      e.stopPropagation()
      const dist = getTouchDist(e.touches[0], e.touches[1])
      if (pinchStateRef.current.startDist <= 0) return
      const nextRaw = pinchStateRef.current.startZoom * (dist / pinchStateRef.current.startDist)
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2
      applyPdfZoom(nextRaw, { anchor: { x: midX, y: midY } })
    }

    const onTouchEnd = () => {
      if (pinchStateRef.current) {
        pinchStateRef.current = null
        if (zoomCommitTimerRef.current) {
          clearTimeout(zoomCommitTimerRef.current)
          zoomCommitTimerRef.current = null
        }
        commitPdfZoom(liveZoomRef.current)
      }
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
    }
  }, [applyPdfZoom, commitPdfZoom])

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (isVisible && viewMode === 'text' && viewerContainerRef.current) {
      const el = viewerContainerRef.current
      requestAnimationFrame(() => {
        el.scrollTop = textScrollTopRef.current
      })
    }
  }, [isVisible, viewMode])

  // Fetch saved highlights for this document (never stale-cached)
  const fetchHighlights = useCallback(async () => {
    try {
      const res = await fetch(`/api/highlights?documentId=${doc.id}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      })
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

  // Track studied pages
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

  // Navigate to target page when citation or deep-link triggers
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

  // Keyboard shortcuts when PDF/Document viewer has focus: Ctrl+C copy & Ctrl/Cmd +, -, 0 zoom
  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey) return

      // Never override shortcuts inside chat inputs, note editors, search fields, etc.
      const activeEl = document.activeElement as HTMLElement | null
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable)
      ) {
        return
      }
      if (noteModalOpen) return

      const root = viewerRootRef.current
      if (!root) return

      const viewerHasFocus = Boolean(activeEl && root.contains(activeEl))

      if (viewerHasFocus && !e.shiftKey && !e.altKey) {
        if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
          e.preventDefault()
          applyPdfZoom(liveZoomRef.current + PDF_ZOOM_STEP, { immediateCommit: true })
          return
        }
        if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
          e.preventDefault()
          applyPdfZoom(liveZoomRef.current - PDF_ZOOM_STEP, { immediateCommit: true })
          return
        }
        if (e.key === '0' || e.code === 'Numpad0') {
          e.preventDefault()
          applyPdfZoom(100, { immediateCommit: true })
          return
        }
      }

      const isCopyCombo = !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'c'
      if (!isCopyCombo) return

      const selection = window.getSelection()
      const hasDomSelectionInsideViewer = Boolean(
        selection &&
          !selection.isCollapsed &&
          selection.anchorNode &&
          root.contains(selection.anchorNode)
      )

      let textToCopy = ''
      if (hasDomSelectionInsideViewer && selection) {
        const pageSurface = root.querySelector('[data-testid="pdf-page-surface"]') as HTMLElement | null
        const extracted = extractAccurateSelectionText(selection, pageSurface)
        textToCopy = extracted.text || selection.toString().trim()
      } else if (viewerHasFocus && pdfSelection?.text) {
        textToCopy = pdfSelection.text
      } else if (viewerHasFocus && selectedText) {
        textToCopy = selectedText
      }

      if (!textToCopy) return

      e.preventDefault()
      const copied = await copyTextWithFallback(textToCopy)
      if (copied) {
        showToast('Text copied successfully!')
      } else {
        showToast('Unable to access clipboard. Please grant clipboard permission.', 'error')
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [noteModalOpen, pdfSelection, selectedText, showToast, applyPdfZoom])

  // Handle text selection in Study Text Mode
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

  // Save Highlight (works from both PDF right-click menu & Study Text floating toolbar)
  const addHighlight = async (
    color: NoteColor,
    overrideText?: string,
    overrideRects?: NormalizedHighlightRect[]
  ) => {
    const textToSave = (overrideText ?? (viewMode === 'pdf' ? pdfSelection?.text : selectedText) ?? '').trim()
    if (!textToSave || isSavingHighlight) return

    const rectsToSave = overrideRects ?? (viewMode === 'pdf' ? pdfSelection?.rects ?? [] : [])

    setIsSavingHighlight(true)
    try {
      const res = await fetch('/api/highlights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: doc.id,
          pageNumber: currentPage,
          text: textToSave,
          color,
          rects: rectsToSave,
        }),
      })

      if (res.ok) {
        const json = await res.json()
        if (json.highlight) {
          setHighlights(prev => [...prev, json.highlight])
        }
        showToast('Highlight saved!')
      } else {
        const err = await res.json().catch(() => null)
        showToast(err?.error || 'Failed to save highlight.', 'error')
      }
    } catch {
      showToast('Network error while saving highlight.', 'error')
    } finally {
      setIsSavingHighlight(false)
      setPdfContextMenuPos(null)
      setMenuPosition(null)
      setPdfSelection(null)
      window.getSelection()?.removeAllRanges()
    }
  }

  // Update existing highlight colour(s) without creating duplicates
  const updateHighlightColor = async (highlightIds: string[], color: NoteColor) => {
    if (highlightIds.length === 0 || isSavingHighlight) return
    const idSet = new Set(highlightIds)
    const previousHighlights = highlights

    setHighlights(prev => prev.map(h => (idSet.has(h.id) ? { ...h, color } : h)))
    setMatchedHighlights(prev => prev.map(h => (idSet.has(h.id) ? { ...h, color } : h)))
    setPdfContextMenuPos(null)
    setPdfSelection(null)
    window.getSelection()?.removeAllRanges()

    setIsSavingHighlight(true)
    try {
      const res = await fetch('/api/highlights', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          highlightIds.length === 1
            ? { highlightId: highlightIds[0], color }
            : { highlightIds, color }
        ),
      })
      if (res.ok) {
        showToast('Highlight colour updated!')
      } else {
        setHighlights(previousHighlights)
        showToast('Failed to update highlight colour.', 'error')
      }
    } catch {
      setHighlights(previousHighlights)
      showToast('Failed to update highlight colour.', 'error')
    } finally {
      setIsSavingHighlight(false)
    }
  }

  // Remove ONLY selected exact highlight ID(s), preserving other page highlights & notes
  const removeHighlight = async (highlightIdsInput: string | string[]) => {
    const highlightIds = Array.isArray(highlightIdsInput) ? highlightIdsInput : [highlightIdsInput]
    if (highlightIds.length === 0 || isSavingHighlight) return

    const idSet = new Set(highlightIds)
    const previousHighlights = highlights

    setHighlights(prev => prev.filter(h => !idSet.has(h.id)))
    setMatchedHighlights([])
    setPdfContextMenuPos(null)
    setPdfSelection(null)
    window.getSelection()?.removeAllRanges()

    setIsSavingHighlight(true)
    try {
      const res =
        highlightIds.length === 1
          ? await fetch(`/api/highlights?id=${highlightIds[0]}`, { method: 'DELETE' })
          : await fetch('/api/highlights', {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ highlightIds }),
            })

      if (res.ok) {
        showToast('Highlight removed successfully!')
      } else {
        setHighlights(previousHighlights)
        showToast('Failed to remove highlight.', 'error')
      }
    } catch {
      setHighlights(previousHighlights)
      showToast('Failed to remove highlight.', 'error')
    } finally {
      setIsSavingHighlight(false)
    }
  }

  // Copy text action
  const handleCopyText = async (overrideText?: string) => {
    const textToCopy = (overrideText ?? pdfSelection?.text ?? selectedText ?? '').trim()
    setPdfContextMenuPos(null)
    setMenuPosition(null)
    if (!textToCopy) return

    const ok = await copyTextWithFallback(textToCopy)
    if (ok) {
      showToast('Text copied successfully!')
    } else {
      showToast('Clipboard access was denied. Try Ctrl+C / Cmd+C directly.', 'error')
    }
  }

  // Open Add to Notes modal pre-filled with selected PDF text
  const openAddNoteModal = (textOverride?: string) => {
    const chosen = (textOverride ?? pdfSelection?.text ?? selectedText ?? '').trim()
    if (!chosen) return
    setNoteModalText(chosen)
    setNoteModalPage(currentPage)
    setNoteSaveError(null)
    setPdfContextMenuPos(null)
    setMenuPosition(null)
    setNoteModalOpen(true)
    window.getSelection()?.removeAllRanges()
  }

  // Save Note from Add Note Modal
  const handleSavePdfNote = async ({
    additionalNote,
    color,
  }: {
    additionalNote: string
    color: NoteColor
  }) => {
    if (isSavingNote) return
    const encodedContent = encodePdfNoteContent(noteModalText, additionalNote)
    if (!encodedContent.trim()) return

    setIsSavingNote(true)
    setNoteSaveError(null)
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: doc.id,
          content: encodedContent,
          color,
          sourcePage: noteModalPage,
        }),
      })
      if (res.ok) {
        setNoteModalOpen(false)
        setPdfSelection(null)
        showToast('Note saved to Personal Notes & Highlights!')
      } else {
        const json = await res.json().catch(() => null)
        setNoteSaveError(json?.error || 'Could not save note.')
      }
    } catch {
      setNoteSaveError('Network error while saving note.')
    } finally {
      setIsSavingNote(false)
    }
  }

  // Read aloud using browser TTS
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

  const currentPageData = useMemo(
    () => pages.find(p => p.page_number === currentPage),
    [pages, currentPage]
  )
  const pageHighlights = useMemo(
    () => highlights.filter(h => h.page_number === currentPage),
    [highlights, currentPage]
  )

  const handleSwitchToTextMode = useCallback(() => setViewMode('text'), [])
  const handlePdfSelectionChange = useCallback(
    (payload: { text: string; rects: NormalizedHighlightRect[] } | null) => setPdfSelection(payload),
    []
  )
  const handlePdfTextContextMenu = useCallback(
    (payload: {
      text: string
      rects: NormalizedHighlightRect[]
      matchedHighlights: HighlightRecord[]
      x: number
      y: number
    }) => {
      setPdfSelection({ text: payload.text, rects: payload.rects })
      setMatchedHighlights(payload.matchedHighlights)
      setPdfContextMenuPos({ x: payload.x, y: payload.y })
    },
    []
  )
  const handlePdfHighlightClick = useCallback(
    (matched: HighlightRecord[], x: number, y: number) => {
      const combinedText = matched.map(h => h.text).join('\n')
      const combinedRects = matched.flatMap(h => h.rects || [])
      setPdfSelection({ text: combinedText, rects: combinedRects })
      setMatchedHighlights(matched)
      setPdfContextMenuPos({ x, y })
    },
    []
  )

  return (
    <div
      ref={viewerRootRef}
      tabIndex={-1}
      className="flex flex-col h-full w-full min-w-0 rounded-2xl overflow-hidden border shadow-sm relative select-text outline-none"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      {/* Toast Notification Banner */}
      {toast && (
        <div
          role="status"
          data-testid="pdf-viewer-toast"
          className="absolute top-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold shadow-lg border backdrop-blur-md animate-in fade-in zoom-in-95 duration-150"
          style={{
            backgroundColor: toast.type === 'error' ? 'var(--danger-bg)' : 'var(--surface)',
            borderColor: toast.type === 'error' ? 'var(--danger)' : 'var(--primary)',
            color: toast.type === 'error' ? 'var(--danger)' : 'var(--text)',
          }}
        >
          {toast.type === 'success' && <CheckCircle size={15} weight="fill" style={{ color: 'var(--success)' }} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Compact Viewer Top Bar (~44px, single line with file name, view icons & zoom) */}
      <div
        data-testid="pdf-panel-header"
        className="min-h-[44px] sm:h-11 flex items-center justify-between px-2.5 sm:px-3 py-1 border-b flex-shrink-0 gap-1.5 min-w-0 overflow-x-auto scrollbar-none"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-semibold text-xs sm:text-sm truncate max-w-[110px] sm:max-w-[160px]" style={{ color: 'var(--text)' }}>
            {doc.name}
          </span>
          <span
            className="hidden sm:inline-block text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            {doc.type}
          </span>
        </div>

        {/* Icon-only View Mode Switcher (Original PDF vs Study Text) */}
        {doc.type === 'pdf' && (
          <div
            className="flex items-center gap-0.5 p-0.5 rounded-xl border flex-shrink-0"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            role="group"
            aria-label="Document view mode"
          >
            <button
              type="button"
              data-testid="view-mode-pdf-btn"
              onClick={() => setViewMode('pdf')}
              aria-label="Original PDF"
              aria-pressed={viewMode === 'pdf'}
              title="Original PDF"
              className={`w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-all cursor-pointer ${
                viewMode === 'pdf'
                  ? 'shadow-2xs'
                  : 'hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              style={{
                backgroundColor: viewMode === 'pdf' ? 'var(--primary)' : 'transparent',
                color: viewMode === 'pdf' ? '#FFFFFF' : 'var(--text-muted)',
              }}
            >
              <Eye size={17} weight={viewMode === 'pdf' ? 'fill' : 'bold'} />
            </button>

            <button
              type="button"
              data-testid="view-mode-text-btn"
              onClick={() => setViewMode('text')}
              aria-label="Study Text"
              aria-pressed={viewMode === 'text'}
              title="Study Text"
              className={`w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-all cursor-pointer ${
                viewMode === 'text'
                  ? 'shadow-2xs'
                  : 'hover:bg-black/5 dark:hover:bg-white/5'
              }`}
              style={{
                backgroundColor: viewMode === 'text' ? 'var(--primary)' : 'transparent',
                color: viewMode === 'text' ? '#FFFFFF' : 'var(--text-muted)',
              }}
            >
              <BookOpen size={17} weight={viewMode === 'text' ? 'fill' : 'bold'} />
            </button>
          </div>
        )}

        {/* Zoom (50%-300%), Download & Full Mode Toggle */}
        <div className="flex items-center gap-1 flex-shrink-0">
          <div className="flex items-center border rounded-lg bg-surface" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => applyPdfZoom(liveZoomRef.current - PDF_ZOOM_STEP, { immediateCommit: true })}
              aria-label="Zoom out"
              title="Zoom out (Ctrl + -)"
              className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <MagnifyingGlassMinus size={15} />
            </button>
            <span
              ref={zoomLabelRef}
              data-testid="pdf-zoom-reset"
              onDoubleClick={() => applyPdfZoom(100, { immediateCommit: true })}
              title="Double-click to reset zoom (100%)"
              className="text-[11px] px-1.5 font-mono font-medium select-none cursor-pointer"
              style={{ color: 'var(--text)' }}
            >
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => applyPdfZoom(liveZoomRef.current + PDF_ZOOM_STEP, { immediateCommit: true })}
              aria-label="Zoom in"
              title="Zoom in (Ctrl + +)"
              className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <MagnifyingGlassPlus size={15} />
            </button>
          </div>

          <button
            type="button"
            data-testid="pdf-search-toggle"
            onClick={() => setIntelligenceTab(curr => (curr === 'search' ? null : 'search'))}
            aria-label="Search document"
            aria-pressed={intelligenceTab === 'search'}
            title="Semantic search in document"
            className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer"
            style={{
              backgroundColor: intelligenceTab === 'search' ? 'var(--primary-soft)' : 'transparent',
              borderColor: intelligenceTab === 'search' ? 'var(--primary)' : 'var(--border)',
              color: intelligenceTab === 'search' ? 'var(--primary)' : 'var(--text-muted)',
            }}
          >
            <MagnifyingGlass size={15} weight="bold" />
          </button>

          <button
            type="button"
            data-testid="pdf-chapters-toggle"
            onClick={() => setIntelligenceTab(curr => (curr === 'chapters' ? null : 'chapters'))}
            aria-label="Chapters and summaries"
            aria-pressed={intelligenceTab === 'chapters'}
            title="Chapters & Summaries"
            className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer"
            style={{
              backgroundColor: intelligenceTab === 'chapters' ? 'var(--primary-soft)' : 'transparent',
              borderColor: intelligenceTab === 'chapters' ? 'var(--primary)' : 'var(--border)',
              color: intelligenceTab === 'chapters' ? 'var(--primary)' : 'var(--text-muted)',
            }}
          >
            <BookBookmark size={15} weight="bold" />
          </button>

          <button
            onClick={handleDownload}
            aria-label="Download original document"
            className="w-9 h-9 min-w-[36px] min-h-[36px] hidden sm:flex items-center justify-center rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            title="Download original document"
          >
            <DownloadSimple size={15} />
          </button>

          {onToggleFullMode && (
            <button
              type="button"
              data-testid={isFullMode ? 'pdf-exit-full-mode-btn' : 'pdf-enter-full-mode-btn'}
              onClick={onToggleFullMode}
              title={isFullMode ? 'Exit Full Mode' : 'Full Mode'}
              aria-label={isFullMode ? 'Exit Full Mode' : 'Expand PDF to Full Mode'}
              className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-lg bg-transparent hover:bg-black/5 dark:hover:bg-white/5 active:scale-95 transition-colors flex items-center justify-center cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              {isFullMode ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          )}
        </div>
      </div>

      {/* Main Document Content Canvas (wheel/pinch zoom viewport host) */}
      <div
        ref={viewportHostRef}
        data-testid="pdf-viewport-host"
        style={
          {
            '--pdf-live-ratio': '1',
            '--study-text-scale': String(zoom / 100),
          } as React.CSSProperties
        }
        className="flex-1 w-full min-h-0 flex flex-col overflow-hidden"
      >
        <DocumentIntelligencePanel
          documentId={doc.id}
          pages={pages}
          activeTab={intelligenceTab}
          onClose={() => setIntelligenceTab(null)}
          onJumpToPage={pageNum => setCurrentPage(Math.min(Math.max(1, pageNum), totalPages))}
          onAskTutor={onAskTutor}
        />
      {viewMode === 'pdf' ? (
        <div className="flex-1 w-full h-full min-h-0 flex flex-col items-center overflow-hidden">
          <div
            className="w-full flex items-center justify-between px-3 py-1 border-b text-xs font-semibold flex-shrink-0"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
          >
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span style={{ color: 'var(--text)' }}>Original Visual PDF</span>
              {pageHighlights.length > 0 && (
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold"
                  style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
                >
                  {pageHighlights.length} {pageHighlights.length === 1 ? 'highlight' : 'highlights'}
                </span>
              )}
            </div>
            <span style={{ color: 'var(--text-muted)' }}>Page {currentPage} of {totalPages}</span>
          </div>

          <PdfCanvasViewer
            documentId={doc.id}
            currentPage={currentPage}
            zoom={zoom}
            isVisible={isVisible}
            isResizing={isResizing}
            pageHighlights={pageHighlights}
            onZoomRendered={handlePdfZoomRendered}
            onSwitchToTextMode={handleSwitchToTextMode}
            onSelectionChange={handlePdfSelectionChange}
            onTextContextMenu={handlePdfTextContextMenu}
            onHighlightClick={handlePdfHighlightClick}
          />
        </div>
      ) : (
        /* Study Text Mode (Selectable Highlights & Notes) */
        <div
          ref={viewerContainerRef}
          onMouseUp={handleMouseUp}
          onScroll={e => {
            textScrollTopRef.current = e.currentTarget.scrollTop
          }}
          style={{
            scrollbarGutter: 'stable',
            pointerEvents: isResizing ? 'none' : undefined,
            userSelect: isResizing ? 'none' : undefined,
          }}
          className="flex-1 overflow-y-auto overflow-x-auto p-6 sm:p-8 flex justify-center bg-zinc-100 dark:bg-zinc-950/40 relative"
        >
          <div
            id={`doc-page-${currentPage}`}
            className="w-full max-w-2xl bg-white dark:bg-zinc-900 rounded-xl shadow-md p-6 sm:p-10 min-h-[680px] flex flex-col justify-between border"
            style={{
              borderColor: 'var(--border)',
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

              {/* Document Text Body (scaled via --study-text-scale) */}
              <div
                data-testid="study-text-body"
                className="prose dark:prose-invert max-w-none leading-relaxed whitespace-pre-line font-sans"
                style={{
                  color: 'var(--text)',
                  fontSize: 'calc(0.875rem * var(--study-text-scale, 1))',
                }}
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
                          backgroundColor: ANNOTATION_COLORS[h.color]?.bg || '#FEF08A',
                          color: '#08101B',
                          border: `1px solid ${ANNOTATION_COLORS[h.color]?.border || '#FACC15'}`,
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
      </div>

      {/* Right-Click Contextual Menu for Original PDF Text & Existing Highlights */}
      <PdfContextMenu
        key={pdfContextMenuPos ? `${pdfContextMenuPos.x}-${pdfContextMenuPos.y}-${matchedHighlights.map(m => m.id).join(',')}` : 'closed'}
        position={pdfContextMenuPos}
        matchedHighlights={matchedHighlights}
        isSaving={isSavingHighlight}
        onSelectColor={color => addHighlight(color)}
        onChangeHighlightColor={(ids, color) => updateHighlightColor(ids, color)}
        onRemoveHighlights={ids => removeHighlight(ids)}
        onAddToNotes={() => openAddNoteModal()}
        onCopyText={() => handleCopyText()}
        onExplainSelection={
          onAskTutor
            ? () => {
                const chosen = (pdfSelection?.text ?? selectedText ?? '').trim()
                setPdfContextMenuPos(null)
                setMatchedHighlights([])
                window.getSelection()?.removeAllRanges()
                if (chosen) {
                  onAskTutor(`Explain this excerpt from Page ${currentPage} clearly:\n\n"${chosen}"`)
                }
              }
            : undefined
        }
        onClose={() => {
          setPdfContextMenuPos(null)
          setMatchedHighlights([])
        }}
      />

      {/* Add to Notes Modal */}
      <AddPdfNoteModal
        isOpen={noteModalOpen}
        documentName={doc.name}
        pageNumber={noteModalPage}
        selectedText={noteModalText}
        isSaving={isSavingNote}
        error={noteSaveError}
        onSave={handleSavePdfNote}
        onCancel={() => {
          setNoteModalOpen(false)
          setNoteSaveError(null)
        }}
      />

      {/* Floating Text Selection Context Menu (Study Text Mode) */}
      {menuPosition && selectedText && (
        <div
          onMouseDown={e => e.preventDefault()}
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
            {COLOR_KEYS.map(c => (
              <button
                key={c}
                onClick={() => addHighlight(c, selectedText, [])}
                className="w-5 h-5 rounded-full transition-transform hover:scale-125 border cursor-pointer"
                style={{
                  backgroundColor: ANNOTATION_COLORS[c].bg,
                  borderColor: ANNOTATION_COLORS[c].border,
                }}
                title={`Highlight in ${ANNOTATION_COLORS[c].label}`}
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
              onClick={() => handleCopyText(selectedText)}
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors font-medium cursor-pointer"
              style={{ color: 'var(--text)' }}
            >
              <Copy size={14} />
              <span>Copy</span>
            </button>

            <button
              onClick={() => {
                onAskTutor?.(`Explain this clearly: "${selectedText}"`)
                setMenuPosition(null)
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors font-medium cursor-pointer"
              style={{ color: 'var(--text)' }}
            >
              <span>Explain</span>
            </button>

            <button
              onClick={() => openAddNoteModal(selectedText)}
              className="flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors font-medium cursor-pointer"
              style={{ color: 'var(--text)' }}
            >
              <NotePencil size={14} />
              <span>Add to Notes</span>
            </button>
          </div>
        </div>
      )}

      {/* Viewer Bottom Navigation Bar */}
      <div
        className="flex items-center justify-between px-4 py-1.5 border-t flex-shrink-0"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
      >
        <button
          onClick={() => {
            setMatchedHighlights([])
            setPdfContextMenuPos(null)
            setCurrentPage(p => Math.max(1, p - 1))
          }}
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
          onClick={() => {
            setMatchedHighlights([])
            setPdfContextMenuPos(null)
            setCurrentPage(p => Math.min(totalPages, p + 1))
          }}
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
})

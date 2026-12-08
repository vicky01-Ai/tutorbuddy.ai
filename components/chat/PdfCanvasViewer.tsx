'use client'

import React, { memo, useEffect, useRef, useState } from 'react'
import { WarningCircle, ArrowClockwise, ArrowSquareOut, BookOpen } from '@phosphor-icons/react'
import {
  ANNOTATION_COLORS,
  extractAccurateSelectionText,
  findMatchingHighlights,
  type HighlightRecord,
  type NormalizedHighlightRect,
} from '@/lib/notes/annotation-format'

export interface PdfSelectionPayload {
  text: string
  rects: NormalizedHighlightRect[]
  matchedHighlights: HighlightRecord[]
  x: number
  y: number
}

interface PdfCanvasViewerProps {
  documentId: string
  currentPage: number
  zoom: number // percentage, e.g. 100
  isVisible?: boolean
  isResizing?: boolean
  pageHighlights?: HighlightRecord[]
  onTotalPagesLoaded?: (pages: number) => void
  onZoomRendered?: (renderedZoom: number) => void
  onSwitchToTextMode?: () => void
  onTextContextMenu?: (payload: PdfSelectionPayload) => void
  onHighlightClick?: (highlights: HighlightRecord[], x: number, y: number) => void
  onSelectionChange?: (payload: { text: string; rects: NormalizedHighlightRect[] } | null) => void
}

export const PdfCanvasViewer = memo(function PdfCanvasViewer({
  documentId,
  currentPage,
  zoom,
  isVisible = true,
  isResizing = false,
  pageHighlights = [],
  onTotalPagesLoaded,
  onZoomRendered,
  onSwitchToTextMode,
  onTextContextMenu,
  onHighlightClick,
  onSelectionChange,
}: PdfCanvasViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const pageWrapperRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const textLayerRef = useRef<HTMLDivElement | null>(null)
  const scrollPosRef = useRef({ top: 0, left: 0 })
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pdfDoc, setPdfDoc] = useState<any>(null) // eslint-disable-line @typescript-eslint/no-explicit-any
  const [retryNonce, setRetryNonce] = useState(0)
  const currentRenderTaskRef = useRef<any>(null) // eslint-disable-line @typescript-eslint/no-explicit-any
  const currentTextLayerRef = useRef<any>(null) // eslint-disable-line @typescript-eslint/no-explicit-any
  const renderedWidthRef = useRef<number>(0)
  const isResizingRef = useRef<boolean>(isResizing)
  const onZoomRenderedRef = useRef(onZoomRendered)
  const [containerFitWidth, setContainerFitWidth] = useState<number>(0)

  useEffect(() => {
    isResizingRef.current = isResizing
  }, [isResizing])

  useEffect(() => {
    onZoomRenderedRef.current = onZoomRendered
  }, [onZoomRendered])

  const fileUrl = `/api/documents/file?id=${documentId}`

  // 1. Load PDF Document via pdfjs-dist
  useEffect(() => {
    let isCancelled = false

    async function loadPdf() {
      setIsLoading(true)
      setError(null)
      try {
        const pdfjs = await import('pdfjs-dist')
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

        const cacheBustedUrl = `${fileUrl}&_t=${Date.now()}`
        const res = await fetch(cacheBustedUrl, { credentials: 'same-origin', cache: 'no-store' })
        if (!res.ok) {
          const errData = await res.json().catch(() => null)
          throw new Error(errData?.error || `Unable to load original document (Status ${res.status}).`)
        }

        const arrayBuffer = await res.arrayBuffer()
        if (!arrayBuffer || arrayBuffer.byteLength === 0) {
          throw new Error('Original document file is empty (0 bytes).')
        }

        const loadingTask = pdfjs.getDocument({
          data: new Uint8Array(arrayBuffer),
        })

        const loadedDoc = await loadingTask.promise
        if (!isCancelled) {
          setPdfDoc(loadedDoc)
          if (onTotalPagesLoaded) {
            onTotalPagesLoaded(loadedDoc.numPages)
          }
        }
      } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
        if (!isCancelled) {
          console.error('PDF.js loading error:', err)
          setError(err?.message || 'Failed to render PDF in canvas viewer.')
          setIsLoading(false)
        }
      }
    }

    loadPdf()

    return () => {
      isCancelled = true
    }
  }, [fileUrl, onTotalPagesLoaded, retryNonce])

  // Debounced container resize observer wrapped in requestAnimationFrame (never triggers during active drag)
  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return

    let timer: ReturnType<typeof setTimeout> | null = null
    let rafId: number | null = null

    const observer = new ResizeObserver(entries => {
      if (isResizingRef.current) return
      const entry = entries[0]
      if (!entry) return
      const nextWidth = Math.round(entry.contentRect.width)
      if (nextWidth <= 0) return

      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId)
      }
      rafId = requestAnimationFrame(() => {
        rafId = null
        if (isResizingRef.current) return
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
          if (
            isResizingRef.current ||
            renderedWidthRef.current === 0 ||
            Math.abs(renderedWidthRef.current - nextWidth) <= 20
          ) {
            return
          }
          setContainerFitWidth(nextWidth)
        }, 150)
      })
    })

    observer.observe(el)
    return () => {
      if (timer) clearTimeout(timer)
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId)
      }
      observer.disconnect()
    }
  }, [])

  // Re-scale PDF once (~150ms) after drag resizing ends
  useEffect(() => {
    if (isResizing) return
    const timer = setTimeout(() => {
      const el = containerRef.current
      if (!el) return
      const nextWidth = Math.round(el.clientWidth)
      if (
        nextWidth > 0 &&
        renderedWidthRef.current > 0 &&
        Math.abs(renderedWidthRef.current - nextWidth) > 20
      ) {
        setContainerFitWidth(nextWidth)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [isResizing])

  // 2. Render Page Canvas & Selectable TextLayer whenever currentPage, zoom, or settled width changes
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return

    let isCancelled = false

    if (currentRenderTaskRef.current) {
      try {
        currentRenderTaskRef.current.cancel()
      } catch {}
      currentRenderTaskRef.current = null
    }
    if (currentTextLayerRef.current) {
      try {
        currentTextLayerRef.current.cancel()
      } catch {}
      currentTextLayerRef.current = null
    }

    async function renderPage() {
      setIsLoading(true)
      try {
        const pdfjs = await import('pdfjs-dist')
        const targetPage = Math.min(Math.max(1, currentPage), pdfDoc.numPages)
        const page = await pdfDoc.getPage(targetPage)
        if (isCancelled || !canvasRef.current) return

        const canvas = canvasRef.current
        const context = canvas.getContext('2d', { alpha: false })
        if (!context) return

        const containerWidth = containerRef.current?.clientWidth || containerFitWidth || 600
        renderedWidthRef.current = Math.round(containerWidth)
        const availableWidth = Math.max(240, containerWidth - 52)
        const unscaledViewport = page.getViewport({ scale: 1.0 })
        const fitScale = availableWidth / unscaledViewport.width
        const effectiveScale = fitScale * (zoom / 100)
        const viewport = page.getViewport({ scale: effectiveScale })

        const pixelRatio = typeof window !== 'undefined' ? Math.max(window.devicePixelRatio || 1, 2.0) : 2.0
        const displayWidth = Math.floor(viewport.width)
        const displayHeight = Math.floor(viewport.height)

        canvas.width = Math.floor(viewport.width * pixelRatio)
        canvas.height = Math.floor(viewport.height * pixelRatio)
        canvas.style.width = `${displayWidth}px`
        canvas.style.height = `${displayHeight}px`

        if (pageWrapperRef.current) {
          pageWrapperRef.current.style.width = `${displayWidth}px`
          pageWrapperRef.current.style.height = `${displayHeight}px`
        }

        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
        context.imageSmoothingEnabled = true
        context.imageSmoothingQuality = 'high'

        const renderContext = {
          canvasContext: context,
          viewport,
        }

        const renderTask = page.render(renderContext)
        currentRenderTaskRef.current = renderTask
        await renderTask.promise

        if (isCancelled) return

        // Render selectable text layer aligned 1:1 with canvas
        const textContainer = textLayerRef.current
        if (textContainer && pdfjs.TextLayer) {
          textContainer.innerHTML = ''
          textContainer.style.setProperty('--total-scale-factor', String(viewport.scale))
          textContainer.style.width = `${displayWidth}px`
          textContainer.style.height = `${displayHeight}px`

          const textContent = await page.getTextContent()
          if (isCancelled) return

          const textLayer = new pdfjs.TextLayer({
            textContentSource: textContent,
            container: textContainer,
            viewport,
          })
          currentTextLayerRef.current = textLayer
          await textLayer.render()
        }

        if (!isCancelled) {
          onZoomRenderedRef.current?.(zoom)
          setIsLoading(false)
          setError(null)
        }
      } catch (err: any) { // eslint-disable-line @typescript-eslint/no-explicit-any
        if (err?.name !== 'RenderingCancelledException' && !isCancelled) {
          console.error('Canvas render error:', err)
          setError(err?.message || 'Failed to render page on canvas.')
          setIsLoading(false)
        }
      }
    }

    renderPage()

    return () => {
      isCancelled = true
      if (currentRenderTaskRef.current) {
        try {
          currentRenderTaskRef.current.cancel()
        } catch {}
      }
      if (currentTextLayerRef.current) {
        try {
          currentTextLayerRef.current.cancel()
        } catch {}
      }
    }
  }, [pdfDoc, currentPage, zoom, containerFitWidth])

  // Preserve scroll position across visibility/mode switches
  useEffect(() => {
    if (isVisible && containerRef.current) {
      const el = containerRef.current
      requestAnimationFrame(() => {
        el.scrollTop = scrollPosRef.current.top
        el.scrollLeft = scrollPosRef.current.left
      })
    }
  }, [isVisible])

  const getNormalizedPoint = (clientX: number, clientY: number): { x: number; y: number } | undefined => {
    if (!pageWrapperRef.current) return undefined
    const pageRect = pageWrapperRef.current.getBoundingClientRect()
    if (pageRect.width <= 0 || pageRect.height <= 0) return undefined
    return {
      x: (clientX - pageRect.left) / pageRect.width,
      y: (clientY - pageRect.top) / pageRect.height,
    }
  }

  const handleMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    const selection = window.getSelection()
    if (
      selection &&
      !selection.isCollapsed &&
      pageWrapperRef.current &&
      selection.anchorNode &&
      pageWrapperRef.current.contains(selection.anchorNode)
    ) {
      const payload = extractAccurateSelectionText(selection, pageWrapperRef.current)
      if (payload.text.length > 0) {
        onSelectionChange?.(payload)
        return
      }
    }

    onSelectionChange?.(null)

    // Check if user clicked on an existing highlight overlay (left click without drag)
    if (e.button === 0 && onHighlightClick) {
      const point = getNormalizedPoint(e.clientX, e.clientY)
      if (point) {
        const matched = findMatchingHighlights(pageHighlights, { point })
        if (matched.length > 0) {
          onHighlightClick(matched, e.clientX, e.clientY)
        }
      }
    }
  }

  const handleContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    const point = getNormalizedPoint(e.clientX, e.clientY)
    const selection = window.getSelection()
    const hasValidSelection =
      selection &&
      !selection.isCollapsed &&
      pageWrapperRef.current &&
      selection.anchorNode &&
      pageWrapperRef.current.contains(selection.anchorNode)

    if (hasValidSelection && selection) {
      const payload = extractAccurateSelectionText(selection, pageWrapperRef.current)
      if (payload.text.length > 0) {
        e.preventDefault()
        const matchedHighlights = findMatchingHighlights(pageHighlights, {
          point,
          rects: payload.rects,
          selectedText: payload.text,
        })
        onSelectionChange?.(payload)
        onTextContextMenu?.({
          text: payload.text,
          rects: payload.rects,
          matchedHighlights,
          x: e.clientX,
          y: e.clientY,
        })
        return
      }
    }

    // Allow right-clicking directly on an existing highlight without manual text drag
    if (point) {
      const matched = findMatchingHighlights(pageHighlights, { point })
      if (matched.length > 0) {
        e.preventDefault()
        if (onHighlightClick) {
          onHighlightClick(matched, e.clientX, e.clientY)
        } else if (onTextContextMenu) {
          onTextContextMenu({
            text: matched.map(h => h.text).join('\n'),
            rects: matched.flatMap(h => h.rects || []),
            matchedHighlights: matched,
            x: e.clientX,
            y: e.clientY,
          })
        }
      }
    }
  }

  if (error) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 gap-4 text-center">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
          <WarningCircle size={28} weight="fill" />
        </div>
        <div>
          <h4 className="text-sm font-bold" style={{ color: 'var(--text)' }}>
            Unable to render original PDF page
          </h4>
          <p className="text-xs mt-1 max-w-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {error} You can view the document in clean study text mode or open it directly in a new tab.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap justify-center mt-1">
          {onSwitchToTextMode && (
            <button
              onClick={onSwitchToTextMode}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-primary text-white hover:opacity-90 shadow-xs transition-opacity cursor-pointer"
            >
              <BookOpen size={14} weight="bold" />
              <span>Switch to Study Text</span>
            </button>
          )}
          <button
            onClick={() => {
              setError(null)
              setIsLoading(true)
              setPdfDoc(null)
              setRetryNonce(n => n + 1)
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <ArrowClockwise size={14} />
            <span>Retry</span>
          </button>
          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <span>Open in Tab</span>
            <ArrowSquareOut size={14} />
          </a>
        </div>
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      data-testid="pdf-scroll-container"
      onScroll={e => {
        scrollPosRef.current = {
          top: e.currentTarget.scrollTop,
          left: e.currentTarget.scrollLeft,
        }
      }}
      style={{
        scrollbarGutter: 'stable',
        pointerEvents: isResizing ? 'none' : undefined,
        userSelect: isResizing ? 'none' : undefined,
      }}
      className="relative flex-1 w-full h-full overflow-y-auto overflow-x-auto p-3 sm:p-5 bg-zinc-100 dark:bg-zinc-950/50 outline-none"
    >
      {isLoading && (
        <div
          className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-zinc-900/95 shadow-lg border text-xs font-semibold backdrop-blur-xs"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="w-3.5 h-3.5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <span style={{ color: 'var(--text)' }}>Rendering Page {currentPage}...</span>
        </div>
      )}

      <div className="min-w-fit flex justify-center py-2">
        <div
          ref={pageWrapperRef}
          data-testid="pdf-page-surface"
          onMouseUp={handleMouseUp}
          onContextMenu={handleContextMenu}
          className="relative shadow-xl rounded-xl overflow-hidden border bg-white dark:bg-zinc-900 transition-shadow duration-150"
          style={{
            borderColor: 'var(--border)',
            zoom: 'var(--pdf-live-ratio, 1)',
          } as React.CSSProperties}
        >
          <canvas ref={canvasRef} className="block" />

          {/* Normalized PDF Highlight Overlays */}
          <div
            data-testid="pdf-highlight-layer"
            className="absolute inset-0 pointer-events-none z-[5]"
          >
            {pageHighlights.map(hl =>
              (hl.rects || []).map((rect, idx) => {
                const colorStyle = ANNOTATION_COLORS[hl.color] || ANNOTATION_COLORS.yellow
                return (
                  <div
                    key={`${hl.id}-${idx}`}
                    data-highlight-id={hl.id}
                    data-highlight-color={hl.color}
                    style={{
                      position: 'absolute',
                      left: `${rect.x * 100}%`,
                      top: `${rect.y * 100}%`,
                      width: `${rect.width * 100}%`,
                      height: `${rect.height * 100}%`,
                      backgroundColor: colorStyle.overlay,
                      borderBottom: `2px solid ${colorStyle.border}`,
                      borderRadius: '3px',
                      mixBlendMode: 'multiply',
                    }}
                  />
                )
              })
            )}
          </div>

          {/* PDF.js Selectable Text Layer */}
          <div
            ref={textLayerRef}
            data-testid="pdf-text-layer"
            className="textLayer"
          />
        </div>
      </div>
    </div>
  )
})

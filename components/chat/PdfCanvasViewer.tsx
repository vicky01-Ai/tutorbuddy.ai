'use client'

import React, { useEffect, useRef, useState } from 'react'
import { WarningCircle, ArrowClockwise, ArrowSquareOut, BookOpen } from '@phosphor-icons/react'

interface PdfCanvasViewerProps {
  documentId: string
  currentPage: number
  zoom: number // percentage, e.g. 100
  onTotalPagesLoaded?: (pages: number) => void
  onSwitchToTextMode?: () => void
}

export function PdfCanvasViewer({
  documentId,
  currentPage,
  zoom,
  onTotalPagesLoaded,
  onSwitchToTextMode,
}: PdfCanvasViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pdfDoc, setPdfDoc] = useState<any>(null) // eslint-disable-line @typescript-eslint/no-explicit-any
  const currentRenderTaskRef = useRef<any>(null) // eslint-disable-line @typescript-eslint/no-explicit-any

  const fileUrl = `/api/documents/file?id=${documentId}`

  // 1. Load PDF Document via pdfjs-dist
  useEffect(() => {
    let isCancelled = false

    async function loadPdf() {
      setIsLoading(true)
      setError(null)
      try {
        const pdfjs = await import('pdfjs-dist')
        // Configure worker to load from public directory
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'

        // 1. Fetch file as arrayBuffer first to verify HTTP status & size
        const res = await fetch(fileUrl, { credentials: 'same-origin' })
        if (!res.ok) {
          const errData = await res.json().catch(() => null)
          throw new Error(errData?.error || `Unable to load original document (Status ${res.status}).`)
        }

        const arrayBuffer = await res.arrayBuffer()
        if (!arrayBuffer || arrayBuffer.byteLength === 0) {
          throw new Error('Original document file is empty (0 bytes).')
        }

        // 2. Load PDF document into PDF.js from Uint8Array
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
  }, [fileUrl, onTotalPagesLoaded])

  // 2. Render Page on Canvas whenever currentPage or zoom changes
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return

    let isCancelled = false

    // Cancel any ongoing render task before starting a new one
    if (currentRenderTaskRef.current) {
      try {
        currentRenderTaskRef.current.cancel()
      } catch {}
      currentRenderTaskRef.current = null
    }

    async function renderPage() {
      setIsLoading(true)
      try {
        const targetPage = Math.min(Math.max(1, currentPage), pdfDoc.numPages)
        const page = await pdfDoc.getPage(targetPage)
        if (isCancelled || !canvasRef.current) return

        const canvas = canvasRef.current
        const context = canvas.getContext('2d', { alpha: false })
        if (!context) return

        // Calculate resolution for crisp retina display
        const pixelRatio = typeof window !== 'undefined' ? Math.max(window.devicePixelRatio || 1, 1.5) : 1
        const baseScale = (zoom / 100) * 1.2
        const viewport = page.getViewport({ scale: baseScale })

        canvas.width = Math.floor(viewport.width * pixelRatio)
        canvas.height = Math.floor(viewport.height * pixelRatio)
        canvas.style.width = `${Math.floor(viewport.width)}px`
        canvas.style.height = `${Math.floor(viewport.height)}px`

        context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
        context.imageSmoothingEnabled = true
        context.imageSmoothingQuality = 'high'

        const renderContext = {
          canvasContext: context,
          viewport: viewport,
        }

        const renderTask = page.render(renderContext)
        currentRenderTaskRef.current = renderTask

        await renderTask.promise

        if (!isCancelled) {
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
    }
  }, [pdfDoc, currentPage, zoom])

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
          <p className="text-xs text-muted mt-1 max-w-sm">
            {error}. You can view the document in clean study text mode or open it directly in a new tab.
          </p>
        </div>
        <div className="flex items-center gap-2 mt-2 flex-wrap justify-center">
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
    <div className="relative flex-1 w-full h-full flex flex-col items-center justify-start overflow-auto p-4 sm:p-6 bg-zinc-200 dark:bg-zinc-950">
      {isLoading && (
        <div className="absolute top-8 z-10 flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/90 dark:bg-zinc-900/90 shadow-md border text-xs font-semibold backdrop-blur-xs animate-in fade-in" style={{ borderColor: 'var(--border)' }}>
          <div className="w-3.5 h-3.5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <span style={{ color: 'var(--text)' }}>Rendering Page {currentPage}...</span>
        </div>
      )}

      <div
        className="shadow-2xl rounded-lg overflow-hidden border bg-white transition-transform duration-150"
        style={{ borderColor: 'var(--border)' }}
      >
        <canvas ref={canvasRef} className="block max-w-none" />
      </div>
    </div>
  )
}

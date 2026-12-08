'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { DocumentViewer, type DocumentPageContent } from '@/components/chat/DocumentViewer'
import { ChatPanel } from '@/components/chat/ChatPanel'
import type { DocumentRow } from '@/app/actions/documents'
import { useWorkspaceLayout } from '@/components/providers/WorkspaceLayoutProvider'
import { BookOpen, ChatCircle } from '@phosphor-icons/react'

const SPLIT_STORAGE_KEY = 'tutorbuddy_split_ratio'
const DEFAULT_SPLIT_PERCENT = 55
const MIN_SPLIT_PERCENT = 25
const MAX_SPLIT_PERCENT = 75

function clampSplitPercent(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SPLIT_PERCENT
  return Math.min(MAX_SPLIT_PERCENT, Math.max(MIN_SPLIT_PERCENT, Math.round(value * 10) / 10))
}

interface SplitChatLayoutProps {
  document: DocumentRow
  pages: DocumentPageContent[]
  initialPage?: number | null
}

export function SplitChatLayout({ document: doc, pages, initialPage = 1 }: SplitChatLayoutProps) {
  const {
    chatLayoutMode,
    enterFullMode,
    exitFullMode,
    mobileTab,
    setMobileTab,
  } = useWorkspaceLayout()

  const [targetPage, setTargetPage] = useState<number | null>(null)
  const [askTutorRequest, setAskTutorRequest] = useState<{ text: string; seq: number } | null>(null)
  const [splitPercent, setSplitPercent] = useState<number>(DEFAULT_SPLIT_PERCENT)
  const [isDragging, setIsDragging] = useState(false)
  const [isHoveringHandle, setIsHoveringHandle] = useState(false)
  const [isResetTransition, setIsResetTransition] = useState(false)

  const layoutRootRef = useRef<HTMLDivElement>(null)
  const splitContainerRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef<HTMLDivElement>(null)
  const splitPercentRef = useRef<number>(DEFAULT_SPLIT_PERCENT)
  const rafRef = useRef<number | null>(null)

  const isAiFullMode = chatLayoutMode === 'full'
  const isPdfFullMode = chatLayoutMode === 'pdf-full'
  const isAnyFullMode = isAiFullMode || isPdfFullMode

  const persistSplitRatio = useCallback((pct: number) => {
    try {
      window.localStorage.setItem(SPLIT_STORAGE_KEY, String(pct))
    } catch {}
  }, [])

  const applyLeftWidthDom = useCallback((pct: number) => {
    splitPercentRef.current = pct
    splitContainerRef.current?.style.setProperty('--left-width', `${pct}%`)
    layoutRootRef.current?.setAttribute('data-split-percent', String(pct))
    handleRef.current?.setAttribute('aria-valuenow', String(Math.round(pct)))
  }, [])

  // Restore saved split ratio on mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SPLIT_STORAGE_KEY)
      if (saved !== null) {
        const parsed = clampSplitPercent(parseFloat(saved))
        applyLeftWidthDom(parsed)
        requestAnimationFrame(() => {
          setSplitPercent(parsed)
        })
      }
    } catch {}
  }, [applyLeftWidthDom])

  // Clean smooth transition timer only for double-click reset / keyboard resize
  useEffect(() => {
    if (!isResetTransition) return
    const timer = setTimeout(() => setIsResetTransition(false), 220)
    return () => clearTimeout(timer)
  }, [isResetTransition])

  const updateSplitFromClientXDom = useCallback(
    (clientX: number) => {
      const container = splitContainerRef.current
      if (!container) return
      const rect = container.getBoundingClientRect()
      if (rect.width <= 0) return

      const rawPercent = ((clientX - rect.left) / rect.width) * 100
      const clamped = clampSplitPercent(rawPercent)
      if (clamped === splitPercentRef.current) return
      applyLeftWidthDom(clamped)
    },
    [applyLeftWidthDom]
  )

  // Window pointer tracking while dragging: ZERO React setState calls on pointermove!
  // Updates CSS variable --left-width directly inside requestAnimationFrame; commits on pointerup.
  useEffect(() => {
    if (!isDragging) return

    const onWindowPointerMove = (e: PointerEvent) => {
      const clientX = e.clientX
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current)
      }
      if (typeof requestAnimationFrame === 'function') {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null
          updateSplitFromClientXDom(clientX)
        })
      } else {
        updateSplitFromClientXDom(clientX)
      }
    }

    const commitFinalRatio = () => {
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      const finalPct = splitPercentRef.current
      setIsDragging(false)
      setSplitPercent(finalPct)
      persistSplitRatio(finalPct)
    }

    window.addEventListener('pointermove', onWindowPointerMove)
    window.addEventListener('pointerup', commitFinalRatio)
    window.addEventListener('pointercancel', commitFinalRatio)
    return () => {
      if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
      window.removeEventListener('pointermove', onWindowPointerMove)
      window.removeEventListener('pointerup', commitFinalRatio)
      window.removeEventListener('pointercancel', commitFinalRatio)
    }
  }, [isDragging, updateSplitFromClientXDom, persistSplitRatio])

  const handleDividerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault()
    setIsResetTransition(false)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {}
    setIsDragging(true)
  }

  const handleDividerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return
    if (rafRef.current !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {}
    const finalPct = splitPercentRef.current
    setIsDragging(false)
    setSplitPercent(finalPct)
    persistSplitRatio(finalPct)
  }

  const handleDividerDoubleClick = () => {
    setIsResetTransition(true)
    applyLeftWidthDom(DEFAULT_SPLIT_PERCENT)
    setSplitPercent(DEFAULT_SPLIT_PERCENT)
    persistSplitRatio(DEFAULT_SPLIT_PERCENT)
  }

  const handleDividerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      setIsResetTransition(true)
      const next = clampSplitPercent(splitPercentRef.current - 2)
      applyLeftWidthDom(next)
      setSplitPercent(next)
      persistSplitRatio(next)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      setIsResetTransition(true)
      const next = clampSplitPercent(splitPercentRef.current + 2)
      applyLeftWidthDom(next)
      setSplitPercent(next)
      persistSplitRatio(next)
    }
  }

  const handleCitationClick = useCallback(
    (pageNumber: number) => {
      setTargetPage(pageNumber)
      if (isAnyFullMode) {
        exitFullMode()
      }
      setMobileTab('viewer')
    },
    [isAnyFullMode, exitFullMode, setMobileTab]
  )

  const handleAskTutor = useCallback(
    (question: string) => {
      setAskTutorRequest(prev => ({ text: question, seq: (prev?.seq || 0) + 1 }))
      if (isPdfFullMode) {
        exitFullMode()
      }
      setMobileTab('chat')
    },
    [isPdfFullMode, exitFullMode, setMobileTab]
  )

  const handleTogglePdfFullMode = useCallback(() => {
    if (isPdfFullMode) {
      exitFullMode()
    } else {
      enterFullMode('pdf-full')
    }
  }, [isPdfFullMode, exitFullMode, enterFullMode])

  const handleEnterAiFullMode = useCallback(() => enterFullMode('full'), [enterFullMode])

  const handleToggleAiFullMode = useCallback(() => {
    if (isAiFullMode) {
      exitFullMode()
    } else {
      enterFullMode('full')
    }
  }, [isAiFullMode, exitFullMode, enterFullMode])

  const isPdfVisible = !isAiFullMode
  const isChatVisible = !isPdfFullMode

  return (
    <div
      ref={layoutRootRef}
      data-testid="split-chat-layout"
      data-layout-mode={chatLayoutMode}
      data-split-percent={splitPercent}
      data-dragging={isDragging}
      className={`flex flex-col flex-1 w-full h-full min-h-0 min-w-0 overflow-hidden ${
        isDragging ? 'select-none cursor-col-resize' : ''
      }`}
    >
      {/* Mobile-only Tab Switcher (< 768px when in Split Mode) */}
      {!isAnyFullMode && (
        <div
          data-testid="mobile-pane-tabs"
          className="flex md:hidden items-center gap-1 p-1 mb-2 rounded-xl border flex-shrink-0"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={() => setMobileTab('viewer')}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 min-h-[36px] rounded-lg text-xs font-bold transition-all cursor-pointer"
            style={{
              backgroundColor: mobileTab === 'viewer' ? 'var(--primary)' : 'transparent',
              color: mobileTab === 'viewer' ? '#FFFFFF' : 'var(--text-muted)',
            }}
          >
            <BookOpen size={15} />
            <span>Document</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileTab('chat')}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 min-h-[36px] rounded-lg text-xs font-bold transition-all cursor-pointer"
            style={{
              backgroundColor: mobileTab === 'chat' ? 'var(--primary)' : 'transparent',
              color: mobileTab === 'chat' ? '#FFFFFF' : 'var(--text-muted)',
            }}
          >
            <ChatCircle size={15} />
            <span>AI Chat</span>
          </button>
        </div>
      )}

      {/* Main Split / Full Workspace Container */}
      <div
        ref={splitContainerRef}
        data-testid="split-container"
        style={
          {
            '--left-width': `${splitPercent}%`,
          } as React.CSSProperties
        }
        className="flex-1 flex flex-col md:flex-row min-h-0 min-w-0 overflow-hidden gap-2 md:gap-0"
      >
        {/* Left (Split Mode): width: var(--left-width) | Full Workspace (PDF Full Mode): flex-1 */}
        <div
          data-testid="pdf-viewer-pane"
          aria-hidden={isAiFullMode}
          style={
            isDragging
              ? { pointerEvents: 'none', userSelect: 'none' }
              : undefined
          }
          className={`min-h-0 min-w-0 overflow-hidden ${
            isResetTransition && !isDragging ? 'md:transition-[width] md:duration-200 md:ease-out' : ''
          } ${
            isAiFullMode
              ? 'hidden'
              : isPdfFullMode
                ? 'flex-1 w-full h-full'
                : `${mobileTab === 'viewer' ? 'flex-1 w-full h-full' : 'hidden'} md:block md:flex-shrink-0 md:h-full md:w-[var(--left-width,55%)]`
          }`}
        >
          <DocumentViewer
            document={doc}
            pages={pages}
            initialPage={initialPage}
            targetPage={targetPage}
            onAskTutor={handleAskTutor}
            isFullMode={isPdfFullMode}
            onToggleFullMode={handleTogglePdfFullMode}
            isVisible={isPdfVisible}
            isResizing={isDragging}
          />
        </div>

        {/* Resizable Vertical Drag Handle (14px fixed hit area, flex-shrink: 0, Split Mode md+ only) */}
        {!isAnyFullMode && (
          <div
            ref={handleRef}
            role="separator"
            aria-orientation="vertical"
            aria-label="Drag to resize panels"
            aria-valuenow={Math.round(splitPercent)}
            aria-valuemin={MIN_SPLIT_PERCENT}
            aria-valuemax={MAX_SPLIT_PERCENT}
            tabIndex={0}
            data-testid="split-drag-handle"
            title="Drag to resize panels (double-click to reset)"
            onPointerDown={handleDividerPointerDown}
            onPointerUp={handleDividerPointerUp}
            onPointerCancel={handleDividerPointerUp}
            onDoubleClick={handleDividerDoubleClick}
            onKeyDown={handleDividerKeyDown}
            onMouseEnter={() => setIsHoveringHandle(true)}
            onMouseLeave={() => setIsHoveringHandle(false)}
            className="hidden md:flex w-[14px] flex-shrink-0 items-center justify-center cursor-col-resize select-none touch-none outline-none"
          >
            <span
              data-testid="split-drag-grip"
              className="w-1 h-11 rounded-full transition-colors duration-150"
              style={{
                backgroundColor:
                  isDragging || isHoveringHandle ? 'var(--primary)' : 'var(--border)',
              }}
            />
          </div>
        )}

        {/* Right (Split Mode): flex-1 | Full Workspace (AI Full Mode): flex-1 */}
        <div
          data-testid="ai-chat-pane"
          aria-hidden={isPdfFullMode}
          style={
            isDragging
              ? { pointerEvents: 'none', userSelect: 'none' }
              : undefined
          }
          className={`min-h-0 min-w-0 overflow-hidden ${
            isPdfFullMode
              ? 'hidden'
              : isAiFullMode
                ? 'flex-1 w-full h-full'
                : `${mobileTab === 'chat' ? 'flex-1 w-full h-full' : 'hidden'} md:block md:flex-1 md:h-full`
          }`}
        >
          <ChatPanel
            documentId={doc.id}
            documentName={doc.name}
            onCitationClick={handleCitationClick}
            initialInput={askTutorRequest?.text || ''}
            autoPrompt={askTutorRequest}
            layoutMode={chatLayoutMode}
            onSplitMode={exitFullMode}
            onFullMode={handleEnterAiFullMode}
            onToggleLayoutMode={handleToggleAiFullMode}
            isVisible={isChatVisible}
          />
        </div>
      </div>
    </div>
  )
}

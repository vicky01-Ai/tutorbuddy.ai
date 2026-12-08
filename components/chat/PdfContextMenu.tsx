'use client'

import { useEffect, useRef, useState } from 'react'
import { Highlighter, NotePencil, Copy, CaretRight, Trash, Palette, Sparkle } from '@phosphor-icons/react'
import { ANNOTATION_COLORS, type HighlightRecord } from '@/lib/notes/annotation-format'
import type { NoteColor } from '@/lib/schemas/note'

interface PdfContextMenuProps {
  position: { x: number; y: number } | null
  matchedHighlights?: HighlightRecord[]
  onSelectColor: (color: NoteColor) => void
  onChangeHighlightColor?: (highlightIds: string[], color: NoteColor) => void
  onRemoveHighlights?: (highlightIds: string[]) => void
  onAddToNotes: () => void
  onCopyText: () => void
  onExplainSelection?: () => void
  onClose: () => void
  isSaving?: boolean
}

const HIGHLIGHT_COLOR_LIST: NoteColor[] = ['yellow', 'green', 'blue', 'pink', 'purple', 'orange']

export function PdfContextMenu({
  position,
  matchedHighlights = [],
  onSelectColor,
  onChangeHighlightColor,
  onRemoveHighlights,
  onAddToNotes,
  onCopyText,
  onExplainSelection,
  onClose,
  isSaving = false,
}: PdfContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [showColors, setShowColors] = useState(false)

  useEffect(() => {
    if (!position) return

    const handleOutsideMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose()
      }
    }

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('mousedown', handleOutsideMouseDown)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideMouseDown)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [position, onClose])

  if (!position) return null

  const hasExistingHighlight = matchedHighlights.length > 0
  const matchedIds = matchedHighlights.map(h => h.id)
  const activeColors = new Set(matchedHighlights.map(h => h.color))

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1200
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800
  const clampedX = Math.min(Math.max(12, position.x), Math.max(12, viewportW - 260))
  const clampedY = Math.min(Math.max(12, position.y), Math.max(12, viewportH - 270))

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="PDF text selection actions"
      data-testid="pdf-context-menu"
      onMouseDown={e => {
        // Keep selected PDF text highlighted while clicking inside the menu
        e.preventDefault()
      }}
      onContextMenu={e => e.preventDefault()}
      className="fixed z-50 w-60 rounded-2xl border p-1.5 shadow-xl backdrop-blur-md animate-in fade-in zoom-in-95 duration-150"
      style={{
        left: `${clampedX}px`,
        top: `${clampedY}px`,
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      {/* 1. Highlight / Change Highlight Color Option + 6-Colour Submenu */}
      <div>
        <button
          type="button"
          role="menuitem"
          data-testid={hasExistingHighlight ? 'ctx-menu-change-color' : 'ctx-menu-highlight'}
          aria-expanded={showColors}
          disabled={isSaving}
          onClick={() => setShowColors(prev => !prev)}
          className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors hover:bg-blue-50 dark:hover:bg-white/5 cursor-pointer"
          style={{
            color: 'var(--text)',
            backgroundColor: showColors ? 'var(--primary-soft)' : 'transparent',
          }}
        >
          <span className="flex items-center gap-2.5">
            {hasExistingHighlight ? (
              <Palette size={16} weight="bold" style={{ color: 'var(--primary)' }} />
            ) : (
              <Highlighter size={16} weight="bold" style={{ color: 'var(--primary)' }} />
            )}
            <span>{hasExistingHighlight ? 'Change Highlight Color' : 'Highlight'}</span>
          </span>
          <CaretRight
            size={13}
            className={`transition-transform duration-150 ${showColors ? 'rotate-90' : ''}`}
            style={{ color: 'var(--text-muted)' }}
          />
        </button>

        {showColors && (
          <div
            data-testid="highlight-color-submenu"
            className="mx-1.5 my-1 px-2.5 py-2 rounded-xl border flex items-center justify-between gap-1.5 animate-in fade-in duration-150"
            style={{
              backgroundColor: 'var(--bg-page)',
              borderColor: 'var(--border)',
            }}
          >
            {HIGHLIGHT_COLOR_LIST.map(colorKey => {
              const style = ANNOTATION_COLORS[colorKey]
              const isCurrentColor = hasExistingHighlight && activeColors.has(colorKey)
              return (
                <button
                  key={colorKey}
                  type="button"
                  data-testid={`highlight-color-${colorKey}`}
                  onClick={() => {
                    if (hasExistingHighlight && onChangeHighlightColor) {
                      onChangeHighlightColor(matchedIds, colorKey)
                    } else {
                      onSelectColor(colorKey)
                    }
                  }}
                  title={style.label}
                  aria-label={
                    hasExistingHighlight
                      ? `Change highlight color to ${style.label}`
                      : `Highlight ${style.label}`
                  }
                  className={`w-6 h-6 rounded-full border transition-transform hover:scale-125 active:scale-95 cursor-pointer shadow-2xs ${
                    isCurrentColor ? 'ring-2 ring-blue-500 ring-offset-1 scale-110' : ''
                  }`}
                  style={{
                    backgroundColor: style.bg,
                    borderColor: style.border,
                  }}
                />
              )
            })}
          </div>
        )}
      </div>

      {/* 2. Remove Highlight (shown when selection or click hits existing highlight(s)) */}
      {hasExistingHighlight && onRemoveHighlights && (
        <button
          type="button"
          role="menuitem"
          data-testid="ctx-menu-remove-highlight"
          title="Remove Highlight"
          aria-label="Remove Highlight"
          disabled={isSaving}
          onClick={() => onRemoveHighlights(matchedIds)}
          className="w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
          style={{ color: 'var(--danger)' }}
        >
          <span className="flex items-center gap-2.5">
            <Trash size={16} weight="bold" />
            <span>Remove Highlight</span>
          </span>
          {matchedIds.length > 1 && (
            <span
              className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
              style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)' }}
            >
              {matchedIds.length}
            </span>
          )}
        </button>
      )}

      {/* 3. Add to Notes Option */}
      <button
        type="button"
        role="menuitem"
        data-testid="ctx-menu-add-note"
        disabled={isSaving}
        onClick={onAddToNotes}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors hover:bg-blue-50 dark:hover:bg-white/5 cursor-pointer"
        style={{ color: 'var(--text)' }}
      >
        <NotePencil size={16} weight="bold" style={{ color: 'var(--primary)' }} />
        <span>Add to Notes</span>
      </button>

      {/* 4. Explain with AI Option (Selected Text Explanations) */}
      {onExplainSelection && (
        <button
          type="button"
          role="menuitem"
          data-testid="ctx-menu-explain"
          disabled={isSaving}
          onClick={onExplainSelection}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors hover:bg-blue-50 dark:hover:bg-white/5 cursor-pointer"
          style={{ color: 'var(--text)' }}
        >
          <Sparkle size={16} weight="fill" style={{ color: 'var(--primary)' }} />
          <span>Explain with AI</span>
        </button>
      )}

      {/* 5. Copy Text Option */}
      <button
        type="button"
        role="menuitem"
        data-testid="ctx-menu-copy-text"
        onClick={onCopyText}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors hover:bg-blue-50 dark:hover:bg-white/5 cursor-pointer"
        style={{ color: 'var(--text)' }}
      >
        <Copy size={16} weight="bold" style={{ color: 'var(--primary)' }} />
        <span>Copy Text</span>
      </button>
    </div>
  )
}

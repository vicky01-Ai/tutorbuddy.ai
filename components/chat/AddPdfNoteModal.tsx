'use client'

import { useEffect, useState } from 'react'
import { FloppyDisk, X, FileText, NotePencil } from '@phosphor-icons/react'
import { ANNOTATION_COLORS } from '@/lib/notes/annotation-format'
import type { NoteColor } from '@/lib/schemas/note'

interface AddPdfNoteModalProps {
  isOpen: boolean
  documentName: string
  pageNumber: number
  selectedText: string
  isSaving: boolean
  error: string | null
  onSave: (payload: { additionalNote: string; color: NoteColor }) => Promise<void> | void
  onCancel: () => void
}

const NOTE_COLOR_LIST: NoteColor[] = ['yellow', 'green', 'blue', 'pink', 'purple', 'orange']

export function AddPdfNoteModal({
  isOpen,
  documentName,
  pageNumber,
  selectedText,
  isSaving,
  error,
  onSave,
  onCancel,
}: AddPdfNoteModalProps) {
  const [additionalNote, setAdditionalNote] = useState('')
  const [color, setColor] = useState<NoteColor>('blue')

  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => {
        setAdditionalNote('')
        setColor('blue')
      })
    }
  }, [isOpen, selectedText, pageNumber])

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSaving) return
    await onSave({ additionalNote, color })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-pdf-note-title"
      data-testid="add-pdf-note-modal"
    >
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
            >
              <NotePencil size={18} weight="bold" />
            </div>
            <div>
              <h3 id="add-pdf-note-title" className="text-sm font-bold" style={{ color: 'var(--text)' }}>
                Add to Notes
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Save selected PDF excerpt with your personal note
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Close Add Note modal"
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Document & Page Metadata */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border max-w-[72%]"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <FileText size={14} style={{ color: 'var(--primary)' }} className="flex-shrink-0" />
              <span className="truncate">{documentName}</span>
            </div>

            <span
              className="px-2.5 py-1 rounded-full text-xs font-bold"
              style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
            >
              Page {pageNumber}
            </span>
          </div>

          {/* Selected PDF Text Preview */}
          <div>
            <span
              className="block text-[11px] font-semibold uppercase tracking-wider mb-1.5"
              style={{ color: 'var(--text-muted)' }}
            >
              Selected Text
            </span>
            <div
              data-testid="add-note-selected-preview"
              className="max-h-28 overflow-y-auto rounded-xl p-3 text-xs leading-relaxed border whitespace-pre-wrap"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                borderLeftWidth: '4px',
                borderLeftColor: ANNOTATION_COLORS[color].border,
                color: 'var(--text)',
              }}
            >
              {selectedText}
            </div>
          </div>

          {/* Colour Selector */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Tag Colour
            </span>
            <div className="flex items-center gap-2">
              {NOTE_COLOR_LIST.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Note color ${ANNOTATION_COLORS[c].label}`}
                  title={ANNOTATION_COLORS[c].label}
                  className={`w-5 h-5 rounded-full border transition-transform hover:scale-125 cursor-pointer ${
                    color === c ? 'ring-2 ring-blue-500 ring-offset-1 scale-110' : 'opacity-70'
                  }`}
                  style={{
                    backgroundColor: ANNOTATION_COLORS[c].bg,
                    borderColor: ANNOTATION_COLORS[c].border,
                  }}
                />
              ))}
            </div>
          </div>

          {/* Personal Note Textarea */}
          <div>
            <label
              htmlFor="pdf-personal-note-input"
              className="block text-xs font-semibold mb-1.5"
              style={{ color: 'var(--text)' }}
            >
              Your Personal Notes
            </label>
            <textarea
              id="pdf-personal-note-input"
              data-testid="add-note-textarea"
              value={additionalNote}
              onChange={e => setAdditionalNote(e.target.value)}
              rows={3}
              autoFocus
              placeholder="Write key takeaways, explanations, or exam reminders..."
              className="w-full rounded-xl p-3 text-sm border outline-none transition-colors resize-none"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="px-3 py-2 rounded-xl text-xs font-medium border"
              style={{
                backgroundColor: 'var(--danger-bg)',
                color: 'var(--danger)',
                borderColor: 'var(--danger)',
              }}
            >
              {error}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              data-testid="add-note-cancel-btn"
              className="px-4 py-2 rounded-xl text-xs font-semibold border hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="add-note-save-btn"
              disabled={isSaving || (!additionalNote.trim() && !selectedText.trim())}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-sm hover:brightness-105 active:scale-95 disabled:opacity-50 transition-all cursor-pointer"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              <FloppyDisk size={15} weight="bold" />
              <span>{isSaving ? 'Saving...' : 'Save Note'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

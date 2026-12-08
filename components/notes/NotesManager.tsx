'use client'

import { useState, useMemo, useCallback } from 'react'
import Link from 'next/link'
import {
  NotePencil,
  Trash,
  DownloadSimple,
  Copy,
  Check,
  MagnifyingGlass,
  FileText,
  Printer,
  ArrowSquareOut,
  FloppyDisk,
  X,
  Cards,
  ChatCircle,
  Highlighter,
} from '@phosphor-icons/react'
import type { DocumentRow } from '@/app/actions/documents'
import type { NoteRecord, NoteColor } from '@/lib/schemas/note'
import {
  ANNOTATION_COLORS,
  copyTextWithFallback,
  encodePdfNoteContent,
  parseNoteContent,
  type HighlightRecord,
} from '@/lib/notes/annotation-format'

interface NotesManagerProps {
  documents: DocumentRow[]
  initialNotes: NoteRecord[]
  initialHighlights?: HighlightRecord[]
}

const COLOR_LIST: NoteColor[] = ['yellow', 'green', 'blue', 'pink', 'purple', 'orange']

export function NotesManager({
  documents,
  initialNotes,
  initialHighlights = [],
}: NotesManagerProps) {
  const [notes, setNotes] = useState<NoteRecord[]>(initialNotes)
  const [highlights, setHighlights] = useState<HighlightRecord[]>(initialHighlights)
  const [sectionTab, setSectionTab] = useState<'all' | 'highlights' | 'notes'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDocFilter, setSelectedDocFilter] = useState<string>('all')
  const [selectedColorFilter, setSelectedColorFilter] = useState<string>('all')

  // Editing state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [editSelectedRef, setEditSelectedRef] = useState<string | null>(null)
  const [editBadgePrefix, setEditBadgePrefix] = useState<string | null>(null)
  const [editContent, setEditContent] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  // Feedback states
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null)
  const [deletingHighlightId, setDeletingHighlightId] = useState<string | null>(null)

  // 1. Filtered highlights
  const filteredHighlights = useMemo(() => {
    return highlights.filter(hl => {
      if (selectedDocFilter !== 'all' && hl.document_id !== selectedDocFilter) return false
      if (selectedColorFilter !== 'all' && hl.color !== selectedColorFilter) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const textMatch = hl.text.toLowerCase().includes(q)
        const docMatch = (hl.document_name || '').toLowerCase().includes(q)
        if (!textMatch && !docMatch) return false
      }
      return true
    })
  }, [highlights, selectedDocFilter, selectedColorFilter, searchQuery])

  // 2. Filtered notes
  const filteredNotes = useMemo(() => {
    return notes.filter(note => {
      if (selectedDocFilter !== 'all' && note.document_id !== selectedDocFilter) return false
      if (selectedColorFilter !== 'all' && note.color !== selectedColorFilter) return false
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const contentMatch = note.content.toLowerCase().includes(query)
        const docMatch = (note.document_name || '').toLowerCase().includes(query)
        if (!contentMatch && !docMatch) return false
      }
      return true
    })
  }, [notes, selectedDocFilter, selectedColorFilter, searchQuery])

  // 3. Group filtered notes by document
  const groupedNotesByDocument = useMemo(() => {
    const groups: Record<
      string,
      { docId: string; docName: string; docType: string; notes: NoteRecord[] }
    > = {}

    for (const note of filteredNotes) {
      const docId = note.document_id
      if (!groups[docId]) {
        const docObj = documents.find(d => d.id === docId)
        groups[docId] = {
          docId,
          docName: note.document_name || docObj?.name || 'Untitled Document',
          docType: note.document_type || docObj?.type || 'pdf',
          notes: [],
        }
      }
      groups[docId].notes.push(note)
    }

    return Object.values(groups)
  }, [filteredNotes, documents])

  // 4. Edit Note handlers (preserving PDF selected text reference & AI badge if present)
  const startEditing = (note: NoteRecord) => {
    const parsed = parseNoteContent(note.content)
    setEditingNoteId(note.id)
    setEditSelectedRef(parsed.selectedText)
    setEditBadgePrefix(parsed.badgeText)
    setEditContent(parsed.personalNote)
  }

  const cancelEditing = () => {
    setEditingNoteId(null)
    setEditSelectedRef(null)
    setEditBadgePrefix(null)
    setEditContent('')
  }

  const saveEdit = async (noteId: string) => {
    let finalContent = editContent.trim()
    if (editSelectedRef) {
      finalContent = encodePdfNoteContent(editSelectedRef, editContent)
    } else if (editBadgePrefix) {
      finalContent = `[Badge: ${editBadgePrefix}]\n\n${editContent.trim()}`
    }

    if (!finalContent) return
    setIsSaving(true)
    try {
      const res = await fetch('/api/notes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noteId,
          content: finalContent,
        }),
      })
      if (res.ok) {
        const json = await res.json()
        setNotes(prev => prev.map(n => (n.id === noteId ? json.note : n)))
        cancelEditing()
      }
    } finally {
      setIsSaving(false)
    }
  }

  // 5. Change Note Color
  const handleNoteColorChange = async (noteId: string, newColor: NoteColor) => {
    setNotes(prev => prev.map(n => (n.id === noteId ? { ...n, color: newColor } : n)))
    try {
      await fetch('/api/notes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId, color: newColor }),
      })
    } catch {}
  }

  // 6. Change Highlight Color
  const handleHighlightColorChange = async (highlightId: string, newColor: NoteColor) => {
    setHighlights(prev => prev.map(h => (h.id === highlightId ? { ...h, color: newColor } : h)))
    try {
      await fetch('/api/highlights', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ highlightId, color: newColor }),
      })
    } catch {}
  }

  // 7. Delete handlers
  const handleDeleteNote = async (noteId: string) => {
    setDeletingNoteId(noteId)
    try {
      const res = await fetch('/api/notes', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noteId }),
      })
      if (res.ok) {
        setNotes(prev => prev.filter(n => n.id !== noteId))
      }
    } finally {
      setDeletingNoteId(null)
    }
  }

  const handleDeleteHighlight = async (highlightId: string) => {
    setDeletingHighlightId(highlightId)
    try {
      const res = await fetch(`/api/highlights?id=${highlightId}`, {
        method: 'DELETE',
      })
      if (res.ok) {
        setHighlights(prev => prev.filter(h => h.id !== highlightId))
      }
    } finally {
      setDeletingHighlightId(null)
    }
  }

  // 8. Copy helper
  const handleCopyText = async (id: string, text: string) => {
    const ok = await copyTextWithFallback(text)
    if (ok) {
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 2000)
    }
  }

  // 9. Download single note as .md
  const handleDownloadSingleNote = (note: NoteRecord) => {
    const text = `# Note from ${note.document_name || 'Document'} (Page ${note.source_page})\n\n${note.content}\n`
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = window.document.createElement('a')
    a.href = url
    a.download = `Note_Page_${note.source_page}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  // 10. Trigger Print / PDF
  const handlePrint = useCallback(() => {
    window.print()
  }, [])

  const showHighlightsSection = (sectionTab === 'all' || sectionTab === 'highlights') && filteredHighlights.length > 0
  const showNotesSection = (sectionTab === 'all' || sectionTab === 'notes') && groupedNotesByDocument.length > 0
  const hasVisibleContent = showHighlightsSection || showNotesSection

  return (
    <div className="space-y-6">
      {/* Top Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
            Personal Notes & Highlights
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            All your PDF highlights, personal study notes, and saved AI takeaways organized by document.
          </p>
        </div>

        {/* Global Export Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href="/api/notes/export"
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border hover:bg-black/5 dark:hover:bg-white/5 transition-all shadow-xs"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
            title="Download all notes across all documents as Markdown"
          >
            <DownloadSimple size={16} />
            <span>Download All (MD)</span>
          </Link>

          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-sm hover:brightness-105 active:scale-95 transition-all cursor-pointer"
            style={{ backgroundColor: 'var(--primary)' }}
            title="Print or Save all notes as PDF"
          >
            <Printer size={16} weight="bold" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Section Organizer Tabs (All | Highlights | Personal Notes) */}
      <div className="flex items-center gap-2 flex-wrap" role="tablist" aria-label="Notes and Highlights sections">
        {[
          { key: 'all' as const, label: `All (${filteredHighlights.length + filteredNotes.length})` },
          { key: 'highlights' as const, label: `Highlights (${filteredHighlights.length})` },
          { key: 'notes' as const, label: `Personal Notes (${filteredNotes.length})` },
        ].map(tab => {
          const active = sectionTab === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`notes-tab-${tab.key}`}
              onClick={() => setSectionTab(tab.key)}
              className="px-4 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                borderColor: active ? 'var(--primary)' : 'var(--border)',
                color: active ? '#FFFFFF' : 'var(--text-muted)',
              }}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Control / Filter Bar */}
      <div
        className="rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-4 shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1">
            <MagnifyingGlass
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search highlights, notes, or documents..."
              className="w-full pl-9 pr-4 py-2 rounded-xl text-xs outline-none border transition-all"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {/* Document Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Document:
            </span>
            <select
              value={selectedDocFilter}
              onChange={e => setSelectedDocFilter(e.target.value)}
              aria-label="Filter by document"
              className="px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border cursor-pointer max-w-[200px] truncate"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <option value="all">All Documents</option>
              {documents.map(d => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Color Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Color:
            </span>
            <select
              value={selectedColorFilter}
              onChange={e => setSelectedColorFilter(e.target.value)}
              aria-label="Filter by colour"
              className="px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <option value="all">All Colors</option>
              {COLOR_LIST.map(key => (
                <option key={key} value={key}>
                  {ANNOTATION_COLORS[key].label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {hasVisibleContent ? (
        <div className="space-y-8">
          {/* SECTION 1: Highlights */}
          {showHighlightsSection && (
            <section
              data-testid="highlights-section"
              className="rounded-2xl border p-5 sm:p-6 shadow-sm space-y-4"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border)' }}>
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center"
                    style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
                  >
                    <Highlighter size={18} weight="bold" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                      Highlights
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {filteredHighlights.length} saved PDF {filteredHighlights.length === 1 ? 'highlight' : 'highlights'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredHighlights.map(hl => {
                  const colorInfo = ANNOTATION_COLORS[hl.color] || ANNOTATION_COLORS.yellow
                  const dateFormatted = new Date(hl.created_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })
                  const docName =
                    hl.document_name ||
                    documents.find(d => d.id === hl.document_id)?.name ||
                    'Untitled Document'

                  return (
                    <div
                      key={hl.id}
                      data-testid={`highlight-card-${hl.id}`}
                      className="rounded-xl border p-4 shadow-2xs flex flex-col justify-between transition-all hover:shadow-sm"
                      style={{
                        backgroundColor: 'var(--bg-page)',
                        borderColor: 'var(--border)',
                        borderLeftWidth: '5px',
                        borderLeftColor: colorInfo.border,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b flex-wrap text-xs" style={{ borderColor: 'var(--border)' }}>
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="inline-flex items-center gap-1 font-semibold truncate max-w-[160px]"
                            style={{ color: 'var(--text)' }}
                            title={docName}
                          >
                            <FileText size={13} style={{ color: 'var(--primary)' }} className="flex-shrink-0" />
                            <span className="truncate">{docName}</span>
                          </span>

                          <Link
                            href={`/chat?doc=${hl.document_id}&page=${hl.page_number}`}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] hover:underline flex-shrink-0"
                            style={{
                              backgroundColor: 'var(--surface)',
                              color: 'var(--primary)',
                              border: '1px solid var(--border)',
                            }}
                            title={`Open ${docName} at Page ${hl.page_number}`}
                          >
                            <span>Page {hl.page_number}</span>
                            <ArrowSquareOut size={10} />
                          </Link>
                        </div>

                        <div className="flex items-center gap-1">
                          <span className="text-[11px] hidden sm:inline mr-1" style={{ color: 'var(--text-muted)' }}>
                            {dateFormatted}
                          </span>
                          <button
                            onClick={() => handleCopyText(hl.id, hl.text)}
                            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                            title={copiedId === hl.id ? 'Copied!' : 'Copy highlighted text'}
                            style={{ color: copiedId === hl.id ? 'var(--success)' : 'var(--text-muted)' }}
                          >
                            {copiedId === hl.id ? <Check size={14} weight="bold" /> : <Copy size={14} />}
                          </button>
                          <button
                            onClick={() => handleDeleteHighlight(hl.id)}
                            disabled={deletingHighlightId === hl.id}
                            className="p-1 rounded hover:bg-danger-bg transition-colors cursor-pointer"
                            title="Delete highlight"
                            style={{ color: 'var(--danger)' }}
                          >
                            <Trash size={14} />
                          </button>
                        </div>
                      </div>

                      <div
                        className="rounded-lg p-3 text-sm leading-relaxed whitespace-pre-wrap"
                        style={{
                          backgroundColor: colorInfo.bg,
                          color: '#08101B',
                        }}
                      >
                        &ldquo;{hl.text}&rdquo;
                      </div>

                      <div className="mt-3 pt-2 border-t flex items-center justify-between gap-2 text-[11px]" style={{ borderColor: 'var(--border)' }}>
                        <span className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                          Colour: {colorInfo.label}
                        </span>
                        <div className="flex items-center gap-1">
                          {COLOR_LIST.map(c => (
                            <button
                              key={c}
                              onClick={() => handleHighlightColorChange(hl.id, c)}
                              title={`Change colour to ${ANNOTATION_COLORS[c].label}`}
                              aria-label={`Change highlight colour to ${ANNOTATION_COLORS[c].label}`}
                              className={`w-3.5 h-3.5 rounded-full border transition-transform hover:scale-125 cursor-pointer ${
                                hl.color === c ? 'ring-2 ring-primary ring-offset-1' : 'opacity-65'
                              }`}
                              style={{
                                backgroundColor: ANNOTATION_COLORS[c].border,
                                borderColor: 'rgba(0,0,0,0.15)',
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* SECTION 2: Personal Notes (grouped by document) */}
          {showNotesSection && (
            <section data-testid="personal-notes-section" className="space-y-6">
              <div className="flex items-center gap-2.5 px-1">
                <NotePencil size={20} weight="bold" style={{ color: 'var(--primary)' }} />
                <h2 className="text-lg font-bold" style={{ color: 'var(--text)' }}>
                  Personal Notes
                </h2>
              </div>

              {groupedNotesByDocument.map(group => (
                <div
                  key={group.docId}
                  className="rounded-2xl border p-5 sm:p-6 shadow-sm space-y-4"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                >
                  {/* Document Header Banner */}
                  <div
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-4 border-b gap-3"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
                      >
                        <FileText size={20} weight="bold" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                            {group.docName}
                          </h3>
                          <span
                            className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: 'var(--bg-page)', color: 'var(--text-muted)' }}
                          >
                            {group.docType}
                          </span>
                        </div>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {group.notes.length} {group.notes.length === 1 ? 'note' : 'notes'} saved
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/chat?doc=${group.docId}`}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                        style={{ borderColor: 'var(--border)', color: 'var(--primary)' }}
                      >
                        <span>Open in Study Chat</span>
                        <ArrowSquareOut size={14} />
                      </Link>

                      <Link
                        href={`/api/notes/export?documentId=${group.docId}`}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                        title="Export notes for this document as Markdown"
                      >
                        <DownloadSimple size={14} />
                        <span>Export (MD)</span>
                      </Link>
                    </div>
                  </div>

                  {/* Notes Grid for this Document */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {group.notes.map(note => {
                      const isEditing = editingNoteId === note.id
                      const colorInfo = ANNOTATION_COLORS[note.color] || ANNOTATION_COLORS.yellow
                      const dateFormatted = new Date(note.created_at).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                      const parsed = parseNoteContent(note.content)

                      return (
                        <div
                          key={note.id}
                          data-testid={`note-card-${note.id}`}
                          className="rounded-xl border p-4 shadow-2xs flex flex-col justify-between transition-all hover:shadow-sm relative overflow-hidden"
                          style={{
                            backgroundColor: 'var(--bg-page)',
                            borderColor: 'var(--border)',
                            borderLeftWidth: '5px',
                            borderLeftColor: colorInfo.border,
                          }}
                        >
                          {/* Note Header: Page, Color, Date, Actions */}
                          <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b text-xs" style={{ borderColor: 'var(--border)' }}>
                            <div className="flex items-center gap-2">
                              {/* Page pill linking directly to exact PDF page */}
                              <Link
                                href={`/chat?doc=${note.document_id}&page=${note.source_page}`}
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold text-[11px] hover:underline"
                                style={{
                                  backgroundColor: 'var(--surface)',
                                  color: 'var(--primary)',
                                  border: '1px solid var(--border)',
                                }}
                                title={`Jump to Page ${note.source_page} in Document Viewer`}
                              >
                                <span>Page {note.source_page}</span>
                                <ArrowSquareOut size={10} />
                              </Link>

                              {/* Color Switcher */}
                              <div className="flex items-center gap-1">
                                {COLOR_LIST.map(c => (
                                  <button
                                    key={c}
                                    onClick={() => handleNoteColorChange(note.id, c)}
                                    title={`Change color to ${c}`}
                                    className={`w-3.5 h-3.5 rounded-full border transition-transform hover:scale-125 cursor-pointer ${
                                      note.color === c ? 'ring-2 ring-primary ring-offset-1' : 'opacity-60'
                                    }`}
                                    style={{
                                      backgroundColor: ANNOTATION_COLORS[c].border,
                                      borderColor: 'rgba(0,0,0,0.15)',
                                    }}
                                  />
                                ))}
                              </div>
                            </div>

                            {/* Top-right note actions */}
                            <div className="flex items-center gap-1">
                              <span className="text-[11px] hidden sm:inline mr-1" style={{ color: 'var(--text-muted)' }}>
                                {dateFormatted}
                              </span>

                              <button
                                onClick={() => handleCopyText(note.id, note.content)}
                                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                                title={copiedId === note.id ? 'Copied to clipboard!' : 'Copy note content'}
                                style={{ color: copiedId === note.id ? 'var(--success)' : 'var(--text-muted)' }}
                              >
                                {copiedId === note.id ? <Check size={14} weight="bold" /> : <Copy size={14} />}
                              </button>

                              <button
                                onClick={() => handleDownloadSingleNote(note)}
                                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                                title="Download note as .md"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                <DownloadSimple size={14} />
                              </button>

                              <button
                                onClick={() => (isEditing ? cancelEditing() : startEditing(note))}
                                className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                                title={isEditing ? 'Cancel edit' : 'Edit note'}
                                style={{ color: 'var(--text-muted)' }}
                              >
                                <NotePencil size={14} />
                              </button>

                              <button
                                onClick={() => handleDeleteNote(note.id)}
                                disabled={deletingNoteId === note.id}
                                className="p-1 rounded hover:bg-danger-bg transition-colors cursor-pointer"
                                title="Delete note permanently"
                                style={{ color: 'var(--danger)' }}
                              >
                                <Trash size={14} />
                              </button>
                            </div>
                          </div>

                          {/* Note Content Area */}
                          <div className="my-2">
                            {isEditing ? (
                              <div className="space-y-3">
                                {editSelectedRef && (
                                  <div
                                    className="rounded-lg p-2.5 text-xs border opacity-80 whitespace-pre-wrap"
                                    style={{
                                      backgroundColor: 'var(--surface)',
                                      borderColor: 'var(--border)',
                                      color: 'var(--text-muted)',
                                    }}
                                  >
                                    <span className="font-bold block mb-0.5 text-[10px] uppercase">
                                      Selected PDF Excerpt (Preserved)
                                    </span>
                                    &ldquo;{editSelectedRef}&rdquo;
                                  </div>
                                )}

                                <textarea
                                  value={editContent}
                                  onChange={e => setEditContent(e.target.value)}
                                  rows={4}
                                  className="w-full p-3 rounded-xl text-sm border outline-none font-sans"
                                  style={{
                                    backgroundColor: 'var(--surface)',
                                    borderColor: 'var(--primary)',
                                    color: 'var(--text)',
                                  }}
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={cancelEditing}
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border hover:bg-black/5 cursor-pointer"
                                    style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    onClick={() => saveEdit(note.id)}
                                    disabled={isSaving || (!editContent.trim() && !editSelectedRef)}
                                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white shadow-sm cursor-pointer"
                                    style={{ backgroundColor: 'var(--primary)' }}
                                  >
                                    <FloppyDisk size={14} weight="bold" />
                                    <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-2.5">
                                {parsed.badgeText && (
                                  <div>
                                    <span
                                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border"
                                      style={{
                                        backgroundColor: parsed.badgeText.includes('General knowledge')
                                          ? '#FEF3C7'
                                          : parsed.badgeText.includes('extra')
                                          ? '#DBEAFE'
                                          : '#D1FAE5',
                                        color: parsed.badgeText.includes('General knowledge')
                                          ? '#92400E'
                                          : parsed.badgeText.includes('extra')
                                          ? '#1E40AF'
                                          : '#065F46',
                                        borderColor: parsed.badgeText.includes('General knowledge')
                                          ? '#FCD34D'
                                          : parsed.badgeText.includes('extra')
                                          ? '#93C5FD'
                                          : '#6EE7B7',
                                      }}
                                    >
                                      {parsed.badgeText}
                                    </span>
                                  </div>
                                )}

                                {parsed.selectedText && (
                                  <Link
                                    href={`/chat?doc=${note.document_id}&page=${note.source_page}`}
                                    className="block rounded-lg p-3 text-xs leading-relaxed border whitespace-pre-wrap transition-colors hover:brightness-95"
                                    style={{
                                      backgroundColor: colorInfo.bg,
                                      borderColor: colorInfo.border,
                                      color: '#08101B',
                                    }}
                                    title={`Click to jump to Page ${note.source_page} of ${group.docName}`}
                                  >
                                    <span className="font-bold uppercase tracking-wider text-[10px] block mb-1 opacity-75">
                                      Selected Text • {group.docName} (p. {note.source_page})
                                    </span>
                                    &ldquo;{parsed.selectedText}&rdquo;
                                  </Link>
                                )}

                                {parsed.personalNote && (
                                  <div
                                    className="text-sm leading-relaxed whitespace-pre-wrap font-sans"
                                    style={{ color: 'var(--text)' }}
                                  >
                                    {parsed.personalNote}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
      ) : (
        /* Empty State */
        <div
          className="rounded-2xl p-12 text-center border my-8 flex flex-col items-center justify-center space-y-4"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            <Highlighter size={32} weight="bold" />
          </div>

          <div>
            <h3 className="text-xl font-bold mb-1" style={{ color: 'var(--text)' }}>
              {searchQuery || selectedDocFilter !== 'all' || selectedColorFilter !== 'all'
                ? 'No matching notes or highlights found'
                : 'No personal notes or highlights saved yet'}
            </h3>
            <p className="text-sm max-w-md mx-auto leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {searchQuery || selectedDocFilter !== 'all' || selectedColorFilter !== 'all'
                ? 'Try clearing your search query or adjusting your filters above.'
                : 'Select text in your PDF and right-click to highlight, save to notes, or capture AI explanations:'}
            </p>
          </div>

          {!searchQuery && selectedDocFilter === 'all' && selectedColorFilter === 'all' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl w-full text-left pt-2">
              <div
                className="p-4 rounded-xl border flex flex-col justify-between"
                style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)' }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs" style={{ color: 'var(--primary)' }}>
                    <Highlighter size={16} weight="fill" />
                    <span>PDF Selection Menu</span>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Select any PDF text and right-click to Highlight in 6 colours or Add to Notes.
                  </p>
                </div>
              </div>

              <div
                className="p-4 rounded-xl border flex flex-col justify-between"
                style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)' }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs" style={{ color: 'var(--primary)' }}>
                    <ChatCircle size={16} weight="fill" />
                    <span>AI Tutor Chat</span>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Click &quot;Save Note&quot; on any step-by-step teacher explanation.
                  </p>
                </div>
              </div>

              <div
                className="p-4 rounded-xl border flex flex-col justify-between"
                style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)' }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs" style={{ color: 'var(--primary)' }}>
                    <Cards size={16} weight="fill" />
                    <span>Flashcards</span>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Click the bookmark icon on the back of any card to store it in notes.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="pt-2">
            <Link
              href="/documents"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-sm text-white shadow-sm hover:brightness-105 active:scale-95 transition-all"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              <FileText size={16} weight="bold" />
              <span>Go to Documents</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

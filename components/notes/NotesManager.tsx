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

interface NotesManagerProps {
  documents: DocumentRow[]
  initialNotes: NoteRecord[]
}

const COLOR_MAP: Record<NoteColor, { bg: string; border: string; label: string }> = {
  yellow: { bg: '#FEF08A', border: '#FACC15', label: 'Yellow' },
  green: { bg: '#BBF7D0', border: '#4ADE80', label: 'Green' },
  blue: { bg: '#BFDBFE', border: '#60A5FA', label: 'Blue' },
  pink: { bg: '#FBCFE8', border: '#F472B6', label: 'Pink' },
  purple: { bg: '#E9D5FF', border: '#C084FC', label: 'Purple' },
  orange: { bg: '#FED7AA', border: '#FB923C', label: 'Orange' },
}

export function NotesManager({ documents, initialNotes }: NotesManagerProps) {
  const [notes, setNotes] = useState<NoteRecord[]>(initialNotes)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedDocFilter, setSelectedDocFilter] = useState<string>('all')
  const [selectedColorFilter, setSelectedColorFilter] = useState<string>('all')

  // Editing state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [editContent, setEditContent] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  // Feedback states
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null)
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null)

  // 1. Filtered notes calculation
  const filteredNotes = useMemo(() => {
    return notes.filter(note => {
      // Document filter
      if (selectedDocFilter !== 'all' && note.document_id !== selectedDocFilter) {
        return false
      }
      // Color filter
      if (selectedColorFilter !== 'all' && note.color !== selectedColorFilter) {
        return false
      }
      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase()
        const contentMatch = note.content.toLowerCase().includes(query)
        const docMatch = (note.document_name || '').toLowerCase().includes(query)
        if (!contentMatch && !docMatch) return false
      }
      return true
    })
  }, [notes, selectedDocFilter, selectedColorFilter, searchQuery])

  // 2. Group filtered notes by document
  const groupedByDocument = useMemo(() => {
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

  // 3. Edit Note handlers
  const startEditing = (note: NoteRecord) => {
    setEditingNoteId(note.id)
    setEditContent(note.content)
  }

  const cancelEditing = () => {
    setEditingNoteId(null)
    setEditContent('')
  }

  const saveEdit = async (noteId: string) => {
    if (!editContent.trim()) return
    setIsSaving(true)
    try {
      const res = await fetch('/api/notes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noteId,
          content: editContent,
        }),
      })
      if (res.ok) {
        const json = await res.json()
        setNotes(prev => prev.map(n => (n.id === noteId ? json.note : n)))
        setEditingNoteId(null)
      }
    } finally {
      setIsSaving(false)
    }
  }

  // 4. Change Note Color
  const handleColorChange = async (noteId: string, newColor: NoteColor) => {
    // Optimistic update
    setNotes(prev => prev.map(n => (n.id === noteId ? { ...n, color: newColor } : n)))
    try {
      await fetch('/api/notes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          noteId,
          color: newColor,
        }),
      })
    } catch {}
  }

  // 5. Delete Note handler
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

  // 6. Copy note to clipboard
  const handleCopy = (note: NoteRecord) => {
    navigator.clipboard.writeText(note.content)
    setCopiedNoteId(note.id)
    setTimeout(() => setCopiedNoteId(null), 2000)
  }

  // 7. Download single note as .md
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

  // 8. Trigger Print / PDF
  const handlePrint = useCallback(() => {
    window.print()
  }, [])

  return (
    <div className="space-y-6">
      {/* Top Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
            Personal Notes & Highlights
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            All your captured takeaways, tutoring explanations, and flashcards in one organized place.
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
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white shadow-sm hover:brightness-105 active:scale-95 transition-all"
            style={{ backgroundColor: 'var(--primary)' }}
            title="Print or Save all notes as PDF"
          >
            <Printer size={16} weight="bold" />
            <span>Print / PDF</span>
          </button>
        </div>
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
              placeholder="Search notes or documents..."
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
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs"
                style={{ color: 'var(--text-muted)' }}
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
              className="px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <option value="all">All Colors</option>
              {Object.entries(COLOR_MAP).map(([key, info]) => (
                <option key={key} value={key}>
                  {info.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Content Area: Grouped Document Notes */}
      {groupedByDocument.length > 0 ? (
        <div className="space-y-8">
          {groupedByDocument.map(group => (
            <div
              key={group.docId}
              className="rounded-2xl border p-6 shadow-sm space-y-4"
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
                      <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                        {group.docName}
                      </h2>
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
                  const colorInfo = COLOR_MAP[note.color] || COLOR_MAP.yellow
                  const dateFormatted = new Date(note.created_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })

                  return (
                    <div
                      key={note.id}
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
                          {/* Page pill linking to viewer */}
                          <Link
                            href={`/chat?doc=${note.document_id}`}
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
                            {(['yellow', 'green', 'blue', 'purple', 'pink', 'orange'] as NoteColor[]).map(c => (
                              <button
                                key={c}
                                onClick={() => handleColorChange(note.id, c)}
                                title={`Change color to ${c}`}
                                className={`w-3.5 h-3.5 rounded-full border transition-transform hover:scale-125 ${
                                  note.color === c ? 'ring-2 ring-primary ring-offset-1' : 'opacity-60'
                                }`}
                                style={{
                                  backgroundColor: COLOR_MAP[c].border,
                                  borderColor: 'rgba(0,0,0,0.15)',
                                }}
                              />
                            ))}
                          </div>
                        </div>

                        {/* Top-right note actions */}
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-muted hidden sm:inline mr-1" style={{ color: 'var(--text-muted)' }}>
                            {dateFormatted}
                          </span>

                          <button
                            onClick={() => handleCopy(note)}
                            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                            title={copiedNoteId === note.id ? 'Copied to clipboard!' : 'Copy note content'}
                            style={{ color: copiedNoteId === note.id ? 'var(--success)' : 'var(--text-muted)' }}
                          >
                            {copiedNoteId === note.id ? <Check size={14} weight="bold" /> : <Copy size={14} />}
                          </button>

                          <button
                            onClick={() => handleDownloadSingleNote(note)}
                            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                            title="Download note as .md"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <DownloadSimple size={14} />
                          </button>

                          <button
                            onClick={() => (isEditing ? cancelEditing() : startEditing(note))}
                            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                            title={isEditing ? 'Cancel edit' : 'Edit note'}
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <NotePencil size={14} />
                          </button>

                          <button
                            onClick={() => handleDeleteNote(note.id)}
                            disabled={deletingNoteId === note.id}
                            className="p-1 rounded hover:bg-danger-bg transition-colors"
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
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold border hover:bg-black/5"
                                style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                              >
                                Cancel
                              </button>
                              <button
                                onClick={() => saveEdit(note.id)}
                                disabled={isSaving || !editContent.trim()}
                                className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white shadow-sm"
                                style={{ backgroundColor: 'var(--primary)' }}
                              >
                                <FloppyDisk size={14} weight="bold" />
                                <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                              </button>
                            </div>
                          </div>
                        ) : (() => {
                          const badgeMatch = note.content.match(/^\[Badge:\s*(.*?)\]\n\n?/)
                          const badgeText = badgeMatch ? badgeMatch[1] : null
                          const displayContent = badgeMatch ? note.content.replace(/^\[Badge:\s*.*?\]\n\n?/, '') : note.content

                          return (
                            <div>
                              {badgeText && (
                                <div className="mb-2">
                                  <span
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border"
                                    style={{
                                      backgroundColor: badgeText.includes('General knowledge')
                                        ? '#FEF3C7'
                                        : badgeText.includes('extra')
                                        ? '#DBEAFE'
                                        : '#D1FAE5',
                                      color: badgeText.includes('General knowledge')
                                        ? '#92400E'
                                        : badgeText.includes('extra')
                                        ? '#1E40AF'
                                        : '#065F46',
                                      borderColor: badgeText.includes('General knowledge')
                                        ? '#FCD34D'
                                        : badgeText.includes('extra')
                                        ? '#93C5FD'
                                        : '#6EE7B7',
                                    }}
                                  >
                                    {badgeText}
                                  </span>
                                </div>
                              )}
                              <div
                                className="text-sm leading-relaxed whitespace-pre-wrap font-sans"
                                style={{ color: 'var(--text)' }}
                              >
                                {displayContent}
                              </div>
                            </div>
                          )
                        })()}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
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
                ? 'No matching notes found'
                : 'No personal notes saved yet'}
            </h3>
            <p className="text-sm max-w-md mx-auto leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {searchQuery || selectedDocFilter !== 'all' || selectedColorFilter !== 'all'
                ? 'Try clearing your search query or adjusting your filters above.'
                : 'Save notes and important explanations effortlessly as you study:'}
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
                    <span>Document Viewer</span>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Highlight any text snippet and click &quot;Notes&quot; in the selection menu.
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
                    Click &quot;Save Note&quot; on any patient step-by-step teacher explanation.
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

'use client'

import { useState, useMemo } from 'react'
import {
  Plus,
  MagnifyingGlass,
  FileText,
  UploadSimple,
} from '@phosphor-icons/react'
import { useDocumentContext } from '@/components/providers/DocumentProvider'
import { DocumentCard } from '@/components/documents/DocumentCard'
import { UploadModal } from '@/components/documents/UploadModal'
import { RenameModal } from '@/components/documents/RenameModal'
import { DeleteConfirmModal } from '@/components/documents/DeleteConfirmModal'
import type { DocumentRow } from '@/app/actions/documents'

type FilterType = 'all' | 'pdf' | 'docx' | 'txt'

export default function DocumentsPage() {
  const { documents } = useDocumentContext()
  const [searchQuery, setSearchQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState<FilterType>('all')

  // Modals state
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [docToRename, setDocToRename] = useState<DocumentRow | null>(null)
  const [docToDelete, setDocToDelete] = useState<DocumentRow | null>(null)

  // Filtered documents
  const filteredDocuments = useMemo(() => {
    return documents.filter(doc => {
      // Type filter
      if (activeFilter === 'pdf' && doc.type !== 'pdf') return false
      if (activeFilter === 'docx' && doc.type !== 'docx') return false
      if (activeFilter === 'txt' && doc.type !== 'txt') return false

      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return doc.name.toLowerCase().includes(q)
      }

      return true
    })
  }, [documents, activeFilter, searchQuery])

  return (
    <div>
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
            My Documents
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            Manage your uploaded study material and jump into learning.
          </p>
        </div>

        {/* Upload Button */}
        <button
          onClick={() => setIsUploadOpen(true)}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm text-white shadow-sm hover:brightness-105 active:scale-95 transition-all self-start sm:self-auto"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          <Plus size={18} weight="bold" />
          <span>Upload New File</span>
        </button>
      </div>

      {/* Search & Filters Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        {/* Search input */}
        <div className="relative flex-1 max-w-md">
          <MagnifyingGlass
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search documents..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm outline-none transition-all"
            style={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
            }}
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: 'all', label: 'All Files' },
            { id: 'pdf', label: 'PDFs' },
            { id: 'docx', label: 'Word Docs' },
            { id: 'txt', label: 'Texts' },
          ].map(filter => {
            const isActive = activeFilter === filter.id
            return (
              <button
                key={filter.id}
                onClick={() => setActiveFilter(filter.id as FilterType)}
                className="px-4 py-1.5 rounded-full text-xs font-semibold transition-all"
                style={{
                  backgroundColor: isActive ? 'var(--primary-soft)' : 'var(--surface)',
                  color: isActive ? 'var(--primary)' : 'var(--text-muted)',
                  border: `1px solid ${isActive ? 'var(--primary)' : 'var(--border)'}`,
                }}
              >
                {filter.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Documents Grid / Empty State */}
      {filteredDocuments.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredDocuments.map(doc => (
            <DocumentCard
              key={doc.id}
              document={doc}
              onRename={setDocToRename}
              onDelete={setDocToDelete}
            />
          ))}
        </div>
      ) : documents.length === 0 ? (
        /* Empty State: No documents uploaded yet */
        <div
          className="rounded-2xl p-12 text-center flex flex-col items-center justify-center my-8"
          style={{
            backgroundColor: 'var(--surface)',
            border: '2px dashed var(--border)',
          }}
        >
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            <UploadSimple size={32} weight="bold" />
          </div>
          <h2 className="text-xl font-bold" style={{ color: 'var(--text)' }}>
            Upload your first document to get started
          </h2>
          <p className="text-sm mt-1.5 max-w-md" style={{ color: 'var(--text-muted)' }}>
            Upload your lecture slides, notes, textbook chapters, or assignments. TutorBuddy AI will extract the text, create quizzes, and help you study.
          </p>
          <button
            onClick={() => setIsUploadOpen(true)}
            className="mt-6 flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm text-white shadow-sm hover:brightness-105 active:scale-95 transition-all"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Plus size={18} weight="bold" />
            <span>Upload New File</span>
          </button>
        </div>
      ) : (
        /* Empty search results */
        <div
          className="rounded-2xl p-10 text-center flex flex-col items-center justify-center my-8"
          style={{
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
          }}
        >
          <FileText size={36} style={{ color: 'var(--text-muted)' }} />
          <h3 className="text-lg font-bold mt-3" style={{ color: 'var(--text)' }}>
            No documents found
          </h3>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            No files matched your search &quot;{searchQuery}&quot;. Try a different keyword or filter.
          </p>
          <button
            onClick={() => {
              setSearchQuery('')
              setActiveFilter('all')
            }}
            className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold"
            style={{ color: 'var(--primary)', border: '1px solid var(--primary-soft)' }}
          >
            Clear Filters
          </button>
        </div>
      )}

      {/* Modals */}
      <UploadModal isOpen={isUploadOpen} onClose={() => setIsUploadOpen(false)} />
      <RenameModal
        document={docToRename}
        isOpen={!!docToRename}
        onClose={() => setDocToRename(null)}
      />
      <DeleteConfirmModal
        document={docToDelete}
        isOpen={!!docToDelete}
        onClose={() => setDocToDelete(null)}
      />
    </div>
  )
}

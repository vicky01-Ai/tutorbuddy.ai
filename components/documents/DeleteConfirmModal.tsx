'use client'

import { useState, useTransition } from 'react'
import { Trash, Warning } from '@phosphor-icons/react'
import { deleteDocument, type DocumentRow } from '@/app/actions/documents'
import { useDocumentContext } from '@/components/providers/DocumentProvider'

export function DeleteConfirmModal({
  document,
  isOpen,
  onClose,
}: {
  document: DocumentRow | null
  isOpen: boolean
  onClose: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const { refreshDocuments } = useDocumentContext()

  if (!isOpen || !document) return null

  const handleDelete = () => {
    setError(null)
    startTransition(async () => {
      const res = await deleteDocument(document.id)
      if (res?.error) {
        setError(res.error)
      } else {
        await refreshDocuments()
        onClose()
      }
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div
        className="w-full max-w-md rounded-2xl p-6 shadow-2xl transition-all"
        style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <div className="w-12 h-12 rounded-full flex items-center justify-center mb-4" style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)' }}>
          <Warning size={28} weight="bold" />
        </div>

        <h3 className="text-xl font-bold" style={{ color: 'var(--text)' }}>
          Delete Document
        </h3>
        <p className="text-sm mt-2 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Are you sure you want to delete <span className="font-semibold text-text" style={{ color: 'var(--text)' }}>&quot;{document.name}&quot;</span>? This will permanently remove the file, parsed pages, and all associated quizzes and notes. This action cannot be undone.
        </p>

        {error && (
          <div className="mt-3 p-3 rounded-xl text-xs" style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)' }}>
            {error}
          </div>
        )}

        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={onClose}
            disabled={isPending}
            className="px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-black/5 dark:hover:bg-white/5"
            style={{ color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            disabled={isPending}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition-all"
            style={{
              backgroundColor: 'var(--danger)',
              opacity: isPending ? 0.7 : 1,
            }}
          >
            <Trash size={16} weight="bold" />
            {isPending ? 'Deleting...' : 'Delete Permanently'}
          </button>
        </div>
      </div>
    </div>
  )
}

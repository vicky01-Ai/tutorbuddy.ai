'use client'

import { useState, useTransition } from 'react'
import { X } from '@phosphor-icons/react'
import { renameDocument, type DocumentRow } from '@/app/actions/documents'
import { useDocumentContext } from '@/components/providers/DocumentProvider'

export function RenameModal({
  document,
  isOpen,
  onClose,
}: {
  document: DocumentRow | null
  isOpen: boolean
  onClose: () => void
}) {
  const [name, setName] = useState(document?.name || '')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const { refreshDocuments } = useDocumentContext()

  if (!isOpen || !document) return null

  const handleRename = () => {
    setError(null)
    startTransition(async () => {
      const res = await renameDocument(document.id, name)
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
        <div className="flex items-center justify-between pb-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <h3 className="text-lg font-bold" style={{ color: 'var(--text)' }}>
            Rename Document
          </h3>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-xl text-xs" style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)' }}>
            {error}
          </div>
        )}

        <div className="mt-4">
          <label className="block text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
            Document Name
          </label>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl text-sm outline-none transition-all"
            style={{
              backgroundColor: 'var(--bg-page)',
              border: '1px solid var(--border)',
              color: 'var(--text)',
            }}
            placeholder="Enter new document name"
            onKeyDown={e => {
              if (e.key === 'Enter') handleRename()
            }}
          />
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium hover:bg-black/5 dark:hover:bg-white/5"
            style={{ color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            Cancel
          </button>
          <button
            onClick={handleRename}
            disabled={isPending || !name.trim()}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all"
            style={{
              backgroundColor: isPending ? 'var(--primary-hover)' : 'var(--primary)',
              opacity: isPending || !name.trim() ? 0.6 : 1,
            }}
          >
            {isPending ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

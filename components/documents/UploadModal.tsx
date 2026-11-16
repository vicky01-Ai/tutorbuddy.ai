'use client'

import { useState, useRef, useCallback } from 'react'
import {
  UploadSimple,
  X,
  FilePdf,
  FileDoc,
  FileText,
  CheckCircle,
  WarningCircle,
} from '@phosphor-icons/react'
import { useDocumentContext } from '@/components/providers/DocumentProvider'

interface UploadQueueItem {
  id: string
  file: File
  progress: number
  status: 'pending' | 'uploading' | 'parsing' | 'completed' | 'error' | 'cancelled'
  errorMessage?: string
  uploadedDocId?: string
  xhr?: XMLHttpRequest
}

function formatBytes(bytes: number) {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

export function UploadModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean
  onClose: () => void
}) {
  const [queue, setQueue] = useState<UploadQueueItem[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { refreshDocuments } = useDocumentContext()

  const startUpload = useCallback((item: UploadQueueItem) => {
    // 1. Client-side pre-validation
    const ext = item.file.name.split('.').pop()?.toLowerCase()
    if (!ext || !['pdf', 'docx', 'txt'].includes(ext)) {
      setQueue(prev =>
        prev.map(q =>
          q.id === item.id
            ? { ...q, status: 'error', errorMessage: 'Only PDF, DOCX, and TXT files are supported.' }
            : q
        )
      )
      return
    }

    if (item.file.size > 20 * 1024 * 1024) {
      setQueue(prev =>
        prev.map(q =>
          q.id === item.id
            ? { ...q, status: 'error', errorMessage: 'File exceeds maximum 20MB limit.' }
            : q
        )
      )
      return
    }

    const xhr = new XMLHttpRequest()
    const formData = new FormData()
    formData.append('file', item.file)

    setQueue(prev =>
      prev.map(q =>
        q.id === item.id ? { ...q, status: 'uploading', xhr, progress: 10 } : q
      )
    )

    xhr.upload.onprogress = event => {
      if (event.lengthComputable) {
        const percent = Math.round((event.loaded / event.total) * 60) + 10
        setQueue(prev =>
          prev.map(q =>
            q.id === item.id ? { ...q, progress: percent } : q
          )
        )
      }
    }

    xhr.onload = async () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const res = JSON.parse(xhr.responseText)
          if (res.success && res.document) {
            setQueue(prev =>
              prev.map(q =>
                q.id === item.id
                  ? {
                      ...q,
                      progress: 100,
                      status: 'completed',
                      uploadedDocId: res.document.id,
                    }
                  : q
              )
            )
            await refreshDocuments()
          } else {
            setQueue(prev =>
              prev.map(q =>
                q.id === item.id
                  ? {
                      ...q,
                      status: 'error',
                      errorMessage: res.error || 'Upload failed.',
                    }
                  : q
              )
            )
          }
        } catch {
          setQueue(prev =>
            prev.map(q =>
              q.id === item.id
                ? { ...q, status: 'error', errorMessage: 'Invalid server response.' }
                : q
            )
          )
        }
      } else {
        let errorMsg = 'Upload failed'
        try {
          const parsed = JSON.parse(xhr.responseText)
          if (parsed.error) errorMsg = parsed.error
        } catch {}

        setQueue(prev =>
          prev.map(q =>
            q.id === item.id
              ? { ...q, status: 'error', errorMessage: errorMsg }
              : q
          )
        )
      }
    }

    xhr.onerror = () => {
      setQueue(prev =>
        prev.map(q =>
          q.id === item.id
            ? { ...q, status: 'error', errorMessage: 'Network error occurred during upload.' }
            : q
        )
      )
    }

    xhr.open('POST', '/api/documents/upload')
    xhr.send(formData)
  }, [refreshDocuments])

  const handleFiles = useCallback((files: FileList | File[]) => {
    const newItems: UploadQueueItem[] = Array.from(files).map(file => ({
      id: Math.random().toString(36).substring(2, 9),
      file,
      progress: 0,
      status: 'pending',
    }))

    setQueue(prev => [...prev, ...newItems])

    newItems.forEach(item => {
      startUpload(item)
    })
  }, [startUpload])

  const cancelUpload = async (item: UploadQueueItem) => {
    if (item.xhr && item.status === 'uploading') {
      item.xhr.abort()
    }

    if (item.uploadedDocId) {
      try {
        await fetch('/api/documents/cancel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ documentId: item.uploadedDocId }),
        })
        await refreshDocuments()
      } catch {}
    }

    setQueue(prev => prev.filter(q => q.id !== item.id))
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div
        className="w-full max-w-xl rounded-2xl p-6 shadow-2xl transition-all"
        style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <div>
            <h2 className="text-xl font-bold" style={{ color: 'var(--text)' }}>
              Upload Study Material
            </h2>
            <p className="text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Upload PDFs, DOCX, or TXT notes (up to 20MB each)
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={e => {
            e.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={e => {
            e.preventDefault()
            setIsDragging(false)
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              handleFiles(e.dataTransfer.files)
            }
          }}
          onClick={() => fileInputRef.current?.click()}
          className="mt-5 border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center cursor-pointer transition-all text-center"
          style={{
            borderColor: isDragging ? 'var(--primary)' : 'var(--border)',
            backgroundColor: isDragging ? 'var(--primary-soft)' : 'var(--bg-page)',
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            className="hidden"
            onChange={e => {
              if (e.target.files && e.target.files.length > 0) {
                handleFiles(e.target.files)
              }
            }}
          />

          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center mb-3"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            <UploadSimple size={28} weight="bold" />
          </div>
          <p className="font-semibold text-base" style={{ color: 'var(--text)' }}>
            Click to browse or drag and drop files here
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            PDF, Word (.docx), or Text (.txt) • Maximum file size 20MB
          </p>
        </div>

        {/* Upload Queue */}
        {queue.length > 0 && (
          <div className="mt-5 space-y-3 max-h-60 overflow-y-auto pr-1">
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Queue ({queue.length})
            </div>

            {queue.map(item => {
              const ext = item.file.name.split('.').pop()?.toLowerCase()
              const isPdf = ext === 'pdf'
              const isDocx = ext === 'docx'

              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border flex flex-col gap-2"
                  style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{
                          backgroundColor: isPdf ? 'var(--danger-bg)' : isDocx ? 'var(--primary-soft)' : 'var(--surface)',
                          color: isPdf ? 'var(--danger)' : isDocx ? 'var(--primary)' : 'var(--text-muted)',
                        }}
                      >
                        {isPdf ? <FilePdf size={20} weight="fill" /> : isDocx ? <FileDoc size={20} weight="fill" /> : <FileText size={20} weight="fill" />}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate" style={{ color: 'var(--text)' }}>
                          {item.file.name}
                        </p>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {formatBytes(item.file.size)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      {item.status === 'completed' && (
                        <span className="flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--success)' }}>
                          <CheckCircle size={16} weight="fill" />
                          Ready
                        </span>
                      )}
                      {item.status === 'error' && (
                        <span className="flex items-center gap-1 text-xs font-semibold" style={{ color: 'var(--danger)' }}>
                          <WarningCircle size={16} weight="fill" />
                          Failed
                        </span>
                      )}

                      <button
                        onClick={() => cancelUpload(item)}
                        className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                        style={{ color: 'var(--danger)' }}
                        title="Cancel / Remove"
                        aria-label={`Cancel upload for ${item.file.name}`}
                      >
                        <X size={16} weight="bold" />
                      </button>
                    </div>
                  </div>

                  {item.status === 'uploading' && (
                    <div className="w-full bg-black/10 dark:bg-white/10 rounded-full h-1.5 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{ width: `${item.progress}%`, backgroundColor: 'var(--primary)' }}
                      />
                    </div>
                  )}

                  {item.status === 'error' && item.errorMessage && (
                    <div className="text-xs px-2.5 py-1.5 rounded-lg" style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)' }}>
                      {item.errorMessage}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Footer */}
        <div className="mt-6 flex justify-end gap-3 pt-4 border-t" style={{ borderColor: 'var(--border)' }}>
          <button
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl text-sm font-semibold transition-all hover:bg-black/5 dark:hover:bg-white/5"
            style={{ color: 'var(--text)', border: '1px solid var(--border)' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

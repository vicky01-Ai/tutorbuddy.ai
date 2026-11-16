'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  FilePdf,
  FileDoc,
  FileText,
  Play,
  PencilSimple,
  DotsThree,
  DownloadSimple,
  Trash,
  TextAa,
  CheckCircle,
} from '@phosphor-icons/react'
import type { DocumentRow } from '@/app/actions/documents'
import { getDocumentDownloadUrl } from '@/app/actions/documents'

interface DocumentCardProps {
  document: DocumentRow
  onRename: (doc: DocumentRow) => void
  onDelete: (doc: DocumentRow) => void
}

function formatBytes(bytes: number) {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
}

function formatRelativeTime(dateString: string) {
  try {
    const date = new Date(dateString)
    const now = new Date()
    const diffSecs = Math.floor((now.getTime() - date.getTime()) / 1000)

    if (diffSecs < 60) return 'Just now'
    const diffMins = Math.floor(diffSecs / 60)
    if (diffMins < 60) return `${diffMins} min${diffMins > 1 ? 's' : ''} ago`
    const diffHours = Math.floor(diffMins / 60)
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`
    const diffDays = Math.floor(diffHours / 24)
    if (diffDays === 1) return 'Added yesterday'
    if (diffDays < 7) return `Added ${diffDays} days ago`
    const diffWeeks = Math.floor(diffDays / 7)
    if (diffWeeks < 4) return `Added ${diffWeeks} week${diffWeeks > 1 ? 's' : ''} ago`
    return `Added on ${date.toLocaleDateString()}`
  } catch {
    return 'Recently added'
  }
}

export function DocumentCard({ document: doc, onRename, onDelete }: DocumentCardProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [downloading, setDownloading] = useState(false)

  const isPdf = doc.type === 'pdf'
  const isDocx = doc.type === 'docx'

  // Progress calculations
  const studiedCount = doc.studied_pages?.length || 0
  const pageCount = doc.page_count || 1
  const percent = Math.min(100, Math.round((studiedCount / pageCount) * 100))
  const isFullyRead = percent === 100 && pageCount > 0
  const isNotStarted = studiedCount === 0

  const handleDownload = async () => {
    setDownloading(true)
    setMenuOpen(false)
    try {
      const res = await getDocumentDownloadUrl(doc.id)
      if (res.url) {
        window.open(res.url, '_blank')
      }
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div
      className="rounded-2xl p-6 transition-all duration-200 hover:shadow-md flex flex-col justify-between relative group"
      style={{
        backgroundColor: 'var(--surface)',
        border: '1px solid var(--border)',
      }}
    >
      {/* Top Header info */}
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3.5 min-w-0">
            {/* Left Type Icon Graphic */}
            <div
              className="w-12 h-14 rounded-xl flex flex-col items-center justify-center flex-shrink-0 shadow-sm"
              style={{
                backgroundColor: isPdf ? 'var(--danger-bg)' : isDocx ? 'var(--primary-soft)' : 'var(--bg-page)',
                color: isPdf ? 'var(--danger)' : isDocx ? 'var(--primary)' : 'var(--text-muted)',
                border: '1px solid var(--border)',
              }}
            >
              {isPdf ? (
                <FilePdf size={28} weight="fill" />
              ) : isDocx ? (
                <FileDoc size={28} weight="fill" />
              ) : (
                <FileText size={28} weight="fill" />
              )}
              <span className="text-[10px] font-bold uppercase tracking-tight mt-0.5">
                {doc.type}
              </span>
            </div>

            {/* Title & Metadata */}
            <div className="min-w-0">
              <h3
                className="font-bold text-base leading-snug line-clamp-2"
                style={{ color: 'var(--text)' }}
                title={doc.name}
              >
                {doc.name}
              </h3>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                {formatRelativeTime(doc.created_at)} • Size: {formatBytes(doc.size)}
              </p>
            </div>
          </div>

          {/* Type Badge */}
          <span
            className="text-xs font-bold uppercase px-2.5 py-1 rounded-full flex-shrink-0"
            style={{
              backgroundColor: 'var(--bg-page)',
              color: 'var(--text-muted)',
              border: '1px solid var(--border)',
            }}
          >
            {doc.type}
          </span>
        </div>

        {/* Progress Bar & Label */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
            {isFullyRead ? (
              <span className="flex items-center gap-1.5" style={{ color: 'var(--success)' }}>
                <CheckCircle size={15} weight="fill" />
                Fully Read
              </span>
            ) : isNotStarted ? (
              <span style={{ color: 'var(--text-muted)' }}>Not started</span>
            ) : (
              <span style={{ color: 'var(--primary)' }}>{percent}% studied</span>
            )}
            <span style={{ color: 'var(--text-muted)' }}>{doc.page_count} pages</span>
          </div>

          <div className="w-full bg-black/10 dark:bg-white/10 rounded-full h-2 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${percent}%`,
                backgroundColor: isFullyRead ? 'var(--success)' : 'var(--primary)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Action Buttons Row */}
      <div className="mt-6 pt-4 border-t flex items-center gap-2 justify-between" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center gap-2 flex-1">
          {/* Start Study Button */}
          <Link
            href={`/chat?doc=${doc.id}`}
            title="Go to Chat & Explanation"
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-white transition-all shadow-sm hover:brightness-105 active:scale-95"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Play size={14} weight="fill" />
            <span>Start Study</span>
          </Link>

          {/* Take Quiz Button */}
          <Link
            href={`/quiz?doc=${doc.id}`}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all hover:bg-black/5 dark:hover:bg-white/5 active:scale-95"
            style={{
              color: 'var(--text)',
              border: '1px solid var(--border)',
              backgroundColor: 'var(--surface)',
            }}
          >
            <PencilSimple size={14} weight="bold" />
            <span>Take Quiz</span>
          </Link>
        </div>

        {/* ⋯ More Options Button */}
        <div className="relative">
          <button
            onClick={() => setMenuOpen(o => !o)}
            aria-label="More options"
            className="p-2 rounded-xl border hover:bg-black/5 dark:hover:bg-white/5 transition-all"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            <DotsThree size={18} weight="bold" />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 bottom-full mb-1.5 w-40 rounded-xl shadow-xl py-1 z-30"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <button
                onClick={handleDownload}
                disabled={downloading}
                className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-left hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                style={{ color: 'var(--text)' }}
              >
                <DownloadSimple size={15} />
                <span>{downloading ? 'Downloading...' : 'Download'}</span>
              </button>

              <button
                onClick={() => {
                  setMenuOpen(false)
                  onRename(doc)
                }}
                className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-left hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                style={{ color: 'var(--text)' }}
              >
                <TextAa size={15} />
                <span>Rename</span>
              </button>

              <button
                onClick={() => {
                  setMenuOpen(false)
                  onDelete(doc)
                }}
                className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-left hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                style={{ color: 'var(--danger)' }}
              >
                <Trash size={15} />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

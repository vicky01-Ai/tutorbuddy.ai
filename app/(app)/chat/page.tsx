'use client'

import { Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ArrowLeft, ChatCircleDots } from '@phosphor-icons/react'

function ChatContent() {
  const searchParams = useSearchParams()
  const doc = searchParams.get('doc')

  return (
    <div className="max-w-4xl mx-auto py-8">
      <Link
        href="/documents"
        className="inline-flex items-center gap-2 text-sm font-semibold mb-6 hover:underline"
        style={{ color: 'var(--primary)' }}
      >
        <ArrowLeft size={16} />
        Back to Documents
      </Link>

      <div
        className="rounded-2xl p-8 border shadow-sm"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center mb-4"
          style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
        >
          <ChatCircleDots size={24} weight="fill" />
        </div>

        <h1 className="text-2xl font-bold mb-2" style={{ color: 'var(--text)' }}>
          Chat & Explanations
        </h1>

        {doc ? (
          <div
            className="p-4 rounded-xl my-4 text-sm font-mono border"
            style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            Active Document ID: <span className="font-bold text-primary">{doc}</span>
          </div>
        ) : (
          <p className="text-sm my-4" style={{ color: 'var(--text-muted)' }}>
            No document selected. Go to Documents to select a study document.
          </p>
        )}

        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Coming in Step 3 — Split-pane view with document reader on left, AI tutor on right, RAG-grounded responses, and clickable page citations.
        </p>
      </div>
    </div>
  )
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div>Loading chat...</div>}>
      <ChatContent />
    </Suspense>
  )
}

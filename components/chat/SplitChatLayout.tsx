'use client'

import { useState } from 'react'
import { DocumentViewer, type DocumentPageContent } from '@/components/chat/DocumentViewer'
import { ChatPanel } from '@/components/chat/ChatPanel'
import type { DocumentRow } from '@/app/actions/documents'
import { BookOpen, ChatCircle } from '@phosphor-icons/react'

interface SplitChatLayoutProps {
  document: DocumentRow
  pages: DocumentPageContent[]
}

export function SplitChatLayout({ document: doc, pages }: SplitChatLayoutProps) {
  const [targetPage, setTargetPage] = useState<number | null>(null)
  const [chatInitialInput, setChatInitialInput] = useState<string>('')
  const [mobileTab, setMobileTab] = useState<'viewer' | 'chat'>('chat')

  const handleCitationClick = (pageNumber: number) => {
    setTargetPage(pageNumber)
    // On mobile, switch to viewer tab to show the cited page
    setMobileTab('viewer')
  }

  const handleAskTutor = (question: string) => {
    setChatInitialInput(question)
    // On mobile, switch to chat tab
    setMobileTab('chat')
  }

  return (
    <div className="flex flex-col h-[calc(100vh-5.5rem)]">
      {/* Mobile Tab Switcher */}
      <div className="flex lg:hidden items-center p-1.5 mb-3 rounded-xl border bg-surface" style={{ borderColor: 'var(--border)' }}>
        <button
          onClick={() => setMobileTab('viewer')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${
            mobileTab === 'viewer' ? 'bg-primary text-white shadow-xs' : 'text-muted'
          }`}
          style={{
            backgroundColor: mobileTab === 'viewer' ? 'var(--primary)' : 'transparent',
            color: mobileTab === 'viewer' ? '#FFFFFF' : 'var(--text-muted)',
          }}
        >
          <BookOpen size={16} />
          <span>Document Viewer</span>
        </button>

        <button
          onClick={() => setMobileTab('chat')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all ${
            mobileTab === 'chat' ? 'bg-primary text-white shadow-xs' : 'text-muted'
          }`}
          style={{
            backgroundColor: mobileTab === 'chat' ? 'var(--primary)' : 'transparent',
            color: mobileTab === 'chat' ? '#FFFFFF' : 'var(--text-muted)',
          }}
        >
          <ChatCircle size={16} />
          <span>AI Tutor Chat</span>
        </button>
      </div>

      {/* Desktop 50/50 Split Screen Container */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 min-h-0">
        {/* Left: Original Document Viewer */}
        <div className={`h-full min-h-0 ${mobileTab === 'viewer' ? 'block' : 'hidden lg:block'}`}>
          <DocumentViewer
            document={doc}
            pages={pages}
            targetPage={targetPage}
            onAskTutor={handleAskTutor}
          />
        </div>

        {/* Right: AI Tutor Chat */}
        <div className={`h-full min-h-0 ${mobileTab === 'chat' ? 'block' : 'hidden lg:block'}`}>
          <ChatPanel
            documentId={doc.id}
            documentName={doc.name}
            onCitationClick={handleCitationClick}
            initialInput={chatInitialInput}
          />
        </div>
      </div>
    </div>
  )
}

'use client'

import { useState } from 'react'
import {
  Plus,
  PencilSimple,
  Trash,
  Check,
  X,
  ChatCircleText,
  Sparkle,
} from '@phosphor-icons/react'
import type { ChatConversation } from '@/lib/chat/conversations'

interface ConversationDrawerProps {
  isOpen: boolean
  conversations: ChatConversation[]
  activeConversationId: string | null
  isSummarizing: boolean
  hasMessages: boolean
  onClose: () => void
  onSelectConversation: (conversationId: string) => void
  onNewChat: () => void
  onRenameConversation: (conversationId: string, title: string) => Promise<void>
  onDeleteConversation: (conversationId: string) => Promise<void>
  onSummarizeConversation: () => Promise<void>
}

export function ConversationDrawer({
  isOpen,
  conversations,
  activeConversationId,
  isSummarizing,
  hasMessages,
  onClose,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  onSummarizeConversation,
}: ConversationDrawerProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  if (!isOpen) return null

  const startRename = (conv: ChatConversation) => {
    setEditingId(conv.id)
    setEditingTitle(conv.title)
  }

  const commitRename = async () => {
    if (!editingId) return
    const trimmed = editingTitle.trim()
    if (!trimmed) {
      setEditingId(null)
      return
    }
    setBusyId(editingId)
    try {
      await onRenameConversation(editingId, trimmed)
      setEditingId(null)
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (id: string) => {
    setBusyId(id)
    try {
      await onDeleteConversation(id)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div
      data-testid="conversations-drawer"
      className="border-b px-3.5 py-2.5 flex-shrink-0 transition-all"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <div className="flex items-center gap-2">
          <ChatCircleText size={16} weight="bold" style={{ color: 'var(--primary)' }} />
          <span className="text-xs font-bold" style={{ color: 'var(--text)' }}>
            Conversations ({conversations.length})
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="summarize-chat-btn"
            onClick={onSummarizeConversation}
            disabled={isSummarizing || !hasMessages}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-45 cursor-pointer"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
            title="Generate or refresh summary of this conversation"
          >
            <Sparkle size={12} weight="fill" style={{ color: 'var(--primary)' }} />
            <span>{isSummarizing ? 'Summarizing...' : 'Summarize'}</span>
          </button>

          <button
            type="button"
            data-testid="drawer-new-chat-btn"
            onClick={onNewChat}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-white shadow-2xs hover:brightness-105 transition-all cursor-pointer"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Plus size={12} weight="bold" />
            <span>New Chat</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close conversations drawer"
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
        {conversations.length === 0 ? (
          <p className="text-xs py-2 text-center" style={{ color: 'var(--text-muted)' }}>
            No saved conversations yet. Ask a question or click New Chat to start one!
          </p>
        ) : (
          conversations.map(conv => {
            const isActive = conv.id === activeConversationId
            const isEditing = editingId === conv.id
            const isBusy = busyId === conv.id

            return (
              <div
                key={conv.id}
                data-testid={`conversation-item-${conv.id}`}
                className="group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-xs transition-colors"
                style={{
                  backgroundColor: isActive ? 'var(--primary-soft)' : 'var(--surface)',
                  borderColor: isActive ? 'var(--primary)' : 'var(--border)',
                }}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <input
                      type="text"
                      data-testid="rename-chat-input"
                      value={editingTitle}
                      onChange={e => setEditingTitle(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') commitRename()
                        if (e.key === 'Escape') setEditingId(null)
                      }}
                      autoFocus
                      className="flex-1 min-w-0 px-2 py-0.5 rounded border text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-page)',
                        borderColor: 'var(--primary)',
                        color: 'var(--text)',
                      }}
                    />
                    <button
                      type="button"
                      data-testid="rename-chat-save-btn"
                      onClick={commitRename}
                      disabled={isBusy}
                      aria-label="Save conversation name"
                      className="p-1 rounded hover:bg-black/5 cursor-pointer"
                      style={{ color: 'var(--success)' }}
                    >
                      <Check size={13} weight="bold" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel rename"
                      className="p-1 rounded hover:bg-black/5 cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conv.id)}
                      className="flex-1 min-w-0 text-left truncate font-medium cursor-pointer"
                      style={{ color: isActive ? 'var(--primary-deep)' : 'var(--text)' }}
                      title={conv.title}
                    >
                      {conv.title}
                    </button>

                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <button
                        type="button"
                        data-testid={`rename-chat-btn-${conv.id}`}
                        onClick={() => startRename(conv)}
                        aria-label="Rename chat"
                        title="Rename chat"
                        className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <PencilSimple size={13} />
                      </button>
                      <button
                        type="button"
                        data-testid={`delete-chat-btn-${conv.id}`}
                        onClick={() => handleDelete(conv.id)}
                        disabled={isBusy}
                        aria-label="Delete chat"
                        title="Delete chat"
                        className="p-1 rounded hover:bg-red-500/10 cursor-pointer"
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash size={13} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}

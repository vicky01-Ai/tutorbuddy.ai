import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ChatPanel } from '@/components/chat/ChatPanel'
import {
  deriveConversationTitle,
  formatChatMessageRow,
  isMissingConversationSchemaError,
} from '@/lib/chat/conversations'

describe('Phase 3 – ChatGPT-Like Conversation Helpers & UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
  })

  it('derives clean conversation titles and normalizes feedback/citations', () => {
    expect(deriveConversationTitle('  # Explain **Binary Search** in Python \n')).toBe(
      'Explain Binary Search in Python'
    )
    expect(deriveConversationTitle('   ')).toBe('New Chat')

    const formatted = formatChatMessageRow({
      id: 'm-1',
      role: 'assistant',
      content: 'Sorting algorithms split arrays [p. 4].',
      citations: { pages: [4], matchType: 'full' },
      feedback: 'up',
    })
    expect(formatted.citations).toEqual([4])
    expect(formatted.matchType).toBe('full')
    expect(formatted.feedback).toBe('up')

    expect(isMissingConversationSchemaError({ code: 'PGRST205', message: 'Not in schema cache' })).toBe(true)
    expect(isMissingConversationSchemaError({ code: '42501', message: 'permission denied' })).toBe(false)
  })

  it('supports New Chat, Rename Chat, Delete Chat, Summarize, Copy, Feedback, and Regenerate in ChatPanel', async () => {
    const mockConversations = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        document_id: 'doc-123',
        title: 'Binary Trees Intro',
        summary: '',
        summarized_up_to: 0,
        message_count: 2,
        last_message_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ]

    const mockMessages = [
      {
        id: '22222222-2222-4222-8222-222222222221',
        role: 'user',
        content: 'What is a binary tree?',
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        role: 'assistant',
        content: 'A hierarchical tree with at most two children [p. 2].',
        citations: [2],
        matchType: 'full',
        feedback: null,
      },
    ]

    const writeTextMock = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText: writeTextMock } })

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString()
      const method = (init?.method || 'GET').toUpperCase()

      if (url.startsWith('/api/chat/conversations') && method === 'GET') {
        return {
          ok: true,
          json: async () => ({ conversations: mockConversations, schemaReady: true }),
        } as Response
      }
      if (url.startsWith('/api/chat/history')) {
        return {
          ok: true,
          json: async () => ({
            messages: mockMessages,
            conversation: mockConversations[0],
            schemaReady: true,
          }),
        } as Response
      }
      if (url.startsWith('/api/chat/conversations') && method === 'PATCH') {
        return {
          ok: true,
          json: async () => ({
            conversation: { ...mockConversations[0], title: 'Renamed Tree Session' },
            renamed: true,
          }),
        } as Response
      }
      if (url.startsWith('/api/chat/conversations') && method === 'POST') {
        return {
          ok: true,
          json: async () => ({
            conversation: {
              ...mockConversations[0],
              id: '33333333-3333-4333-8333-333333333333',
              title: 'New Chat',
              message_count: 0,
            },
          }),
        } as Response
      }
      if (url.startsWith('/api/chat/conversations') && method === 'DELETE') {
        return { ok: true, json: async () => ({ deleted: true }) } as Response
      }
      if (url.startsWith('/api/chat/summary')) {
        return {
          ok: true,
          json: async () => ({ summary: '- Covered binary tree nodes & two-child property.' }),
        } as Response
      }
      if (url.startsWith('/api/chat/feedback')) {
        return {
          ok: true,
          json: async () => ({ ok: true, feedback: 'up', persisted: true }),
        } as Response
      }
      if (url === '/api/chat') {
        const encoder = new TextEncoder()
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode('Regenerated binary tree answer [p. 2].'))
            controller.close()
          },
        })
        return new Response(stream, {
          status: 200,
          headers: { 'x-document-match': 'full' },
        })
      }

      return { ok: true, json: async () => ({}) } as Response
    })

    global.fetch = fetchMock as unknown as typeof fetch

    render(
      <ChatPanel
        documentId="doc-123"
        documentName="Algorithms.pdf"
        onCitationClick={vi.fn()}
      />
    )

    // Wait for persisted messages + action bar
    await waitFor(() => {
      expect(screen.getByTestId('copy-response-btn')).not.toBeNull()
    })

    // 1. Copy response
    fireEvent.click(screen.getByTestId('copy-response-btn'))
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        'A hierarchical tree with at most two children [p. 2].'
      )
    })

    // 2. Feedback button (Thumbs Up)
    fireEvent.click(screen.getByTestId('feedback-up-btn'))
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/chat/feedback',
        expect.objectContaining({ method: 'POST' })
      )
    })

    // 3. Open Conversations Drawer -> Summarize -> Rename -> Delete -> New Chat
    fireEvent.click(screen.getByTestId('toggle-conversations-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('conversations-drawer')).not.toBeNull()
    })

    fireEvent.click(screen.getByTestId('summarize-chat-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('conversation-summary-card').textContent).toContain(
        'Covered binary tree nodes'
      )
    })

    fireEvent.click(screen.getByTestId('rename-chat-btn-11111111-1111-4111-8111-111111111111'))
    const renameInput = screen.getByTestId('rename-chat-input')
    fireEvent.change(renameInput, { target: { value: 'Renamed Tree Session' } })
    fireEvent.click(screen.getByTestId('rename-chat-save-btn'))
    await waitFor(() => {
      expect(screen.getByText('Renamed Tree Session')).not.toBeNull()
    })

    // 4. Regenerate response
    fireEvent.click(screen.getByTestId('regenerate-btn'))
    await waitFor(() => {
      expect(screen.getByText(/Regenerated binary tree answer/i)).not.toBeNull()
    })

    // 5. New Chat + Delete conversation
    fireEvent.click(screen.getByTestId('new-chat-btn'))
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/chat/conversations',
        expect.objectContaining({ method: 'POST' })
      )
    })

    fireEvent.click(screen.getByTestId('toggle-conversations-btn'))
    await waitFor(() => {
      expect(screen.getByTestId('delete-chat-btn-11111111-1111-4111-8111-111111111111')).not.toBeNull()
    })
    fireEvent.click(screen.getByTestId('delete-chat-btn-11111111-1111-4111-8111-111111111111'))
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/chat/conversations',
        expect.objectContaining({ method: 'DELETE' })
      )
    })
  })

  it('shows Stop Generation button while streaming and aborts request cleanly when clicked', async () => {
    let abortSignalCaptured: AbortSignal | null | undefined

    global.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString()
      if (url.startsWith('/api/chat/conversations') && init?.method === 'POST') {
        return { ok: true, json: async () => ({ conversation: { id: 'local_1', title: 'New Chat' } }) } as Response
      }
      if (url.startsWith('/api/chat/conversations')) {
        return { ok: true, json: async () => ({ conversations: [] }) } as Response
      }
      if (url.startsWith('/api/chat/history')) {
        return { ok: true, json: async () => ({ messages: [] }) } as Response
      }
      if (url === '/api/chat') {
        abortSignalCaptured = init?.signal
        return await new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'))
          })
        })
      }
      return { ok: true, json: async () => ({}) } as Response
    }) as unknown as typeof fetch

    render(
      <ChatPanel
        documentId="doc-123"
        documentName="Algorithms.pdf"
        mode="document"
        onCitationClick={vi.fn()}
      />
    )

    const inputEl = screen.getByPlaceholderText(/Ask anything about this document/i)
    fireEvent.change(inputEl, { target: { value: 'Explain Dijkstra algorithm' } })
    fireEvent.keyDown(inputEl, { key: 'Enter' })

    await waitFor(() => {
      expect(screen.getByTestId('stop-generation-btn')).not.toBeNull()
    })

    fireEvent.click(screen.getByTestId('stop-generation-btn'))

    await waitFor(() => {
      expect(abortSignalCaptured?.aborted).toBe(true)
      expect(screen.queryByTestId('stop-generation-btn')).toBeNull()
    })
  })
})

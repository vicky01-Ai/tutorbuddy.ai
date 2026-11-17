import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ChatPanel } from '@/components/chat/ChatPanel'

describe('ChatPanel Component - Document-First Hybrid AI', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
  })

  it('renders hybrid welcome message on initial load when history is empty', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messages: [] }),
    } as Response)

    render(
      <ChatPanel
        documentId="doc-123"
        documentName="Module_1_DA&DV.pdf"
        onCitationClick={vi.fn()}
      />
    )

    await waitFor(() => {
      expect(screen.getByText(/Document-First Hybrid/i)).not.toBeNull()
    })
    expect(screen.getByPlaceholderText(/Ask anything about this document or topic/i)).not.toBeNull()
  })

  it('renders Case 1 message with "📄 Document se" badge, citation button, and Sources cited bar', async () => {
    const case1Messages = [
      {
        id: 'msg-1',
        role: 'assistant',
        content:
          'Data visualization transforms raw numbers into intuitive charts [p. 3]. It relies on Gestalt visual perception principles.\n\n### Aur asaan bhasha me\nSocho jaise speedometer ek gaadi ki speed ko number ke bajay needle se ek nazar me samjha deta hai.',
        citations: [3],
        matchType: 'full',
      },
    ]

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messages: case1Messages }),
    } as Response)

    render(
      <ChatPanel
        documentId="doc-123"
        documentName="Module_1_DA&DV.pdf"
        onCitationClick={vi.fn()}
      />
    )

    await waitFor(() => {
      expect(screen.getByTestId('badge-document')).not.toBeNull()
    })

    expect(screen.getByTestId('badge-document').textContent).toContain('📄 Document se')
    expect(screen.getByText('p. 3')).not.toBeNull()
    expect(screen.getByTestId('sources-cited-bar')).not.toBeNull()
    expect(screen.getByText('Page 3')).not.toBeNull()
  })

  it('renders Case 2 message with "📄+💡 Document + extra explanation" badge', async () => {
    const case2Messages = [
      {
        id: 'msg-2',
        role: 'assistant',
        content:
          'Data visualization best practices include choosing the right charts [p. 3].\n\n### Bahar ke gyaan se baaki jaankari:\nBlockchain analytics uses interactive directed acyclic graphs to visualize transaction ledgers.',
        citations: [3],
        matchType: 'partial',
      },
    ]

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messages: case2Messages }),
    } as Response)

    render(
      <ChatPanel
        documentId="doc-123"
        documentName="Module_1_DA&DV.pdf"
        onCitationClick={vi.fn()}
      />
    )

    await waitFor(() => {
      expect(screen.getByTestId('badge-partial')).not.toBeNull()
    })

    expect(screen.getByTestId('badge-partial').textContent).toContain('📄+💡 Document + extra explanation')
    expect(screen.getByTestId('sources-cited-bar')).not.toBeNull()
  })

  it('renders Case 3 message with "💡 General knowledge se" badge, shows disclosure and HIDES Sources cited bar', async () => {
    const case3Messages = [
      {
        id: 'msg-3',
        role: 'assistant',
        content:
          'Ye topic aapke document me nahi mila, isliye general knowledge se samjha raha hoon:\n\nBitcoin ek decentralized peer-to-peer cryptocurrency hai jo blockchain network par chalti hai.',
        citations: [],
        matchType: 'none',
      },
    ]

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messages: case3Messages }),
    } as Response)

    render(
      <ChatPanel
        documentId="doc-123"
        documentName="Module_1_DA&DV.pdf"
        onCitationClick={vi.fn()}
      />
    )

    await waitFor(() => {
      expect(screen.getByTestId('badge-general')).not.toBeNull()
    })

    expect(screen.getByTestId('badge-general').textContent).toContain('💡 General knowledge se')
    expect(
      screen.getByText(/Ye topic aapke document me nahi mila, isliye general knowledge se samjha raha hoon:/i)
    ).not.toBeNull()

    // Sources cited MUST NOT be visible for Case 3
    expect(screen.queryByTestId('sources-cited-bar')).toBeNull()
  })

  it('clicking "Save Note" on assistant message passes badge tag in payload', async () => {
    const case1Messages = [
      {
        id: 'msg-1',
        role: 'assistant',
        content: 'Data visualization transforms raw numbers into intuitive charts [p. 3].',
        citations: [3],
        matchType: 'full',
      },
    ]

    let savedPayload: Record<string, string> = {}

    global.fetch = vi.fn().mockImplementation((url, opts) => {
      if (typeof url === 'string' && url.includes('/api/chat/history')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ messages: case1Messages }),
        })
      }
      if (typeof url === 'string' && url.includes('/api/notes')) {
        savedPayload = JSON.parse(opts.body)
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true }),
        })
      }
      return Promise.reject(new Error('Unknown url'))
    })

    render(
      <ChatPanel
        documentId="doc-123"
        documentName="Module_1_DA&DV.pdf"
        onCitationClick={vi.fn()}
      />
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /save note/i })).not.toBeNull()
    })

    fireEvent.click(screen.getByRole('button', { name: /save note/i }))

    await waitFor(() => {
      expect(screen.getByText('Saved!')).not.toBeNull()
    })

    expect(savedPayload.content).toContain('[Badge: 📄 Document se]')
    expect(savedPayload.documentId).toBe('doc-123')
  })
})

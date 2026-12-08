import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { DocumentViewer } from '@/components/chat/DocumentViewer'
import { ChatPanel } from '@/components/chat/ChatPanel'
import { SplitChatLayout } from '@/components/chat/SplitChatLayout'
import { WorkspaceLayoutProvider } from '@/components/providers/WorkspaceLayoutProvider'
import { DocumentProvider } from '@/components/providers/DocumentProvider'
import type { DocumentRow } from '@/app/actions/documents'

vi.mock('next/navigation', () => ({
  usePathname: () => '/chat',
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const sampleDoc: DocumentRow = {
  id: 'doc-zoom-1',
  user_id: 'user-1',
  name: 'Zoom_Test.pdf',
  type: 'pdf',
  size: 2048,
  storage_path: 'docs/zoom.pdf',
  page_count: 3,
  studied_pages: [1],
  created_at: '2026-12-04T10:00:00Z',
  updated_at: '2026-12-04T10:00:00Z',
}

const samplePages = [
  { page_number: 1, content: 'Sample PDF text for Study Text zoom scaling check.' },
]

describe('Independent PDF & AI Chat Mouse / Keyboard / Touch Zoom', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    window.HTMLElement.prototype.scrollIntoView = vi.fn()

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/chat/history')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            messages: [
              {
                id: 'msg-1',
                role: 'assistant',
                content: 'Here is a table and code example [p. 1].\n\n| Col | Val |\n| --- | --- |\n| A | 10 |\n\n```js\nconst x = 1\n```',
                citations: [1],
                matchType: 'full',
              },
            ],
          }),
        })
      }
      if (url.includes('/api/highlights')) {
        return Promise.resolve({ ok: true, json: async () => ({ highlights: [] }) })
      }
      if (url.includes('/api/documents/track-page')) {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return Promise.resolve({ ok: true, json: async () => ({}) })
    }) as typeof fetch
  })

  it('PDF Viewer zooms via Ctrl+wheel (50%-300%), ignores plain wheel, resets on double-click, supports Study Text scaling & localStorage persistence', async () => {
    const { unmount } = render(<DocumentViewer document={sampleDoc} pages={samplePages} />)

    const host = screen.getByTestId('pdf-viewport-host')
    const zoomLabel = screen.getByTestId('pdf-zoom-reset')
    expect(zoomLabel.textContent).toBe('100%')

    // Plain wheel without Ctrl does NOT prevent default or change zoom
    const plainWheel = new WheelEvent('wheel', { deltaY: -120, ctrlKey: false, bubbles: true, cancelable: true })
    host.dispatchEvent(plainWheel)
    expect(plainWheel.defaultPrevented).toBe(false)
    expect(zoomLabel.textContent).toBe('100%')

    // Ctrl + wheel up zooms in by 10% and prevents browser zoom
    const zoomInWheel = new WheelEvent('wheel', {
      deltaY: -120,
      ctrlKey: true,
      clientX: 300,
      clientY: 300,
      bubbles: true,
      cancelable: true,
    })
    host.dispatchEvent(zoomInWheel)
    expect(zoomInWheel.defaultPrevented).toBe(true)

    await waitFor(() => {
      expect(zoomLabel.textContent).toBe('110%')
      expect(host.style.getPropertyValue('--pdf-live-ratio')).toBe('1.1')
    })

    // Wait for ~150ms debounce to commit to localStorage
    await waitFor(() => {
      expect(window.localStorage.getItem('pdfZoom')).toBe('110')
    }, { timeout: 600 })

    // Switch to Study Text mode and test button zoom limits (50%-300%) + double-click reset
    fireEvent.click(screen.getByTestId('view-mode-text-btn'))
    expect(screen.getByTestId('study-text-body').style.fontSize).toContain('--study-text-scale')

    // Double-click "110%" resets cleanly to 100%
    fireEvent.doubleClick(zoomLabel)
    await waitFor(() => {
      expect(zoomLabel.textContent).toBe('100%')
      expect(window.localStorage.getItem('pdfZoom')).toBe('100')
    })

    // Keyboard shortcuts when viewer focused: Ctrl + '+', Ctrl + '-', Ctrl + '0'
    const rootEl = host.closest('[tabindex="-1"]') as HTMLElement
    rootEl.focus()
    fireEvent.keyDown(window, { key: '+', ctrlKey: true })
    await waitFor(() => expect(zoomLabel.textContent).toBe('110%'))
    fireEvent.keyDown(window, { key: '-', ctrlKey: true })
    await waitFor(() => expect(zoomLabel.textContent).toBe('100%'))

    // Clamps cleanly at 50% minimum and 300% maximum
    for (let i = 0; i < 8; i++) fireEvent.click(screen.getByLabelText('Zoom out'))
    await waitFor(() => expect(zoomLabel.textContent).toBe('50%'))

    for (let i = 0; i < 30; i++) fireEvent.click(screen.getByLabelText('Zoom in'))
    await waitFor(() => {
      expect(zoomLabel.textContent).toBe('300%')
      expect(window.localStorage.getItem('pdfZoom')).toBe('300')
    })

    // Remount -> restores 300% from localStorage
    unmount()
    render(<DocumentViewer document={sampleDoc} pages={samplePages} />)
    await waitFor(() => {
      expect(screen.getByTestId('pdf-zoom-reset').textContent).toBe('300%')
    })
  })

  it('AI Chat zooms independently via Ctrl+wheel and A-/100%/A+ header controls (70%-200%) with --chat-scale and localStorage', async () => {
    const { unmount } = render(
      <ChatPanel
        documentId={sampleDoc.id}
        documentName={sampleDoc.name}
        onCitationClick={vi.fn()}
      />
    )

    await waitFor(() => {
      expect(screen.getByTestId('chat-message-content')).not.toBeNull()
    })

    const scrollArea = screen.getByTestId('chat-messages-scroll')
    const zoomLabel = screen.getByTestId('chat-zoom-reset')
    const msgContent = screen.getByTestId('chat-message-content')

    expect(zoomLabel.textContent).toBe('100%')
    expect(scrollArea.style.getPropertyValue('--chat-scale')).toBe('1')
    expect(msgContent.style.fontSize).toBe('calc(0.875rem * var(--chat-scale, 1))')

    // Ctrl + wheel over chat messages area zooms to 110%
    const wheelUp = new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true })
    scrollArea.dispatchEvent(wheelUp)
    expect(wheelUp.defaultPrevented).toBe(true)

    await waitFor(() => {
      expect(zoomLabel.textContent).toBe('110%')
      expect(scrollArea.style.getPropertyValue('--chat-scale')).toBe('1.1')
    })

    await waitFor(() => {
      expect(window.localStorage.getItem('chatZoom')).toBe('110')
    }, { timeout: 600 })

    // Plain wheel does NOT trigger zoom
    const wheelPlain = new WheelEvent('wheel', { deltaY: 100, ctrlKey: false, bubbles: true, cancelable: true })
    scrollArea.dispatchEvent(wheelPlain)
    expect(wheelPlain.defaultPrevented).toBe(false)
    expect(zoomLabel.textContent).toBe('110%')

    // Header A-, A+, double-click 100% controls & [70%, 200%] limits
    fireEvent.doubleClick(zoomLabel)
    await waitFor(() => expect(zoomLabel.textContent).toBe('100%'))

    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByTestId('chat-zoom-out-btn'))
    await waitFor(() => {
      expect(zoomLabel.textContent).toBe('70%')
      expect(scrollArea.style.getPropertyValue('--chat-scale')).toBe('0.7')
    })

    for (let i = 0; i < 20; i++) fireEvent.click(screen.getByTestId('chat-zoom-in-btn'))
    await waitFor(() => {
      expect(zoomLabel.textContent).toBe('200%')
      expect(scrollArea.style.getPropertyValue('--chat-scale')).toBe('2')
      expect(window.localStorage.getItem('chatZoom')).toBe('200')
    })

    // Suggestion chips & chat input remain fixed (outside scaled scroll area)
    const inputEl = screen.getByPlaceholderText(/Ask anything about this document or topic/i)
    expect(scrollArea.contains(inputEl)).toBe(false)

    // Remount -> restores 200% chatZoom
    unmount()
    render(
      <ChatPanel
        documentId={sampleDoc.id}
        documentName={sampleDoc.name}
        onCitationClick={vi.fn()}
      />
    )
    await waitFor(() => {
      expect(screen.getByTestId('chat-zoom-reset').textContent).toBe('200%')
    })
  })

  it('keeps PDF zoom and AI Chat zoom completely independent in SplitChatLayout', async () => {
    render(
      <DocumentProvider initialDocuments={[sampleDoc]}>
        <WorkspaceLayoutProvider>
          <SplitChatLayout document={sampleDoc} pages={samplePages} />
        </WorkspaceLayoutProvider>
      </DocumentProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('chat-zoom-reset')).not.toBeNull()
      expect(screen.getByTestId('pdf-zoom-reset')).not.toBeNull()
    })

    fireEvent.click(screen.getByLabelText('Zoom in'))
    fireEvent.click(screen.getByLabelText('Zoom in'))
    fireEvent.click(screen.getByTestId('chat-zoom-out-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('pdf-zoom-reset').textContent).toBe('120%')
      expect(screen.getByTestId('chat-zoom-reset').textContent).toBe('90%')
    })
    expect(window.localStorage.getItem('pdfZoom')).toBe('120')
    expect(window.localStorage.getItem('chatZoom')).toBe('90')
  })
})

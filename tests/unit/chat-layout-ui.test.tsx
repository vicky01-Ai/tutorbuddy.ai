import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ChatPanel } from '@/components/chat/ChatPanel'
import { SplitChatLayout } from '@/components/chat/SplitChatLayout'
import { WorkspaceLayoutProvider } from '@/components/providers/WorkspaceLayoutProvider'
import { DocumentProvider } from '@/components/providers/DocumentProvider'
import { Sidebar } from '@/components/layout/Sidebar'
import { TopBar } from '@/components/layout/TopBar'
import { AppShell } from '@/components/layout/AppShell'
import type { DocumentRow } from '@/app/actions/documents'

const mockUsePathname = vi.fn(() => '/chat')

vi.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@/components/providers/ThemeProvider', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}))

vi.mock('@/app/actions/documents', () => ({
  getDocumentDownloadUrl: vi.fn().mockResolvedValue({ url: 'https://example.com/doc.pdf' }),
}))

vi.mock('@/app/actions/auth', () => ({
  logout: vi.fn(),
}))

const sampleDoc: DocumentRow = {
  id: 'doc-ui-1',
  user_id: 'user-1',
  name: 'Data_Visualization.pdf',
  type: 'pdf',
  size: 2048,
  storage_path: 'docs/doc-ui-1.pdf',
  page_count: 3,
  studied_pages: [1],
  created_at: '2026-12-04T10:00:00Z',
  updated_at: '2026-12-04T10:00:00Z',
}

const samplePages = [
  { page_number: 1, content: 'Page 1 content about charts.' },
  { page_number: 2, content: 'Page 2 content about visual encoding.' },
]

describe('Chat Workspace UI Controls, Compact Layout & Resizable Split Panels', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    mockUsePathname.mockReturnValue('/chat')
    window.HTMLElement.prototype.scrollIntoView = vi.fn()

    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/chat/history')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            messages: [
              {
                id: 'msg-history-1',
                role: 'assistant',
                content: 'Preserved explanation from your document [p. 1].',
                citations: [1],
                matchType: 'full',
              },
            ],
          }),
        })
      }
      if (url.includes('/api/highlights')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ highlights: [] }),
        })
      }
      if (url.includes('/api/documents/track-page')) {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return Promise.resolve({ ok: true, json: async () => ({}) })
    }) as typeof fetch
  })

  it('collapses and expands left sidebar with hamburger button, uses slimmer TopBar (48px), and persists state in localStorage', async () => {
    const { unmount } = render(
      <DocumentProvider initialDocuments={[sampleDoc]}>
        <WorkspaceLayoutProvider>
          <Sidebar />
          <TopBar userDisplayName="Vicky" streak={2} xp={150} />
          <AppShell>
            <div>Workspace Content</div>
          </AppShell>
        </WorkspaceLayoutProvider>
      </DocumentProvider>
    )

    const sidebar = document.querySelector('aside')!
    const topBar = document.querySelector('header')!
    const main = document.querySelector('main')!
    const toggleBtn = screen.getByTestId('sidebar-collapse-toggle')

    expect(sidebar.getAttribute('data-collapsed')).toBe('false')
    expect(topBar.className).toContain('h-12')
    expect(topBar.className).toContain('lg:left-64')
    expect(main.className).toContain('h-[100dvh]')
    expect(main.className).toContain('overflow-hidden')
    expect(main.className).toContain('lg:pl-64')

    // Collapse sidebar
    fireEvent.click(toggleBtn)
    expect(sidebar.getAttribute('data-collapsed')).toBe('true')
    expect(sidebar.className).toContain('lg:w-20')
    expect(topBar.className).toContain('lg:left-20')
    expect(main.className).toContain('lg:pl-20')
    expect(window.localStorage.getItem('tutorbuddy_sidebar_collapsed')).toBe('true')

    // Remount -> restored
    unmount()
    render(
      <DocumentProvider initialDocuments={[sampleDoc]}>
        <WorkspaceLayoutProvider>
          <Sidebar />
          <TopBar userDisplayName="Vicky" streak={2} xp={150} />
          <AppShell>
            <div>Workspace Content</div>
          </AppShell>
        </WorkspaceLayoutProvider>
      </DocumentProvider>
    )

    await waitFor(() => {
      expect(document.querySelector('aside')?.getAttribute('data-collapsed')).toBe('true')
    })

    fireEvent.click(screen.getByTestId('sidebar-collapse-toggle'))
    expect(document.querySelector('aside')?.getAttribute('data-collapsed')).toBe('false')
    expect(window.localStorage.getItem('tutorbuddy_sidebar_collapsed')).toBe('false')
  })

  it('moves icon-only Split/Full toggle into compact Chat header (no extra top row) & keeps compact PDF header', async () => {
    render(
      <DocumentProvider initialDocuments={[sampleDoc]}>
        <WorkspaceLayoutProvider>
          <Sidebar />
          <TopBar userDisplayName="Vicky" streak={2} xp={150} />
          <SplitChatLayout document={sampleDoc} pages={samplePages} />
        </WorkspaceLayoutProvider>
      </DocumentProvider>
    )

    await waitFor(() => {
      expect(screen.getByText(/Preserved explanation from your document/i)).not.toBeNull()
    })

    // No wasted top bar above panels
    expect(screen.queryByTestId('chat-layout-controls')).toBeNull()

    // No hamburger in Chat header
    expect(screen.queryByTestId('chat-panel-hamburger')).toBeNull()

    // Compact headers (~44px / h-11)
    const chatHeader = screen.getByTestId('chat-panel-header')
    const pdfHeader = screen.getByTestId('pdf-panel-header')
    expect(chatHeader.className).toContain('sm:h-11')
    expect(pdfHeader.className).toContain('sm:h-11')

    // Split / Full Mode icon buttons live inside the Chat header
    const splitBtn = screen.getByTestId('mode-split-btn')
    const fullBtn = screen.getByTestId('mode-full-btn')
    expect(chatHeader.contains(splitBtn)).toBe(true)
    expect(chatHeader.contains(fullBtn)).toBe(true)
    expect(splitBtn.textContent).toBe('')
    expect(fullBtn.textContent).toBe('')
    expect(splitBtn.getAttribute('title')).toBe('Split Mode')
    expect(splitBtn.getAttribute('aria-label')).toBe('Split Mode')
    expect(fullBtn.getAttribute('title')).toBe('Full Mode')
    expect(fullBtn.getAttribute('aria-label')).toBe('Full Mode')
    expect(splitBtn.style.backgroundColor).toBe('var(--primary)')

    // Original PDF / Study Text icon buttons live inside PDF header
    const pdfViewBtn = screen.getByTestId('view-mode-pdf-btn')
    const textViewBtn = screen.getByTestId('view-mode-text-btn')
    expect(pdfHeader.contains(pdfViewBtn)).toBe(true)
    expect(pdfHeader.contains(textViewBtn)).toBe(true)
    expect(pdfViewBtn.textContent).toBe('')
    expect(textViewBtn.textContent).toBe('')
    expect(pdfViewBtn.getAttribute('title')).toBe('Original PDF')
    expect(textViewBtn.getAttribute('title')).toBe('Study Text')
    expect(pdfViewBtn.style.backgroundColor).toBe('var(--primary)')

    fireEvent.click(textViewBtn)
    expect(textViewBtn.style.backgroundColor).toBe('var(--primary)')
  })

  it('supports resizing split panels via pointer drag (clamped 25%-75%), double-click reset, keyboard arrows, and localStorage persistence', async () => {
    const { unmount } = render(
      <DocumentProvider initialDocuments={[sampleDoc]}>
        <WorkspaceLayoutProvider>
          <Sidebar />
          <TopBar userDisplayName="Vicky" streak={2} xp={150} />
          <SplitChatLayout document={sampleDoc} pages={samplePages} />
        </WorkspaceLayoutProvider>
      </DocumentProvider>
    )

    await waitFor(() => {
      expect(screen.getByText(/Preserved explanation from your document/i)).not.toBeNull()
    })

    const layoutRoot = screen.getByTestId('split-chat-layout')
    const handle = screen.getByTestId('split-drag-handle')
    const grip = screen.getByTestId('split-drag-grip')
    const pdfPane = screen.getByTestId('pdf-viewer-pane')
    const chatPane = screen.getByTestId('ai-chat-pane')
    const flexContainer = handle.parentElement as HTMLElement

    // Default split: 55% PDF / 45% chat
    expect(layoutRoot.getAttribute('data-split-percent')).toBe('55')
    expect(handle.getAttribute('role')).toBe('separator')
    expect(handle.getAttribute('aria-label')).toBe('Drag to resize panels')
    expect(handle.getAttribute('aria-valuemin')).toBe('25')
    expect(handle.getAttribute('aria-valuemax')).toBe('75')
    expect(handle.getAttribute('aria-valuenow')).toBe('55')
    expect(handle.className).toContain('w-[14px]')
    expect(handle.className).toContain('cursor-col-resize')
    expect(grip.className).toContain('w-1 h-11 rounded-full')

    // Hover turns grip blue
    fireEvent.mouseEnter(handle)
    expect(grip.style.backgroundColor).toBe('var(--primary)')
    fireEvent.mouseLeave(handle)
    expect(grip.style.backgroundColor).toBe('var(--border)')

    // Mock flex container geometry (1000px wide starting at left: 0)
    flexContainer.getBoundingClientRect = () =>
      ({ left: 0, width: 1000, top: 0, right: 1000, bottom: 800, height: 800, x: 0, y: 0, toJSON: () => {} }) as DOMRect

    // Drag to 65% via rAF + CSS variable --left-width (NOT committing localStorage yet!)
    fireEvent.pointerDown(handle, { pointerId: 1, clientX: 550, pointerType: 'mouse', button: 0 })
    expect(pdfPane.style.pointerEvents).toBe('none')
    expect(chatPane.style.pointerEvents).toBe('none')
    expect(pdfPane.style.userSelect).toBe('none')

    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 650 })
    await waitFor(() => {
      expect(layoutRoot.getAttribute('data-split-percent')).toBe('65')
    })
    expect(flexContainer.style.getPropertyValue('--left-width')).toBe('65%')
    // Not persisted to localStorage until pointerup
    expect(window.localStorage.getItem('tutorbuddy_split_ratio')).toBeNull()

    // Drag beyond max (e.g. 900px = 90%) -> clamps cleanly at 75%
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 900 })
    await waitFor(() => {
      expect(layoutRoot.getAttribute('data-split-percent')).toBe('75')
    })

    // Drag below min (e.g. 100px = 10%) -> clamps cleanly at 25%
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 100 })
    await waitFor(() => {
      expect(layoutRoot.getAttribute('data-split-percent')).toBe('25')
    })

    // Release at 62% -> commits to React state and localStorage ONLY on pointerup
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 620 })
    await waitFor(() => {
      expect(layoutRoot.getAttribute('data-split-percent')).toBe('62')
    })
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 620 })
    expect(window.localStorage.getItem('tutorbuddy_split_ratio')).toBe('62')
    expect(pdfPane.style.pointerEvents).toBe('')

    // Keyboard resize: ArrowLeft -2% -> 60%, ArrowRight +2% -> 62%
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    expect(layoutRoot.getAttribute('data-split-percent')).toBe('60')
    expect(window.localStorage.getItem('tutorbuddy_split_ratio')).toBe('60')

    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(layoutRoot.getAttribute('data-split-percent')).toBe('62')

    // Remount -> restores saved 62% ratio from localStorage
    unmount()
    render(
      <DocumentProvider initialDocuments={[sampleDoc]}>
        <WorkspaceLayoutProvider>
          <Sidebar />
          <TopBar userDisplayName="Vicky" streak={2} xp={150} />
          <SplitChatLayout document={sampleDoc} pages={samplePages} />
        </WorkspaceLayoutProvider>
      </DocumentProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('split-chat-layout').getAttribute('data-split-percent')).toBe('62')
    })

    // Double-click resets cleanly to 55% default
    const handleReloaded = screen.getByTestId('split-drag-handle')
    fireEvent.doubleClick(handleReloaded)
    expect(screen.getByTestId('split-chat-layout').getAttribute('data-split-percent')).toBe('55')
    expect(window.localStorage.getItem('tutorbuddy_split_ratio')).toBe('55')

    // Full Mode hides drag handle; exiting Full Mode restores Split Mode with handle visible
    fireEvent.click(screen.getByTestId('mode-full-btn'))
    expect(screen.queryByTestId('split-drag-handle')).toBeNull()
    fireEvent.click(screen.getByTestId('chat-header-mode-toggle'))
    expect(screen.getByTestId('split-drag-handle')).not.toBeNull()
  })

  it('ChatPanel renders cleanly standalone when collapsed/layout props are omitted', async () => {
    render(
      <ChatPanel
        documentId={sampleDoc.id}
        documentName={sampleDoc.name}
        onCitationClick={vi.fn()}
      />
    )
    await waitFor(() => {
      expect(screen.getByText(/Preserved explanation from your document/i)).not.toBeNull()
    })
    expect(screen.queryByTestId('chat-panel-hamburger')).toBeNull()
  })
})

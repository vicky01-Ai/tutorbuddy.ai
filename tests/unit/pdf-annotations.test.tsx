import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import {
  encodePdfNoteContent,
  parseNoteContent,
  normalizeSelectionRects,
  copyTextWithFallback,
  findMatchingHighlights,
} from '@/lib/notes/annotation-format'
import { PdfContextMenu } from '@/components/chat/PdfContextMenu'
import { AddPdfNoteModal } from '@/components/chat/AddPdfNoteModal'
import { DocumentViewer } from '@/components/chat/DocumentViewer'
import { NotesManager } from '@/components/notes/NotesManager'
import type { DocumentRow } from '@/app/actions/documents'
import type { NoteRecord } from '@/lib/schemas/note'
import type { HighlightRecord } from '@/lib/notes/annotation-format'

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

const sampleDoc: DocumentRow = {
  id: 'doc-uuid-1111',
  user_id: 'user-1',
  name: 'Module_1_DA&DV.pdf',
  type: 'pdf',
  size: 4096,
  storage_path: 'docs/module1.pdf',
  page_count: 10,
  studied_pages: [1, 7],
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}

const sampleDoc2: DocumentRow = {
  id: 'doc-uuid-2222',
  user_id: 'user-1',
  name: 'Module_5_Tableau.pdf',
  type: 'pdf',
  size: 5120,
  storage_path: 'docs/module5.pdf',
  page_count: 12,
  studied_pages: [1],
  created_at: '2026-12-02T10:00:00Z',
  updated_at: '2026-12-02T10:00:00Z',
}

const samplePages = [
  { page_number: 1, content: 'Page 1 introduction text.' },
  { page_number: 2, content: 'Page 2 content.' },
  { page_number: 7, content: 'Page 7 core visualization theory and Tufte principles.' },
]

describe('PDF Annotation Helpers', () => {
  it('encodes and parses PDF selection quotes + personal notes while keeping legacy/badge notes intact', () => {
    const encoded = encodePdfNoteContent(
      'Visualization reduces mental effort.',
      'Important exam formula here.'
    )
    const parsed = parseNoteContent(encoded)

    expect(parsed.isPdfAnnotation).toBe(true)
    expect(parsed.selectedText).toBe('Visualization reduces mental effort.')
    expect(parsed.personalNote).toBe('Important exam formula here.')

    const badgeNote = parseNoteContent('[Badge: 📄 Document se]\n\nPandas reshapes data [p. 5].')
    expect(badgeNote.isPdfAnnotation).toBe(false)
    expect(badgeNote.badgeText).toBe('📄 Document se')
    expect(badgeNote.personalNote).toBe('Pandas reshapes data [p. 5].')
  })

  it('normalizes client rects into [0..1] page coordinates and merges adjacent spans on same line', () => {
    const container = { left: 100, top: 200, width: 500, height: 1000 }
    const spans = [
      { left: 150, top: 300, width: 80, height: 20 },
      { left: 232, top: 301, width: 90, height: 20 },
      { left: 150, top: 340, width: 120, height: 20 },
    ]
    const rects = normalizeSelectionRects(spans, container)
    expect(rects).toHaveLength(2)
    expect(rects[0].x).toBeCloseTo(0.1, 3)
    expect(rects[0].width).toBeCloseTo((322 - 150) / 500, 3)
    expect(rects[1].y).toBeCloseTo(0.14, 3)
  })

  it('copies text using Clipboard API and gracefully falls back if permission fails', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    expect(await copyTextWithFallback('Line 1\nLine 2')).toBe(true)
    expect(writeText).toHaveBeenCalledWith('Line 1\nLine 2')

    // Clipboard permission denied fallback
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')) },
    })
    document.execCommand = vi.fn().mockReturnValue(true)
    expect(await copyTextWithFallback('Fallback text')).toBe(true)
    expect(document.execCommand).toHaveBeenCalledWith('copy')
  })
})

describe('PdfContextMenu & AddPdfNoteModal UI', () => {
  it('renders Highlight (with 6 colours), Add to Notes, and Copy Text options', () => {
    const onSelectColor = vi.fn()
    const onAddToNotes = vi.fn()
    const onCopyText = vi.fn()

    render(
      <PdfContextMenu
        position={{ x: 180, y: 220 }}
        onSelectColor={onSelectColor}
        onAddToNotes={onAddToNotes}
        onCopyText={onCopyText}
        onClose={vi.fn()}
      />
    )

    expect(screen.getByTestId('ctx-menu-highlight')).not.toBeNull()
    expect(screen.getByTestId('ctx-menu-add-note')).not.toBeNull()
    expect(screen.getByTestId('ctx-menu-copy-text')).not.toBeNull()

    // Open Highlight colour submenu -> all 6 circular colours appear
    fireEvent.click(screen.getByTestId('ctx-menu-highlight'))
    for (const color of ['yellow', 'green', 'blue', 'pink', 'purple', 'orange']) {
      expect(screen.getByTestId(`highlight-color-${color}`)).not.toBeNull()
    }

    fireEvent.click(screen.getByTestId('highlight-color-purple'))
    expect(onSelectColor).toHaveBeenCalledWith('purple')

    fireEvent.click(screen.getByTestId('ctx-menu-add-note'))
    expect(onAddToNotes).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('ctx-menu-copy-text'))
    expect(onCopyText).toHaveBeenCalledTimes(1)
  })

  it('AddPdfNoteModal renders document metadata, selected text, textarea, Save and Cancel', () => {
    const onSave = vi.fn()
    render(
      <AddPdfNoteModal
        isOpen={true}
        documentName="Module_1_DA&DV.pdf"
        pageNumber={7}
        selectedText="Tufte data-ink ratio"
        isSaving={false}
        error={null}
        onSave={onSave}
        onCancel={vi.fn()}
      />
    )

    expect(screen.getByText('Module_1_DA&DV.pdf')).not.toBeNull()
    expect(screen.getByText('Page 7')).not.toBeNull()
    expect(screen.getByTestId('add-note-selected-preview').textContent).toContain('Tufte data-ink ratio')

    const textarea = screen.getByTestId('add-note-textarea')
    fireEvent.change(textarea, { target: { value: 'Maximize data-ink by removing chart junk.' } })
    fireEvent.click(screen.getByTestId('add-note-save-btn'))

    expect(onSave).toHaveBeenCalledWith({
      additionalNote: 'Maximize data-ink by removing chart junk.',
      color: 'blue',
    })
  })
})

describe('DocumentViewer Deep-Linking & Keyboard Shortcuts', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/highlights')) {
        return Promise.resolve({ ok: true, json: async () => ({ highlights: [] }) })
      }
      if (url.includes('/api/documents/track-page')) {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      if (url.includes('/api/notes')) {
        return Promise.resolve({ ok: true, json: async () => ({ success: true }) })
      }
      return Promise.resolve({ ok: true, json: async () => ({}) })
    }) as typeof fetch
  })

  it('navigates immediately to initialPage when opened from Personal Notes & Highlights', async () => {
    render(<DocumentViewer document={sampleDoc} pages={samplePages} initialPage={7} />)

    await waitFor(() => {
      expect(screen.getAllByText('Page 7 of 10').length).toBeGreaterThan(0)
    })
  })

  it('does NOT intercept Ctrl+C inside input or textarea controls outside PDF selection', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })

    render(
      <div>
        <input data-testid="external-chat-input" defaultValue="Hello chat" />
        <DocumentViewer document={sampleDoc} pages={samplePages} />
      </div>
    )

    const chatInput = screen.getByTestId('external-chat-input')
    chatInput.focus()

    fireEvent.keyDown(window, { key: 'c', ctrlKey: true })
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.queryByTestId('pdf-viewer-toast')).toBeNull()
  })
})

describe('NotesManager Highlights & Personal Notes Integration', () => {
  const highlights: HighlightRecord[] = [
    {
      id: 'hl-1',
      document_id: sampleDoc.id,
      page_number: 7,
      text: 'Gestalt principles govern pre-attentive visual processing.',
      color: 'green',
      rects: [{ x: 0.1, y: 0.2, width: 0.5, height: 0.03 }],
      created_at: '2026-12-04T12:00:00Z',
      document_name: sampleDoc.name,
      document_type: 'pdf',
    },
  ]

  const notes: NoteRecord[] = [
    {
      id: 'note-1',
      document_id: sampleDoc2.id,
      user_id: 'user-1',
      content: encodePdfNoteContent('Row-level IF THEN ELSE calculation', 'Use for Tableau profit KPI.'),
      color: 'blue',
      source_page: 4,
      created_at: '2026-12-04T12:30:00Z',
      updated_at: '2026-12-04T12:30:00Z',
      document_name: sampleDoc2.name,
      document_type: 'pdf',
    },
  ]

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('organizes Highlights & Personal Notes sections, links to exact PDF pages, and filters by document', () => {
    render(
      <NotesManager
        documents={[sampleDoc, sampleDoc2]}
        initialNotes={notes}
        initialHighlights={highlights}
      />
    )

    expect(screen.getByTestId('highlights-section')).not.toBeNull()
    expect(screen.getByTestId('personal-notes-section')).not.toBeNull()
    expect(screen.getByText(/Gestalt principles govern pre-attentive visual processing/i)).not.toBeNull()
    expect(screen.getByText(/Row-level IF THEN ELSE calculation/i)).not.toBeNull()
    expect(screen.getByText(/Use for Tableau profit KPI/i)).not.toBeNull()

    // Exact page deep links (/chat?doc=...&page=...)
    const links = Array.from(document.querySelectorAll('a'))
    expect(links.some(a => a.getAttribute('href') === `/chat?doc=${sampleDoc.id}&page=7`)).toBe(true)
    expect(links.some(a => a.getAttribute('href') === `/chat?doc=${sampleDoc2.id}&page=4`)).toBe(true)

    // Filter by Document 1 -> hides Document 2's personal note, keeps Document 1 highlight
    fireEvent.change(screen.getByLabelText('Filter by document'), { target: { value: sampleDoc.id } })
    expect(screen.getByText(/Gestalt principles/i)).not.toBeNull()
    expect(screen.queryByText(/Use for Tableau profit KPI/i)).toBeNull()

    // Switch back to All Documents & toggle Highlights vs Personal Notes tabs
    fireEvent.change(screen.getByLabelText('Filter by document'), { target: { value: 'all' } })
    fireEvent.click(screen.getByTestId('notes-tab-highlights'))
    expect(screen.getByTestId('highlights-section')).not.toBeNull()
    expect(screen.queryByTestId('personal-notes-section')).toBeNull()

    fireEvent.click(screen.getByTestId('notes-tab-notes'))
    expect(screen.getByTestId('personal-notes-section')).not.toBeNull()
    expect(screen.queryByTestId('highlights-section')).toBeNull()
  })

  it('preserves original PDF selected text reference when editing a Personal Note', async () => {
    let patchedBody: Record<string, string> = {}
    global.fetch = vi.fn().mockImplementation((_url, opts) => {
      patchedBody = JSON.parse(opts.body)
      return Promise.resolve({
        ok: true,
        json: async () => ({
          success: true,
          note: {
            ...notes[0],
            content: patchedBody.content,
          },
        }),
      })
    }) as typeof fetch

    render(
      <NotesManager
        documents={[sampleDoc, sampleDoc2]}
        initialNotes={notes}
        initialHighlights={highlights}
      />
    )

    const editBtn = screen.getByTitle('Edit note')
    fireEvent.click(editBtn)

    const editor = screen.getByDisplayValue('Use for Tableau profit KPI.')
    fireEvent.change(editor, { target: { value: 'Updated KPI formula reminder!' } })
    fireEvent.click(screen.getByText('Save Changes'))

    await waitFor(() => {
      expect(screen.getByText('Updated KPI formula reminder!')).not.toBeNull()
    })

    expect(patchedBody.content).toContain('[PDF Selection]: Row-level IF THEN ELSE calculation')
    expect(patchedBody.content).toContain('Updated KPI formula reminder!')
  })
})

describe('Unhighlight / Remove Highlight & Change Highlight Color', () => {
  const pageHighlights: HighlightRecord[] = [
    {
      id: 'hl-p1-a',
      document_id: sampleDoc.id,
      page_number: 1,
      text: 'First highlight sentence',
      color: 'yellow',
      rects: [{ x: 0.1, y: 0.1, width: 0.4, height: 0.03 }],
      created_at: '2026-12-04T10:00:00Z',
    },
    {
      id: 'hl-p1-b',
      document_id: sampleDoc.id,
      page_number: 1,
      text: 'Second highlight sentence',
      color: 'green',
      rects: [{ x: 0.1, y: 0.16, width: 0.4, height: 0.03 }],
      created_at: '2026-12-04T10:05:00Z',
    },
    {
      id: 'hl-p1-c',
      document_id: sampleDoc.id,
      page_number: 1,
      text: 'Unrelated third highlight',
      color: 'pink',
      rects: [{ x: 0.1, y: 0.5, width: 0.4, height: 0.03 }],
      created_at: '2026-12-04T10:10:00Z',
    },
  ]

  it('findMatchingHighlights matches single point or multiple overlapping highlights without touching unrelated highlights', () => {
    // 1. Single highlight clicked at point inside hl-p1-b
    const singleHit = findMatchingHighlights(pageHighlights, { point: { x: 0.2, y: 0.175 } })
    expect(singleHit.map(h => h.id)).toEqual(['hl-p1-b'])

    // 2. Selection spanning across hl-p1-a and hl-p1-b leaves hl-p1-c untouched
    const multiHit = findMatchingHighlights(pageHighlights, {
      rects: [
        { x: 0.1, y: 0.1, width: 0.35, height: 0.03 },
        { x: 0.1, y: 0.16, width: 0.35, height: 0.03 },
      ],
    })
    expect(multiHit.map(h => h.id)).toEqual(['hl-p1-a', 'hl-p1-b'])
  })

  it('renders 4-option contextual menu when right-clicking existing highlights (Change Highlight Color, Remove Highlight with Trash & tooltip, Add to Notes, Copy Text)', () => {
    const onChangeColor = vi.fn()
    const onRemove = vi.fn()
    const onAddToNotes = vi.fn()
    const onCopy = vi.fn()

    render(
      <PdfContextMenu
        position={{ x: 200, y: 240 }}
        matchedHighlights={[pageHighlights[0], pageHighlights[1]]}
        onSelectColor={vi.fn()}
        onChangeHighlightColor={onChangeColor}
        onRemoveHighlights={onRemove}
        onAddToNotes={onAddToNotes}
        onCopyText={onCopy}
        onClose={vi.fn()}
      />
    )

    expect(screen.getByTestId('ctx-menu-change-color')).not.toBeNull()
    const removeBtn = screen.getByTestId('ctx-menu-remove-highlight')
    expect(removeBtn.getAttribute('title')).toBe('Remove Highlight')
    expect(removeBtn.textContent).toContain('Remove Highlight')
    expect(removeBtn.querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('ctx-menu-add-note')).not.toBeNull()
    expect(screen.getByTestId('ctx-menu-copy-text')).not.toBeNull()

    // Change highlight color across 6 colours -> updates matched IDs without creating duplicate
    fireEvent.click(screen.getByTestId('ctx-menu-change-color'))
    for (const color of ['yellow', 'green', 'blue', 'pink', 'purple', 'orange']) {
      expect(screen.getByTestId(`highlight-color-${color}`)).not.toBeNull()
    }
    fireEvent.click(screen.getByTestId('highlight-color-orange'))
    expect(onChangeColor).toHaveBeenCalledWith(['hl-p1-a', 'hl-p1-b'], 'orange')

    // Click Remove Highlight -> removes exact matched IDs
    fireEvent.click(removeBtn)
    expect(onRemove).toHaveBeenCalledWith(['hl-p1-a', 'hl-p1-b'])
  })

  it('removes ONLY clicked highlight ID, preserves other highlights & notes, shows confirmation toast, and stays removed on reopen', async () => {
    let dbHighlights: HighlightRecord[] = [
      ...pageHighlights,
      {
        id: 'hl-p2-a',
        document_id: sampleDoc.id,
        page_number: 2,
        text: 'Page 2 highlight remains',
        color: 'blue',
        rects: [{ x: 0.1, y: 0.2, width: 0.3, height: 0.03 }],
        created_at: '2026-12-04T10:15:00Z',
      },
    ]

    const deletedUrls: string[] = []
    global.fetch = vi.fn().mockImplementation((url: string, opts?: RequestInit) => {
      if (url.includes('/api/highlights') && (!opts?.method || opts.method === 'GET')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ highlights: dbHighlights }),
        })
      }
      if (url.includes('/api/highlights') && opts?.method === 'DELETE') {
        deletedUrls.push(url)
        const parsedUrl = new URL(url, 'http://localhost')
        const singleId = parsedUrl.searchParams.get('id')
        if (singleId) {
          dbHighlights = dbHighlights.filter(h => h.id !== singleId)
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, deletedIds: singleId ? [singleId] : [] }),
        })
      }
      if (url.includes('/api/documents/track-page')) {
        return Promise.resolve({ ok: true, json: async () => ({}) })
      }
      return Promise.resolve({ ok: true, json: async () => ({}) })
    }) as typeof fetch

    const { unmount } = render(<DocumentViewer document={sampleDoc} pages={samplePages} initialPage={1} />)

    // Switch to Study Text view so individual highlight chips on Page 1 are visible and interactive
    fireEvent.click(screen.getByRole('button', { name: /study text/i }))

    await waitFor(() => {
      expect(screen.getByText(/First highlight sentence/i)).not.toBeNull()
      expect(screen.getByText(/Second highlight sentence/i)).not.toBeNull()
    })

    // Remove ONLY the first highlight
    const removeButtons = screen.getAllByTitle('Remove highlight')
    expect(removeButtons).toHaveLength(3)
    fireEvent.click(removeButtons[0])

    await waitFor(() => {
      expect(screen.getByTestId('pdf-viewer-toast').textContent).toContain('Highlight removed successfully!')
    })

    // Exact ID deleted in DB; second & third highlights on Page 1 stayed intact
    expect(deletedUrls).toEqual(['/api/highlights?id=hl-p1-a'])
    expect(screen.queryByText(/First highlight sentence/i)).toBeNull()
    expect(screen.getByText(/Second highlight sentence/i)).not.toBeNull()
    expect(screen.getByText(/Unrelated third highlight/i)).not.toBeNull()

    // Navigate to Page 2 -> Page 2 highlight unaffected
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    await waitFor(() => {
      expect(screen.getByText(/Page 2 highlight remains/i)).not.toBeNull()
    })

    // Reopen / remount DocumentViewer -> removed highlight does NOT reappear
    unmount()
    render(<DocumentViewer document={sampleDoc} pages={samplePages} initialPage={1} />)
    fireEvent.click(screen.getByRole('button', { name: /study text/i }))

    await waitFor(() => {
      expect(screen.getByText(/Second highlight sentence/i)).not.toBeNull()
    })
    expect(screen.queryByText(/First highlight sentence/i)).toBeNull()
  })
})

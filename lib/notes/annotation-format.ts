import type { NoteColor } from '@/lib/schemas/note'

export interface NormalizedHighlightRect {
  x: number
  y: number
  width: number
  height: number
}

export interface HighlightRecord {
  id: string
  document_id: string
  user_id?: string
  page_number: number
  text: string
  color: NoteColor
  rects?: NormalizedHighlightRect[]
  created_at: string
  document_name?: string
  document_type?: 'pdf' | 'docx' | 'txt'
}

export const ANNOTATION_COLORS: Record<
  NoteColor,
  {
    bg: string
    overlay: string
    border: string
    swatch: string
    label: string
  }
> = {
  yellow: {
    bg: '#FEF08A',
    overlay: 'rgba(250, 204, 21, 0.36)',
    border: '#FACC15',
    swatch: '#FACC15',
    label: 'Yellow',
  },
  green: {
    bg: '#BBF7D0',
    overlay: 'rgba(74, 222, 128, 0.34)',
    border: '#4ADE80',
    swatch: '#4ADE80',
    label: 'Green',
  },
  blue: {
    bg: '#BFDBFE',
    overlay: 'rgba(96, 165, 250, 0.34)',
    border: '#60A5FA',
    swatch: '#60A5FA',
    label: 'Blue',
  },
  pink: {
    bg: '#FBCFE8',
    overlay: 'rgba(244, 114, 182, 0.34)',
    border: '#F472B6',
    swatch: '#F472B6',
    label: 'Pink',
  },
  purple: {
    bg: '#E9D5FF',
    overlay: 'rgba(192, 132, 252, 0.34)',
    border: '#C084FC',
    swatch: '#C084FC',
    label: 'Purple',
  },
  orange: {
    bg: '#FED7AA',
    overlay: 'rgba(251, 146, 60, 0.36)',
    border: '#FB923C',
    swatch: '#FB923C',
    label: 'Orange',
  },
}

const PDF_SELECTION_PREFIX = '[PDF Selection]: '
const PERSONAL_NOTE_MARKER = '\n\n[Personal Note]:\n'

/**
 * Encodes selected PDF text alongside user's additional note into `notes.content`
 * so existing DB schemas work seamlessly while preserving exact text quotes.
 */
export function encodePdfNoteContent(selectedText: string, additionalNote: string): string {
  const cleanQuote = selectedText.trim()
  const cleanNote = additionalNote.trim()

  if (!cleanQuote) return cleanNote
  if (!cleanNote) return `${PDF_SELECTION_PREFIX}${cleanQuote}`
  return `${PDF_SELECTION_PREFIX}${cleanQuote}${PERSONAL_NOTE_MARKER}${cleanNote}`
}

export interface ParsedNoteContent {
  badgeText: string | null
  selectedText: string | null
  personalNote: string
  isPdfAnnotation: boolean
}

/**
 * Parses stored `notes.content` to extract AI badge tags, PDF quote references,
 * and the user's personal note body cleanly.
 */
export function parseNoteContent(rawContent: string): ParsedNoteContent {
  const raw = rawContent || ''

  const badgeMatch = raw.match(/^\[Badge:\s*(.*?)\]\n\n?/)
  if (badgeMatch) {
    return {
      badgeText: badgeMatch[1],
      selectedText: null,
      personalNote: raw.slice(badgeMatch[0].length),
      isPdfAnnotation: false,
    }
  }

  if (raw.startsWith(PDF_SELECTION_PREFIX)) {
    const rest = raw.slice(PDF_SELECTION_PREFIX.length)
    const markerIdx = rest.indexOf(PERSONAL_NOTE_MARKER)
    if (markerIdx !== -1) {
      return {
        badgeText: null,
        selectedText: rest.slice(0, markerIdx).trim(),
        personalNote: rest.slice(markerIdx + PERSONAL_NOTE_MARKER.length).trim(),
        isPdfAnnotation: true,
      }
    }
    return {
      badgeText: null,
      selectedText: rest.trim(),
      personalNote: '',
      isPdfAnnotation: true,
    }
  }

  return {
    badgeText: null,
    selectedText: null,
    personalNote: raw,
    isPdfAnnotation: false,
  }
}

/**
 * Merges nearby client rects on the same visual line into cleaner continuous boxes
 * and converts them into normalized [0..1] coordinates relative to the page container.
 */
export function normalizeSelectionRects(
  clientRects: Array<Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>>,
  containerRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>
): NormalizedHighlightRect[] {
  if (containerRect.width <= 0 || containerRect.height <= 0) return []

  const filtered = clientRects
    .filter(r => r.width > 1 && r.height > 1)
    .map(r => {
      const left = Math.max(containerRect.left, r.left)
      const top = Math.max(containerRect.top, r.top)
      const right = Math.min(containerRect.left + containerRect.width, r.left + r.width)
      const bottom = Math.min(containerRect.top + containerRect.height, r.top + r.height)
      return {
        left,
        top,
        width: Math.max(0, right - left),
        height: Math.max(0, bottom - top),
      }
    })
    .filter(r => r.width > 1 && r.height > 1)
    .sort((a, b) => (Math.abs(a.top - b.top) < 4 ? a.left - b.left : a.top - b.top))

  // Merge spans on the same horizontal text line
  const merged: Array<{ left: number; top: number; right: number; bottom: number }> = []
  for (const r of filtered) {
    const prev = merged[merged.length - 1]
    if (
      prev &&
      Math.abs(prev.top - r.top) <= Math.max(4, prev.bottom - prev.top) * 0.45 &&
      r.left <= prev.right + 10
    ) {
      prev.left = Math.min(prev.left, r.left)
      prev.top = Math.min(prev.top, r.top)
      prev.right = Math.max(prev.right, r.left + r.width)
      prev.bottom = Math.max(prev.bottom, r.top + r.height)
    } else {
      merged.push({
        left: r.left,
        top: r.top,
        right: r.left + r.width,
        bottom: r.top + r.height,
      })
    }
  }

  return merged.map(m => ({
    x: Number(((m.left - containerRect.left) / containerRect.width).toFixed(5)),
    y: Number(((m.top - containerRect.top) / containerRect.height).toFixed(5)),
    width: Number(((m.right - m.left) / containerRect.width).toFixed(5)),
    height: Number(((m.bottom - m.top) / containerRect.height).toFixed(5)),
  }))
}

/**
 * Extracts selected text from a DOM Selection inside a PDF text layer cleanly,
 * reconstructing visual line breaks across absolutely-positioned spans when needed.
 */
export function extractAccurateSelectionText(
  selection: Selection,
  pageContainer?: HTMLElement | null
): { text: string; rects: NormalizedHighlightRect[] } {
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return { text: '', rects: [] }
  }

  const range = selection.getRangeAt(0)
  const rawString = selection.toString().replace(/\r\n/g, '\n').trim()

  const rects = pageContainer
    ? normalizeSelectionRects(
        Array.from(range.getClientRects()),
        pageContainer.getBoundingClientRect()
      )
    : []

  if (!rawString) {
    return { text: '', rects }
  }

  // If rawString already preserves line breaks, return as-is
  if (rawString.includes('\n') || !pageContainer) {
    return { text: rawString, rects }
  }

  // Reconstruct line breaks across PDF.js absolute spans when selection spans multiple vertical lines
  const spans = Array.from(pageContainer.querySelectorAll('.textLayer span')).filter(span => {
    try {
      return selection.containsNode(span, true)
    } catch {
      return false
    }
  })

  if (spans.length <= 1) {
    return { text: rawString, rects }
  }

  const parts: string[] = []
  let prevTop: number | null = null
  let prevHeight = 12

  for (const span of spans) {
    const textContent = span.textContent
    if (!textContent) continue

    const r = span.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) continue

    // Compute exact sliced substring if span is partially selected
    let slice = textContent
    const textNode = span.firstChild
    if (textNode && textNode.nodeType === Node.TEXT_NODE) {
      const start = textNode === range.startContainer ? range.startOffset : 0
      const end = textNode === range.endContainer ? range.endOffset : textContent.length
      if (start > 0 || end < textContent.length) {
        slice = textContent.slice(start, end)
      }
    }

    if (!slice) continue

    if (prevTop !== null && Math.abs(r.top - prevTop) > Math.max(5, prevHeight * 0.6)) {
      parts.push('\n')
    } else if (parts.length > 0 && !parts[parts.length - 1].endsWith(' ') && !slice.startsWith(' ')) {
      // Preserve single space between adjacent tokens if PDF.js spans lack trailing space
      const last = parts[parts.length - 1]
      if (last !== '\n') parts.push(' ')
    }

    parts.push(slice)
    prevTop = r.top
    prevHeight = r.height || 12
  }

  const reconstructed = parts.join('').replace(/[ \t]+\n/g, '\n').trim()
  return {
    text: reconstructed || rawString,
    rects,
  }
}

/**
 * Copies text to clipboard using Navigator Clipboard API with execCommand fallback.
 */
export async function copyTextWithFallback(text: string): Promise<boolean> {
  if (!text) return false

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to execCommand fallback if permissions deny async clipboard
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'fixed'
      textarea.style.left = '-9999px'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(textarea)
      return ok
    } catch {
      return false
    }
  }

  return false
}

function rectsOverlapSignificantly(
  a: NormalizedHighlightRect,
  b: NormalizedHighlightRect
): boolean {
  const overlapX = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
  const overlapY = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
  if (overlapX <= 0 || overlapY <= 0) return false

  const overlapArea = overlapX * overlapY
  const minArea = Math.min(a.width * a.height, b.width * b.height)
  if (minArea <= 0) return false

  return overlapArea / minArea >= 0.2
}

/**
 * Finds exact highlights on a page matching either a pointer coordinate OR a user's
 * multi-span text selection (never matching unrelated highlights on the same page).
 */
export function findMatchingHighlights(
  pageHighlights: HighlightRecord[],
  criteria: {
    point?: { x: number; y: number }
    rects?: NormalizedHighlightRect[]
    selectedText?: string
  }
): HighlightRecord[] {
  if (!pageHighlights.length) return []

  const matched = new Map<string, HighlightRecord>()
  const { point, rects, selectedText } = criteria
  const cleanSel = (selectedText || '').replace(/\s+/g, ' ').trim().toLowerCase()

  for (const hl of pageHighlights) {
    const hlRects = hl.rects || []

    // 1. Selection rects overlap (supports selecting across 1 or multiple highlights)
    if (rects && rects.length > 0 && hlRects.length > 0) {
      const overlaps = rects.some(selRect =>
        hlRects.some(hlRect => rectsOverlapSignificantly(selRect, hlRect))
      )
      if (overlaps) {
        matched.set(hl.id, hl)
        continue
      }
    }

    // 2. Direct point hit on an existing highlight box
    if (point && hlRects.length > 0) {
      const hitPoint = hlRects.some(
        r =>
          point.x >= r.x - 0.004 &&
          point.x <= r.x + r.width + 0.004 &&
          point.y >= r.y - 0.004 &&
          point.y <= r.y + r.height + 0.004
      )
      if (hitPoint) {
        matched.set(hl.id, hl)
        continue
      }
    }

    // 3. Fallback text match for highlights stored without normalized rects (e.g., Study Text mode)
    if (hlRects.length === 0 && cleanSel.length >= 3) {
      const cleanHl = hl.text.replace(/\s+/g, ' ').trim().toLowerCase()
      if (cleanHl && (cleanSel.includes(cleanHl) || cleanHl.includes(cleanSel))) {
        matched.set(hl.id, hl)
      }
    }
  }

  return Array.from(matched.values())
}


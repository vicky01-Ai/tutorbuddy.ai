import { describe, it, expect } from 'vitest'
import {
  createNoteSchema,
  updateNoteSchema,
  deleteNoteSchema,
  exportNotesQuerySchema,
  noteColorSchema,
} from '@/lib/schemas/note'

describe('Note Zod Schemas & Validation', () => {
  const validUuid = '123e4567-e89b-12d3-a456-426614174000'

  describe('noteColorSchema', () => {
    it('accepts all 6 supported highlight colors', () => {
      const colors = ['yellow', 'green', 'blue', 'pink', 'purple', 'orange']
      for (const c of colors) {
        expect(noteColorSchema.safeParse(c).success).toBe(true)
      }
    })

    it('rejects unsupported color names', () => {
      expect(noteColorSchema.safeParse('red').success).toBe(false)
      expect(noteColorSchema.safeParse('black').success).toBe(false)
      expect(noteColorSchema.safeParse('').success).toBe(false)
    })
  })

  describe('createNoteSchema', () => {
    it('accepts valid note input with defaults', () => {
      const res = createNoteSchema.safeParse({
        documentId: validUuid,
        content: 'Mitochondria produce ATP through cellular respiration.',
      })
      expect(res.success).toBe(true)
      if (res.success) {
        expect(res.data.color).toBe('yellow')
        expect(res.data.sourcePage).toBe(1)
      }
    })

    it('accepts custom color and source page', () => {
      const res = createNoteSchema.safeParse({
        documentId: validUuid,
        content: 'Key formula: E = mc^2',
        color: 'purple',
        sourcePage: 42,
      })
      expect(res.success).toBe(true)
      if (res.success) {
        expect(res.data.color).toBe('purple')
        expect(res.data.sourcePage).toBe(42)
      }
    })

    it('rejects empty content', () => {
      const res = createNoteSchema.safeParse({
        documentId: validUuid,
        content: '',
      })
      expect(res.success).toBe(false)
    })

    it('rejects non-uuid documentId', () => {
      const res = createNoteSchema.safeParse({
        documentId: 'invalid-id-123',
        content: 'Valid content',
      })
      expect(res.success).toBe(false)
    })

    it('rejects negative or zero sourcePage', () => {
      expect(
        createNoteSchema.safeParse({
          documentId: validUuid,
          content: 'Valid content',
          sourcePage: 0,
        }).success
      ).toBe(false)

      expect(
        createNoteSchema.safeParse({
          documentId: validUuid,
          content: 'Valid content',
          sourcePage: -3,
        }).success
      ).toBe(false)
    })

    it('rejects content exceeding 50,000 characters', () => {
      const tooLong = 'a'.repeat(50001)
      const res = createNoteSchema.safeParse({
        documentId: validUuid,
        content: tooLong,
      })
      expect(res.success).toBe(false)
    })
  })

  describe('updateNoteSchema', () => {
    it('accepts partial update of content only', () => {
      const res = updateNoteSchema.safeParse({
        noteId: validUuid,
        content: 'Updated content here',
      })
      expect(res.success).toBe(true)
    })

    it('accepts partial update of color only', () => {
      const res = updateNoteSchema.safeParse({
        noteId: validUuid,
        color: 'green',
      })
      expect(res.success).toBe(true)
    })

    it('rejects invalid noteId', () => {
      const res = updateNoteSchema.safeParse({
        noteId: 'not-a-uuid',
        content: 'Updated',
      })
      expect(res.success).toBe(false)
    })
  })

  describe('deleteNoteSchema', () => {
    it('accepts valid noteId', () => {
      const res = deleteNoteSchema.safeParse({ noteId: validUuid })
      expect(res.success).toBe(true)
    })

    it('rejects invalid noteId', () => {
      const res = deleteNoteSchema.safeParse({ noteId: 'bad-id' })
      expect(res.success).toBe(false)
    })
  })

  describe('exportNotesQuerySchema', () => {
    it('accepts empty parameters with default markdown format', () => {
      const res = exportNotesQuerySchema.safeParse({})
      expect(res.success).toBe(true)
      if (res.success) {
        expect(res.data.format).toBe('markdown')
      }
    })

    it('accepts specific documentId filter', () => {
      const res = exportNotesQuerySchema.safeParse({
        documentId: validUuid,
        format: 'markdown',
      })
      expect(res.success).toBe(true)
    })
  })
})

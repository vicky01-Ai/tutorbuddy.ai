import { describe, it, expect } from 'vitest'
import {
  renameDocumentSchema,
  deleteDocumentSchema,
  documentFilterSchema,
} from '@/lib/schemas/document'

describe('Document Schemas', () => {
  describe('renameDocumentSchema', () => {
    it('accepts valid rename parameters', () => {
      const valid = renameDocumentSchema.safeParse({
        documentId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        name: 'Biology 101 - Cell Structure.pdf',
      })
      expect(valid.success).toBe(true)
    })

    it('rejects invalid document UUID', () => {
      const invalid = renameDocumentSchema.safeParse({
        documentId: 'not-a-uuid',
        name: 'Valid Name.pdf',
      })
      expect(invalid.success).toBe(false)
    })

    it('rejects empty document name', () => {
      const invalid = renameDocumentSchema.safeParse({
        documentId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        name: '   ',
      })
      expect(invalid.success).toBe(false)
    })
  })

  describe('deleteDocumentSchema', () => {
    it('accepts valid uuid', () => {
      const valid = deleteDocumentSchema.safeParse({
        documentId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
      })
      expect(valid.success).toBe(true)
    })

    it('rejects invalid uuid', () => {
      const invalid = deleteDocumentSchema.safeParse({
        documentId: 'abc-123',
      })
      expect(invalid.success).toBe(false)
    })
  })

  describe('documentFilterSchema', () => {
    it('accepts valid filter params', () => {
      const parsed = documentFilterSchema.safeParse({
        query: 'biology',
        type: 'pdf',
      })
      expect(parsed.success).toBe(true)
    })

    it('defaults to all and empty string', () => {
      const parsed = documentFilterSchema.safeParse({})
      expect(parsed.success).toBe(true)
      if (parsed.success) {
        expect(parsed.data.type).toBe('all')
        expect(parsed.data.query).toBe('')
      }
    })
  })
})

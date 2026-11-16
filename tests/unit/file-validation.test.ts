import { describe, it, expect } from 'vitest'
import { validateDocumentFile, MAX_FILE_SIZE } from '@/lib/security/file-validation'

describe('validateDocumentFile', () => {
  const userId = '11111111-2222-3333-4444-555555555555'

  it('accepts a valid PDF with %PDF- header', () => {
    const validPdfBuffer = Buffer.from('%PDF-1.4\nSome text content here')
    const result = validateDocumentFile(
      'biology_notes.pdf',
      validPdfBuffer.length,
      'application/pdf',
      validPdfBuffer,
      userId
    )

    expect(result.valid).toBe(true)
    expect(result.docType).toBe('pdf')
    expect(result.sanitizedName).toBe('biology_notes.pdf')
    expect(result.storagePath).toMatch(new RegExp(`^${userId}/[0-9a-f-]+\\.pdf$`))
  })

  it('accepts a valid plain text file', () => {
    const txtBuffer = Buffer.from('Chapter 1: Principles of Cellular Respiration.')
    const result = validateDocumentFile(
      'chapter1.txt',
      txtBuffer.length,
      'text/plain',
      txtBuffer,
      userId
    )

    expect(result.valid).toBe(true)
    expect(result.docType).toBe('txt')
    expect(result.storagePath).toMatch(new RegExp(`^${userId}/[0-9a-f-]+\\.txt$`))
  })

  it('rejects files exceeding 20MB limit', () => {
    const fakeBuffer = Buffer.from('%PDF-1.4\nTest')
    const result = validateDocumentFile(
      'large_book.pdf',
      MAX_FILE_SIZE + 1,
      'application/pdf',
      fakeBuffer,
      userId
    )

    expect(result.valid).toBe(false)
    expect(result.error).toContain('20MB')
  })

  it('rejects empty files (0 bytes)', () => {
    const emptyBuffer = Buffer.from('')
    const result = validateDocumentFile(
      'empty.pdf',
      0,
      'application/pdf',
      emptyBuffer,
      userId
    )

    expect(result.valid).toBe(false)
    expect(result.error).toContain('empty')
  })

  it('rejects fake PDF with wrong magic bytes (malicious executable disguised as pdf)', () => {
    // Windows executable starts with MZ (0x4D, 0x5A)
    const fakeExeAsPdf = Buffer.from('MZ\x90\x00\x03\x00\x00\x00')
    const result = validateDocumentFile(
      'assignment.pdf',
      fakeExeAsPdf.length,
      'application/pdf',
      fakeExeAsPdf,
      userId
    )

    expect(result.valid).toBe(false)
    expect(result.error).toContain('Invalid PDF')
  })

  it('rejects unsupported extensions like .exe, .sh, .png', () => {
    const buffer = Buffer.from('console.log("hello")')
    const result = validateDocumentFile('script.js', buffer.length, 'text/javascript', buffer, userId)
    expect(result.valid).toBe(false)
    expect(result.error).toContain('Unsupported file type')
  })

  it('rejects binary files disguised as .txt containing null bytes', () => {
    const binaryBuffer = Buffer.from('Hello\x00World\x00')
    const result = validateDocumentFile('notes.txt', binaryBuffer.length, 'text/plain', binaryBuffer, userId)
    expect(result.valid).toBe(false)
    expect(result.error).toContain('Binary file disguised as TXT')
  })

  it('sanitizes dangerous characters and directory traversal from filename', () => {
    const validPdfBuffer = Buffer.from('%PDF-1.4\nSafe content')
    const result = validateDocumentFile(
      '../../etc/passwd<script>.pdf',
      validPdfBuffer.length,
      'application/pdf',
      validPdfBuffer,
      userId
    )

    expect(result.valid).toBe(true)
    expect(result.sanitizedName).not.toContain('/')
    expect(result.sanitizedName).not.toContain('..')
    expect(result.sanitizedName).not.toContain('<')
    expect(result.sanitizedName).not.toContain('>')
  })
})

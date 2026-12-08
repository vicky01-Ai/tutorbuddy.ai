import fs from 'fs'
import path from 'path'
import { describe, it, expect } from 'vitest'
import { parseDocument } from '@/lib/parsers/document-parser'

describe('parseDocument', () => {
  it('parses multi-page fixture Module_1_DA&DV.pdf with 45 pages', async () => {
    const filePath = path.join(__dirname, '../fixtures/Module_1_DA&DV.pdf')
    if (fs.existsSync(filePath)) {
      const fileBuffer = fs.readFileSync(filePath)
      const result = await parseDocument(fileBuffer, 'pdf')
      expect(result.success).toBe(true)
      expect(result.pageCount).toBe(45)
      expect(result.pages[2].content).toContain('Foundations of Data Visualization')
    }
  })
  it('parses text from a valid PDF document page-by-page', async () => {
    // Valid minimal PDF with readable text
    const samplePdf = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<<>>>>endobj\n4 0 obj<</Length 44>>stream\nBT /F1 12 Tf 72 712 Td (Hello TutorBuddy AI Study Engine) Tj ET\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000056 00000 n \n0000000111 00000 n \n0000000212 00000 n \ntrailer<</Size 5/Root 1 0 R>>\nstartxref\n306\n%%EOF'
    )

    const result = await parseDocument(samplePdf, 'pdf')
    expect(result.success).toBe(true)
    expect(result.pageCount).toBe(1)
    expect(result.pages[0].pageNumber).toBe(1)
    expect(result.pages[0].content).toContain('Hello TutorBuddy')
  })

  it('preserves caller Buffer and underlying ArrayBuffer without detaching during PDF parse', async () => {
    const raw = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<<>>>>endobj\n4 0 obj<</Length 44>>stream\nBT /F1 12 Tf 72 712 Td (Hello TutorBuddy AI Study Engine) Tj ET\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000056 00000 n \n0000000111 00000 n \n0000000212 00000 n \ntrailer<</Size 5/Root 1 0 R>>\nstartxref\n306\n%%EOF'
    )
    const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
    const uploadBuffer = Buffer.from(ab)
    const originalLength = uploadBuffer.length

    const result = await parseDocument(uploadBuffer, 'pdf')
    expect(result.success).toBe(true)
    expect(ab.detached).toBe(false)
    expect(uploadBuffer.length).toBe(originalLength)
    expect(Buffer.compare(uploadBuffer, raw)).toBe(0)
  })

  it('detects scanned / image-only or empty PDF and returns informative error message', async () => {
    // Valid PDF without text stream
    const emptyPdf = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<<>>>>endobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000056 00000 n \n0000000111 00000 n \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n190\n%%EOF'
    )

    const result = await parseDocument(emptyPdf, 'pdf')
    expect(result.success).toBe(false)
    expect(result.error).toContain('scanned')
  })

  it('parses plain text notes and divides into sequential pages', async () => {
    const textBuffer = Buffer.from(
      'Mitochondria are membrane-bound cell organelles that generate most of the chemical energy needed to power the cell.\n\nChemical energy produced by the mitochondria is stored in a small molecule called adenosine triphosphate (ATP).'
    )

    const result = await parseDocument(textBuffer, 'txt')
    expect(result.success).toBe(true)
    expect(result.pageCount).toBeGreaterThanOrEqual(1)
    expect(result.pages[0].content).toContain('Mitochondria')
  })

  it('rejects empty text file with clean error message', async () => {
    const emptyText = Buffer.from('   ')
    const result = await parseDocument(emptyText, 'txt')
    expect(result.success).toBe(false)
    expect(result.error).toContain('empty')
  })
})

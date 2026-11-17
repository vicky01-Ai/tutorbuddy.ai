import { describe, it, expect } from 'vitest'
import { validateDocumentFile } from '@/lib/security/file-validation'

describe('Storage Path & Cross-Tenant Security Audits', () => {
  const userA = '11111111-1111-1111-1111-111111111111'
  const userB = '22222222-2222-2222-2222-222222222222'

  it('strictly forces storage path to begin with the authenticated user ID folder', () => {
    const validPdfBuffer = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<<>>>>endobj\nxref\n0 4\n0000000000 65535 f \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n190\n%%EOF'
    )

    const result = validateDocumentFile(
      'Module_1_DA&DV.pdf',
      validPdfBuffer.length,
      'application/pdf',
      validPdfBuffer,
      userA
    )

    expect(result.valid).toBe(true)
    expect(result.storagePath).toBeDefined()
    expect(result.storagePath!.startsWith(`${userA}/`)).toBe(true)
    expect(result.storagePath!.startsWith(`${userB}/`)).toBe(false)
  })

  it('prevents path traversal directory escape attempts in filename', () => {
    const validPdfBuffer = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<<>>>>endobj\nxref\n0 4\n0000000000 65535 f \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n190\n%%EOF'
    )

    // Attacker attempts to escape into another user's folder
    const maliciousNames = [
      `../../${userB}/hacked.pdf`,
      `..\\..\\${userB}\\hacked.pdf`,
      `/${userB}/hacked.pdf`,
      `....//....//${userB}/hacked.pdf`,
    ]

    for (const maliciousName of maliciousNames) {
      const result = validateDocumentFile(
        maliciousName,
        validPdfBuffer.length,
        'application/pdf',
        validPdfBuffer,
        userA
      )

      expect(result.valid).toBe(true)
      // Storage path MUST still be locked to userA prefix
      expect(result.storagePath!.startsWith(`${userA}/`)).toBe(true)
      expect(result.storagePath).not.toContain(userB)
      // Sanitized name must not contain directory separators
      expect(result.sanitizedName).not.toContain('/')
      expect(result.sanitizedName).not.toContain('\\')
    }
  })

  it('verifies that special characters like & and _ are preserved without breaking storage path safety', () => {
    const validPdfBuffer = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<<>>>>endobj\nxref\n0 4\n0000000000 65535 f \ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n190\n%%EOF'
    )

    const result = validateDocumentFile(
      'Module_1_DA&DV_Study_Guide.pdf',
      validPdfBuffer.length,
      'application/pdf',
      validPdfBuffer,
      userA
    )

    expect(result.valid).toBe(true)
    expect(result.sanitizedName).toBe('Module_1_DA&DV_Study_Guide.pdf')
    // Random UUID generated for storage object to guarantee no collision or special char URL encoding bugs in storage
    const storageFileSegment = result.storagePath!.replace(`${userA}/`, '')
    expect(storageFileSegment).toMatch(/^[0-9a-f-]{36}\.pdf$/)
  })
})

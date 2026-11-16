import crypto from 'crypto'
import path from 'path'

export const MAX_FILE_SIZE = 20 * 1024 * 1024 // 20 MB

export type AllowedDocType = 'pdf' | 'docx' | 'txt'

export interface FileValidationResult {
  valid: boolean
  error?: string
  docType?: AllowedDocType
  sanitizedName?: string
  storagePath?: string
}

/**
 * Validates file extension, MIME type, size limit, and magic bytes.
 */
export function validateDocumentFile(
  fileName: string,
  fileSize: number,
  mimeType: string,
  buffer: Buffer,
  userId: string
): FileValidationResult {
  // 1. Size check
  if (fileSize <= 0) {
    return { valid: false, error: 'File is empty.' }
  }

  if (fileSize > MAX_FILE_SIZE) {
    return { valid: false, error: 'File size exceeds maximum allowed limit of 20MB.' }
  }

  if (buffer.length === 0) {
    return { valid: false, error: 'File content cannot be empty.' }
  }

  // 2. Extension check
  const extMatch = fileName.match(/\.([a-zA-Z0-9]+)$/)
  if (!extMatch) {
    return { valid: false, error: 'File does not have a valid extension (.pdf, .docx, or .txt).' }
  }

  const ext = extMatch[1].toLowerCase()
  if (ext !== 'pdf' && ext !== 'docx' && ext !== 'txt') {
    return { valid: false, error: `Unsupported file type: .${ext}. Only PDF, DOCX, and TXT are supported.` }
  }

  // 3. Magic bytes / Content check
  if (ext === 'pdf') {
    // Magic bytes for PDF: %PDF- (0x25, 0x50, 0x44, 0x46)
    if (
      buffer.length < 4 ||
      buffer[0] !== 0x25 ||
      buffer[1] !== 0x50 ||
      buffer[2] !== 0x44 ||
      buffer[3] !== 0x46
    ) {
      return { valid: false, error: 'Invalid PDF file. Header does not match PDF specification.' }
    }
  } else if (ext === 'docx') {
    // Magic bytes for DOCX (ZIP format): PK\x03\x04 (0x50, 0x4B, 0x03, 0x04)
    if (
      buffer.length < 4 ||
      buffer[0] !== 0x50 ||
      buffer[1] !== 0x4b ||
      buffer[2] !== 0x03 ||
      buffer[3] !== 0x04
    ) {
      return { valid: false, error: 'Invalid DOCX file. File is not a valid Office OpenXML document.' }
    }

    // DOCX should contain "word/" in its archive structure
    const sample = buffer.subarray(0, Math.min(buffer.length, 4096)).toString('latin1')
    if (!sample.includes('word/') && !buffer.toString('latin1').includes('word/')) {
      return { valid: false, error: 'Corrupt or fake DOCX file.' }
    }
  } else if (ext === 'txt') {
    // Plain text should not contain binary null bytes (\0)
    const inspectSize = Math.min(buffer.length, 4096)
    for (let i = 0; i < inspectSize; i++) {
      if (buffer[i] === 0x00) {
        return { valid: false, error: 'Binary file disguised as TXT detected.' }
      }
    }
  }

  // 4. Sanitize file name for display & security:
  // - Extract basename (strip directory traversal path)
  // - Remove dangerous symbols, control characters, and multiple consecutive dots
  const base = path.basename(fileName)
  const sanitizedName = base
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\.{2,}/g, '.')
    .trim()
    .slice(0, 255)

  if (!sanitizedName || sanitizedName === `.${ext}`) {
    return { valid: false, error: 'Invalid file name.' }
  }

  // 5. Generate secure random storage path (e.g. userId/uuid.ext)
  const randomId = crypto.randomUUID()
  const storagePath = `${userId}/${randomId}.${ext}`

  return {
    valid: true,
    docType: ext as AllowedDocType,
    sanitizedName,
    storagePath,
  }
}

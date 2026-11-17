import { z } from 'zod'

export const NOTE_COLORS = ['yellow', 'green', 'blue', 'pink', 'purple', 'orange'] as const
export type NoteColor = (typeof NOTE_COLORS)[number]

export const noteColorSchema = z.enum(NOTE_COLORS)

export const createNoteSchema = z.object({
  documentId: z.string().uuid('Invalid document ID'),
  content: z
    .string()
    .min(1, 'Note content cannot be empty')
    .max(50000, 'Note content is too long (max 50,000 characters)'),
  color: noteColorSchema.default('yellow'),
  sourcePage: z.number().int().positive('Source page must be a positive number').default(1),
})

export const updateNoteSchema = z.object({
  noteId: z.string().uuid('Invalid note ID'),
  content: z
    .string()
    .min(1, 'Note content cannot be empty')
    .max(50000, 'Note content is too long (max 50,000 characters)')
    .optional(),
  color: noteColorSchema.optional(),
  sourcePage: z.number().int().positive('Source page must be a positive number').optional(),
})

export const deleteNoteSchema = z.object({
  noteId: z.string().uuid('Invalid note ID'),
})

export const exportNotesQuerySchema = z.object({
  documentId: z.string().uuid('Invalid document ID').optional(),
  format: z.enum(['markdown', 'txt']).default('markdown'),
})

export type CreateNoteInput = z.infer<typeof createNoteSchema>
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>
export type DeleteNoteInput = z.infer<typeof deleteNoteSchema>
export type ExportNotesQuery = z.infer<typeof exportNotesQuerySchema>

export interface NoteRecord {
  id: string
  document_id: string
  user_id: string
  content: string
  color: NoteColor
  source_page: number
  created_at: string
  updated_at: string
  // Optional populated document metadata
  document_name?: string
  document_type?: 'pdf' | 'docx' | 'txt'
}

export interface NoteDbRow {
  id: string
  document_id: string
  user_id: string
  content: string
  color: NoteColor
  source_page: number
  created_at: string
  updated_at: string
  documents?: {
    name: string
    type: 'pdf' | 'docx' | 'txt'
  } | null
}

import { z } from 'zod'

export const renameDocumentSchema = z.object({
  documentId: z.string().uuid('Invalid document ID'),
  name: z
    .string()
    .trim()
    .min(1, 'Document name cannot be empty')
    .max(255, 'Document name cannot exceed 255 characters'),
})

export const deleteDocumentSchema = z.object({
  documentId: z.string().uuid('Invalid document ID'),
})

export const documentFilterSchema = z.object({
  query: z.string().optional().default(''),
  type: z.enum(['all', 'pdf', 'docx', 'txt']).optional().default('all'),
})

export type RenameDocumentInput = z.infer<typeof renameDocumentSchema>
export type DeleteDocumentInput = z.infer<typeof deleteDocumentSchema>
export type DocumentFilterInput = z.infer<typeof documentFilterSchema>

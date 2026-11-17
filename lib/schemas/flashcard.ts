import { z } from 'zod'

export const flashcardItemSchema = z.object({
  id: z.string().optional(),
  frontQuestion: z.string().min(5, 'Question must be at least 5 characters'),
  backAnswer: z.string().min(5, 'Answer must be at least 5 characters'),
  topic: z.string().default('General'),
  sourcePage: z.number().int().positive().default(1),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
})

export const generatedFlashcardsPayloadSchema = z.object({
  flashcards: z.array(flashcardItemSchema).min(1),
})

export const flashcardGenerationRequestSchema = z.object({
  documentId: z.string().uuid('Invalid document ID'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  count: z.number().int().min(3).max(30).default(10),
})

export const flashcardRatingSchema = z.object({
  flashcardId: z.string().uuid('Invalid flashcard ID'),
  rating: z.enum(['needs_review', 'partially_knew', 'knew_it']),
})

export type FlashcardItem = z.infer<typeof flashcardItemSchema>
export type GeneratedFlashcardsPayload = z.infer<typeof generatedFlashcardsPayloadSchema>
export type FlashcardGenerationRequest = z.infer<typeof flashcardGenerationRequestSchema>
export type FlashcardRatingInput = z.infer<typeof flashcardRatingSchema>

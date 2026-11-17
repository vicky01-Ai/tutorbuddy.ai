import { z } from 'zod'

export const quizQuestionSchema = z.object({
  id: z.string(),
  question: z.string().min(5, 'Question must be at least 5 characters'),
  options: z.array(z.string().min(1)).min(4).max(4),
  correctOption: z.number().int().min(0).max(3),
  explanation: z.string().min(5),
  whyCorrect: z.string(),
  whyIncorrect: z.string(),
  topic: z.string().default('General'),
  sourcePage: z.number().int().positive().default(1),
})

export const generatedQuizPayloadSchema = z.object({
  title: z.string().min(2),
  questions: z.array(quizQuestionSchema).min(1),
})

export const quizGenerationRequestSchema = z.object({
  documentId: z.string().uuid('Invalid document ID'),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  questionCount: z.union([z.literal(5), z.literal(10), z.literal(15)]).default(5),
  weakTopicsOnly: z.boolean().optional().default(false),
})

export const quizAttemptSubmissionSchema = z.object({
  quizId: z.string().uuid('Invalid quiz ID'),
  documentId: z.string().uuid('Invalid document ID'),
  answers: z.array(
    z.object({
      questionId: z.string(),
      selectedOption: z.number().int().min(0).max(3),
      topic: z.string(),
    })
  ),
})

export type QuizQuestion = z.infer<typeof quizQuestionSchema>
export type GeneratedQuizPayload = z.infer<typeof generatedQuizPayloadSchema>
export type QuizGenerationRequest = z.infer<typeof quizGenerationRequestSchema>
export type QuizAttemptSubmission = z.infer<typeof quizAttemptSubmissionSchema>

import { describe, it, expect } from 'vitest'
import {
  quizQuestionSchema,
  quizGenerationRequestSchema,
  quizAttemptSubmissionSchema,
} from '@/lib/schemas/quiz'
import {
  flashcardItemSchema,
  flashcardGenerationRequestSchema,
  flashcardRatingSchema,
} from '@/lib/schemas/flashcard'

describe('Quiz & Flashcards Zod Schemas', () => {
  const validUuid = '123e4567-e89b-12d3-a456-426614174000'

  describe('quizQuestionSchema', () => {
    it('accepts a valid 4-option quiz question', () => {
      const valid = {
        id: 'q-1',
        question: 'What is the primary function of mitochondria?',
        options: [
          'ATP production via cellular respiration',
          'Protein synthesis',
          'Lipid storage',
          'DNA replication',
        ],
        correctOption: 0,
        explanation: 'Mitochondria generate most of the chemical energy needed to power the cell.',
        whyCorrect: 'Mitochondria are known as the powerhouses of the cell.',
        whyIncorrect: 'Ribosomes synthesize proteins and the nucleus contains DNA.',
        topic: 'Cell Biology',
        sourcePage: 4,
      }

      const res = quizQuestionSchema.safeParse(valid)
      expect(res.success).toBe(true)
    })

    it('rejects questions with less than 4 or more than 4 options', () => {
      const threeOptions = {
        id: 'q-2',
        question: 'What is photosynthesis?',
        options: ['Option A', 'Option B', 'Option C'],
        correctOption: 0,
        explanation: 'Valid explanation text here',
        whyCorrect: 'Correct reason',
        whyIncorrect: 'Incorrect reason',
      }
      expect(quizQuestionSchema.safeParse(threeOptions).success).toBe(false)

      const fiveOptions = {
        ...threeOptions,
        options: ['A', 'B', 'C', 'D', 'E'],
      }
      expect(quizQuestionSchema.safeParse(fiveOptions).success).toBe(false)
    })

    it('rejects invalid correctOption index', () => {
      const invalidOption = {
        id: 'q-3',
        question: 'What is photosynthesis?',
        options: ['A', 'B', 'C', 'D'],
        correctOption: 4, // Must be 0..3
        explanation: 'Valid explanation text here',
        whyCorrect: 'Correct reason',
        whyIncorrect: 'Incorrect reason',
      }
      expect(quizQuestionSchema.safeParse(invalidOption).success).toBe(false)
    })
  })

  describe('quizGenerationRequestSchema', () => {
    it('accepts valid generation parameters', () => {
      const valid = {
        documentId: validUuid,
        difficulty: 'hard',
        questionCount: 10,
        weakTopicsOnly: true,
      }
      expect(quizGenerationRequestSchema.safeParse(valid).success).toBe(true)
    })

    it('rejects non-uuid and invalid question count', () => {
      expect(
        quizGenerationRequestSchema.safeParse({
          documentId: 'not-a-uuid',
          difficulty: 'easy',
          questionCount: 7, // Only 5, 10, 15 allowed
        }).success
      ).toBe(false)
    })
  })

  describe('quizAttemptSubmissionSchema', () => {
    it('accepts valid attempt submission', () => {
      const valid = {
        quizId: validUuid,
        documentId: validUuid,
        answers: [
          { questionId: 'q-1', selectedOption: 2, topic: 'Cell Biology' },
          { questionId: 'q-2', selectedOption: 0, topic: 'Genetics' },
        ],
      }
      expect(quizAttemptSubmissionSchema.safeParse(valid).success).toBe(true)
    })
  })

  describe('flashcardItemSchema & generation', () => {
    it('accepts valid flashcard item', () => {
      const valid = {
        frontQuestion: 'What is photosynthesis?',
        backAnswer: 'Process by which green plants and some organisms use sunlight to synthesize nutrients.',
        topic: 'Biology',
        sourcePage: 12,
        difficulty: 'medium',
      }
      expect(flashcardItemSchema.safeParse(valid).success).toBe(true)
    })

    it('rejects short question or answer', () => {
      expect(
        flashcardItemSchema.safeParse({
          frontQuestion: 'What',
          backAnswer: 'Ans',
        }).success
      ).toBe(false)
    })

    it('accepts valid generation request and rejects invalid count', () => {
      expect(
        flashcardGenerationRequestSchema.safeParse({
          documentId: validUuid,
          difficulty: 'hard',
          count: 15,
        }).success
      ).toBe(true)

      expect(
        flashcardGenerationRequestSchema.safeParse({
          documentId: validUuid,
          count: 50, // max is 30
        }).success
      ).toBe(false)
    })
  })

  describe('flashcardRatingSchema', () => {
    it('accepts valid rating options', () => {
      expect(
        flashcardRatingSchema.safeParse({
          flashcardId: validUuid,
          rating: 'needs_review',
        }).success
      ).toBe(true)

      expect(
        flashcardRatingSchema.safeParse({
          flashcardId: validUuid,
          rating: 'knew_it',
        }).success
      ).toBe(true)
    })

    it('rejects invalid rating option', () => {
      expect(
        flashcardRatingSchema.safeParse({
          flashcardId: validUuid,
          rating: 'super_easy',
        }).success
      ).toBe(false)
    })
  })
})

import { describe, it, expect } from 'vitest'
import {
  calculateLevelMilestone,
  formatStudyTime,
  computeDashboardAnalytics,
  type QuizAttemptRecord,
} from '@/lib/dashboard/analytics'
import type { DocumentRow } from '@/app/actions/documents'

describe('Dashboard Analytics & Aggregations', () => {
  describe('calculateLevelMilestone', () => {
    it('calculates Level 1 Novice for 0 XP', () => {
      const milestone = calculateLevelMilestone(0)
      expect(milestone.level).toBe(1)
      expect(milestone.rankTitle).toBe('Novice')
      expect(milestone.progressPercent).toBe(0)
      expect(milestone.xpToNextLevel).toBe(1000)
    })

    it('calculates Level 5 Scholar for 4,200 XP matching design reference', () => {
      const milestone = calculateLevelMilestone(4200)
      expect(milestone.level).toBe(5)
      expect(milestone.rankTitle).toBe('Master')
      expect(milestone.progressPercent).toBe(20) // 200 / 1000 = 20%
      expect(milestone.xpToNextLevel).toBe(800)
    })

    it('handles negative or invalid values gracefully', () => {
      const milestone = calculateLevelMilestone(-50)
      expect(milestone.level).toBe(1)
      expect(milestone.currentXp).toBe(0)
    })
  })

  describe('formatStudyTime', () => {
    it('formats zero seconds as 0 hrs', () => {
      expect(formatStudyTime(0)).toBe('0 hrs')
    })

    it('formats minutes when under one hour', () => {
      expect(formatStudyTime(1800)).toBe('30 mins')
      expect(formatStudyTime(2700)).toBe('45 mins')
    })

    it('formats hours with decimal precision when >= 1 hour (matching design 14.2 hrs)', () => {
      // 14.2 hours = 14.2 * 3600 = 51120 seconds
      expect(formatStudyTime(51120)).toBe('14.2 hrs')
    })
  })

  describe('computeDashboardAnalytics', () => {
    it('computes overall study completion and document breakdown accurately', () => {
      const documents: DocumentRow[] = [
        {
          id: 'doc-1',
          user_id: 'user-1',
          name: 'Biology 101 - Chapter 3',
          type: 'pdf',
          size: 1024,
          storage_path: 'doc1.pdf',
          page_count: 10,
          studied_pages: [1, 2, 3, 4, 5, 6, 7, 8], // 8/10 = 80%
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: 'doc-2',
          user_id: 'user-1',
          name: 'Computer Networks Notes',
          type: 'docx',
          size: 2048,
          storage_path: 'doc2.docx',
          page_count: 20,
          studied_pages: [1, 2], // 2/20 = 10%
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: 'doc-3',
          user_id: 'user-1',
          name: 'Literature Review - AI',
          type: 'txt',
          size: 512,
          storage_path: 'doc3.txt',
          page_count: 5,
          studied_pages: [1, 2, 3, 4, 5], // 5/5 = 100%
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]

      // Total pages: 10 + 20 + 5 = 35. Total studied: 8 + 2 + 5 = 15.
      // 15 / 35 = 42.85% -> 43%
      const quizAttempts: QuizAttemptRecord[] = [
        {
          score: 8,
          total_questions: 10,
          created_at: new Date().toISOString(),
          answers: [
            { questionId: 'q1', selectedOption: 0, topic: 'Cellular Respiration', isCorrect: true },
            { questionId: 'q2', selectedOption: 0, topic: 'Cellular Respiration', isCorrect: true },
            { questionId: 'q3', selectedOption: 1, topic: 'Krebs Cycle', isCorrect: false },
            { questionId: 'q4', selectedOption: 1, topic: 'Krebs Cycle', isCorrect: false },
          ],
        },
      ]

      const analytics = computeDashboardAnalytics({
        documents,
        totalStudySeconds: 51120,
        quizAttempts,
        xp: 4200,
      })

      expect(analytics.overallCompletionPercent).toBe(43)
      expect(analytics.totalStudyTimeFormatted).toBe('14.2 hrs')
      expect(analytics.quizAccuracyPercent).toBe(80)
      expect(analytics.documentStats[0].progressPercent).toBe(80)
      expect(analytics.documentStats[1].progressPercent).toBe(10)
      expect(analytics.documentStats[2].progressPercent).toBe(100)
      expect(analytics.documentStats[2].isCompleted).toBe(true)

      // Topic Mastery breakdown
      expect(analytics.masteredTopics.map(t => t.topic)).toContain('Cellular Respiration')
      expect(analytics.requiresFocusTopics.map(t => t.topic)).toContain('Krebs Cycle')
    })

    it('supports snake_case is_correct answers persisted by quiz/submit', () => {
      const analytics = computeDashboardAnalytics({
        documents: [],
        totalStudySeconds: 0,
        quizAttempts: [
          {
            score: 1,
            total_questions: 2,
            created_at: new Date().toISOString(),
            answers: [
              { question_id: 'q1', selected_option: 0, topic: 'SQL', is_correct: true },
              { question_id: 'q2', selected_option: 1, topic: 'NoSQL', is_correct: false },
            ],
          },
        ],
        xp: 20,
      })

      expect(analytics.masteredTopics.map(t => t.topic)).toContain('SQL')
      expect(analytics.requiresFocusTopics.map(t => t.topic)).toContain('NoSQL')
    })
  })
})

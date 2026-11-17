import { describe, it, expect } from 'vitest'
import {
  onePageSummaryPayloadSchema,
  mindMapPayloadSchema,
  studyPlanPayloadSchema,
  generateStudyPlanRequestSchema,
} from '@/lib/schemas/study-tools'

describe('Study Tools Zod Schemas', () => {
  const validUuid = '123e4567-e89b-12d3-a456-426614174000'

  describe('onePageSummaryPayloadSchema', () => {
    it('accepts valid executive summary payload', () => {
      const valid = {
        title: 'Cell Biology Summary',
        executiveSummary: 'This document presents a comprehensive overview of cellular metabolism and respiration.',
        keyTakeaways: [
          'Takeaway 1: Glycolysis occurs in cytoplasm',
          'Takeaway 2: Krebs cycle generates NADH and FADH2',
          'Takeaway 3: ATP synthase drives oxidative phosphorylation',
        ],
        coreDefinitions: [
          { term: 'Glycolysis', definition: 'The breakdown of glucose by enzymes', sourcePage: 2 },
          { term: 'Mitochondria', definition: 'Organelle generating chemical energy', sourcePage: 4 },
        ],
        examTips: [
          'Remember the net ATP yield of aerobic respiration is 30-32 ATP.',
          'Review the difference between substrate-level and oxidative phosphorylation.',
        ],
      }
      expect(onePageSummaryPayloadSchema.safeParse(valid).success).toBe(true)
    })

    it('rejects payload with insufficient takeaways or definitions', () => {
      expect(
        onePageSummaryPayloadSchema.safeParse({
          title: 'Too short',
          executiveSummary: 'Brief text',
          keyTakeaways: ['Only one'],
          coreDefinitions: [],
          examTips: [],
        }).success
      ).toBe(false)
    })
  })

  describe('mindMapPayloadSchema', () => {
    it('accepts valid hierarchical mind map tree', () => {
      const valid = {
        title: 'Biology Mind Map',
        rootNode: {
          id: 'root',
          label: 'Cellular Respiration',
          children: [
            {
              id: 'branch-1',
              label: 'Glycolysis',
              children: [{ id: 'leaf-1', label: '2 Pyruvate produced' }],
            },
            {
              id: 'branch-2',
              label: 'Citric Acid Cycle',
            },
          ],
        },
        summaryNote: 'Visual concept breakdown',
      }
      expect(mindMapPayloadSchema.safeParse(valid).success).toBe(true)
    })
  })

  describe('generateStudyPlanRequestSchema & studyPlanPayloadSchema', () => {
    it('accepts valid study plan generation request', () => {
      expect(
        generateStudyPlanRequestSchema.safeParse({
          documentId: validUuid,
          examDate: '2026-12-15',
          hoursPerDay: 3,
        }).success
      ).toBe(true)
    })

    it('rejects invalid exam date format', () => {
      expect(
        generateStudyPlanRequestSchema.safeParse({
          documentId: validUuid,
          examDate: '15-12-2026', // Not YYYY-MM-DD
        }).success
      ).toBe(false)
    })

    it('rejects out-of-range study hours', () => {
      expect(
        generateStudyPlanRequestSchema.safeParse({
          documentId: validUuid,
          examDate: '2026-12-15',
          hoursPerDay: 20, // Max is 12
        }).success
      ).toBe(false)
    })

    it('accepts valid study plan payload', () => {
      const validPayload = {
        title: 'Exam Study Roadmap',
        examDate: '2026-12-15',
        totalDays: 2,
        dailySchedule: [
          {
            dayNumber: 1,
            date: '2026-12-14',
            focusTopic: 'Core Cellular Mechanics',
            pagesToRead: [1, 2],
            tasks: ['Read pages', 'Solve 5 questions'],
            estimatedMinutes: 120,
            isReviewDay: false,
          },
          {
            dayNumber: 2,
            date: '2026-12-15',
            focusTopic: 'Final Review',
            pagesToRead: [1],
            tasks: ['Mock exam'],
            estimatedMinutes: 60,
            isReviewDay: true,
          },
        ],
        strategyAdvice: 'Focus on weak topics and active recall.',
      }
      expect(studyPlanPayloadSchema.safeParse(validPayload).success).toBe(true)
    })
  })
})

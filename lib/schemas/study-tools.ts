import { z } from 'zod'

// 1. One-page Summary
export const onePageSummaryPayloadSchema = z.object({
  title: z.string().min(2),
  executiveSummary: z.string().min(20),
  keyTakeaways: z.array(z.string().min(5)).min(3),
  coreDefinitions: z.array(
    z.object({
      term: z.string().min(1),
      definition: z.string().min(5),
      sourcePage: z.number().int().positive().default(1),
    })
  ).min(2),
  examTips: z.array(z.string().min(5)).min(2),
})

export const generateSummaryRequestSchema = z.object({
  documentId: z.string().uuid('Invalid document ID'),
})

// 2. Interactive Mind-Map Node
export type MindMapNode = {
  id: string
  label: string
  description?: string
  children?: MindMapNode[]
}

export const mindMapNodeSchema: z.ZodType<MindMapNode> = z.lazy(() =>
  z.object({
    id: z.string(),
    label: z.string().min(1),
    description: z.string().optional(),
    children: z.array(mindMapNodeSchema).optional(),
  })
)

export const mindMapPayloadSchema = z.object({
  title: z.string().min(2),
  rootNode: mindMapNodeSchema,
  summaryNote: z.string().optional(),
})

export const generateMindMapRequestSchema = z.object({
  documentId: z.string().uuid('Invalid document ID'),
})

// 3. Exam Study Plan
export const studyPlanDaySchema = z.object({
  dayNumber: z.number().int().positive(),
  date: z.string(),
  focusTopic: z.string().min(2),
  pagesToRead: z.array(z.number().int().positive()),
  tasks: z.array(z.string().min(3)),
  estimatedMinutes: z.number().int().positive(),
  isReviewDay: z.boolean().default(false),
})

export const studyPlanPayloadSchema = z.object({
  title: z.string().min(2),
  examDate: z.string(),
  totalDays: z.number().int().positive(),
  dailySchedule: z.array(studyPlanDaySchema).min(1),
  strategyAdvice: z.string().min(10),
})

export const generateStudyPlanRequestSchema = z.object({
  documentId: z.string().uuid('Invalid document ID'),
  examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Exam date must be YYYY-MM-DD'),
  hoursPerDay: z.number().min(0.5).max(12).default(2),
})

export type OnePageSummaryPayload = z.infer<typeof onePageSummaryPayloadSchema>
export type MindMapPayload = z.infer<typeof mindMapPayloadSchema>
export type StudyPlanDay = z.infer<typeof studyPlanDaySchema>
export type StudyPlanPayload = z.infer<typeof studyPlanPayloadSchema>
export type GenerateSummaryRequest = z.infer<typeof generateSummaryRequestSchema>
export type GenerateMindMapRequest = z.infer<typeof generateMindMapRequestSchema>
export type GenerateStudyPlanRequest = z.infer<typeof generateStudyPlanRequestSchema>

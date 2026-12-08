import type { DocumentRow } from '@/app/actions/documents'

export interface QuizAttemptRecord {
  score: number
  total_questions: number
  answers: Array<{
    questionId?: string
    question_id?: string
    selectedOption?: number
    selected_option?: number
    topic: string
    isCorrect?: boolean
    is_correct?: boolean
  }>
  created_at: string
}

export interface TopicStat {
  topic: string
  accuracy: number
  totalQuestions: number
  correctQuestions: number
}

export interface LevelMilestone {
  level: number
  rankTitle: string
  currentXp: number
  nextLevelXp: number
  progressPercent: number
  xpToNextLevel: number
}

export interface FlashcardProgressSummary {
  total: number
  mastered: number
  due: number
}

export interface DashboardSummary {
  overallCompletionPercent: number
  totalStudyTimeFormatted: string
  totalStudyTimeSeconds: number
  quizAccuracyPercent: number
  levelMilestone: LevelMilestone
  flashcardProgress?: FlashcardProgressSummary
  totalNotes?: number
  documentStats: Array<{
    id: string
    name: string
    type: string
    pageCount: number
    studiedCount: number
    progressPercent: number
    isCompleted: boolean
  }>
  masteredTopics: TopicStat[]
  requiresFocusTopics: TopicStat[]
}

const RANK_TITLES = ['Novice', 'Apprentice', 'Learner', 'Scholar', 'Master', 'Grandmaster', 'Sage']

/**
 * Calculates XP level and progress to next level milestone.
 */
export function calculateLevelMilestone(xp: number): LevelMilestone {
  const safeXp = Math.max(0, xp || 0)
  const level = Math.floor(safeXp / 1000) + 1
  const rankIndex = Math.min(level - 1, RANK_TITLES.length - 1)
  const rankTitle = RANK_TITLES[rankIndex]

  const currentLevelBase = (level - 1) * 1000
  const nextLevelXp = level * 1000
  const xpInCurrentLevel = safeXp - currentLevelBase
  const progressPercent = Math.min(100, Math.max(0, Math.round((xpInCurrentLevel / 1000) * 100)))
  const xpToNextLevel = Math.max(0, nextLevelXp - safeXp)

  return {
    level,
    rankTitle,
    currentXp: safeXp,
    nextLevelXp,
    progressPercent,
    xpToNextLevel,
  }
}

/**
 * Formats duration seconds into readable human string like "14.2 hrs" or "45 mins".
 */
export function formatStudyTime(seconds: number): string {
  if (!seconds || seconds <= 0) return '0 hrs'
  const hours = seconds / 3600
  if (hours >= 1) {
    return `${hours.toFixed(1)} hrs`
  }
  const mins = Math.round(seconds / 60)
  return `${mins} mins`
}

/**
 * Aggregates complete dashboard analytics.
 */
export function computeDashboardAnalytics({
  documents,
  totalStudySeconds,
  quizAttempts,
  xp,
  flashcards = [],
  totalNotes = 0,
}: {
  documents: DocumentRow[]
  totalStudySeconds: number
  quizAttempts: QuizAttemptRecord[]
  xp: number
  flashcards?: Array<{ rating?: string | null; next_due?: string | null }>
  totalNotes?: number
}): DashboardSummary {
  // 1. Overall Completion
  let totalPagesAcrossDocs = 0
  let totalStudiedPagesAcrossDocs = 0

  const documentStats = (documents || []).map(doc => {
    const pageCount = Math.max(1, doc.page_count || 1)
    const studiedCount = doc.studied_pages?.length || 0
    const progressPercent = Math.min(100, Math.round((studiedCount / pageCount) * 100))
    const isCompleted = progressPercent === 100

    totalPagesAcrossDocs += pageCount
    totalStudiedPagesAcrossDocs += Math.min(pageCount, studiedCount)

    return {
      id: doc.id,
      name: doc.name,
      type: doc.type,
      pageCount,
      studiedCount,
      progressPercent,
      isCompleted,
    }
  })

  const overallCompletionPercent =
    totalPagesAcrossDocs > 0
      ? Math.min(100, Math.round((totalStudiedPagesAcrossDocs / totalPagesAcrossDocs) * 100))
      : 0

  // 2. Quiz Accuracy
  let totalQuestionsAnswered = 0
  let totalCorrectAnswers = 0
  const topicStatsMap = new Map<string, { total: number; correct: number }>()

  for (const attempt of quizAttempts || []) {
    totalQuestionsAnswered += attempt.total_questions || 0
    totalCorrectAnswers += attempt.score || 0

    // Analyze topics from attempt answers
    if (Array.isArray(attempt.answers)) {
      for (const ans of attempt.answers) {
        const topic = ans.topic?.trim() || 'General'
        if (!topicStatsMap.has(topic)) {
          topicStatsMap.set(topic, { total: 0, correct: 0 })
        }
        const t = topicStatsMap.get(topic)!
        t.total += 1
        if (ans.isCorrect || ans.is_correct) {
          t.correct += 1
        }
      }
    }
  }

  const quizAccuracyPercent =
    totalQuestionsAnswered > 0
      ? Math.round((totalCorrectAnswers / totalQuestionsAnswered) * 100)
      : 0

  // 3. Topic Mastery
  const masteredTopics: TopicStat[] = []
  const requiresFocusTopics: TopicStat[] = []

  for (const [topic, stat] of topicStatsMap.entries()) {
    const accuracy = stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0
    const item: TopicStat = {
      topic,
      accuracy,
      totalQuestions: stat.total,
      correctQuestions: stat.correct,
    }

    if (accuracy >= 70) {
      masteredTopics.push(item)
    } else {
      requiresFocusTopics.push(item)
    }
  }

  masteredTopics.sort((a, b) => b.accuracy - a.accuracy)
  requiresFocusTopics.sort((a, b) => a.accuracy - b.accuracy)

  // 4. XP Level & Flashcard Mastery
  const levelMilestone = calculateLevelMilestone(xp)
  const nowIso = new Date().toISOString()
  const flashcardProgress: FlashcardProgressSummary = {
    total: flashcards.length,
    mastered: flashcards.filter(f => f.rating === 'knew_it').length,
    due: flashcards.filter(f => !f.next_due || f.next_due <= nowIso).length,
  }

  return {
    overallCompletionPercent,
    totalStudyTimeFormatted: formatStudyTime(totalStudySeconds),
    totalStudyTimeSeconds: totalStudySeconds,
    quizAccuracyPercent,
    levelMilestone,
    flashcardProgress,
    totalNotes,
    documentStats,
    masteredTopics,
    requiresFocusTopics,
  }
}

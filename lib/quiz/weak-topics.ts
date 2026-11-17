export interface AnswerRecord {
  topic: string
  isCorrect: boolean
}

export interface TopicAccuracy {
  topic: string
  total: number
  correct: number
  accuracy: number
  isWeak: boolean
}

/**
 * Calculates topic-by-topic accuracy from past quiz attempts and flags topics with < 70% accuracy.
 */
export function analyzeWeakTopics(answers: AnswerRecord[]): {
  topicStats: Record<string, TopicAccuracy>
  weakTopics: string[]
} {
  const stats: Record<string, { total: number; correct: number }> = {}

  for (const ans of answers) {
    const topic = ans.topic?.trim() || 'General'
    if (!stats[topic]) {
      stats[topic] = { total: 0, correct: 0 }
    }
    stats[topic].total += 1
    if (ans.isCorrect) {
      stats[topic].correct += 1
    }
  }

  const topicStats: Record<string, TopicAccuracy> = {}
  const weakTopics: string[] = []

  for (const [topic, data] of Object.entries(stats)) {
    const accuracy = data.total > 0 ? data.correct / data.total : 0
    const isWeak = accuracy < 0.7

    topicStats[topic] = {
      topic,
      total: data.total,
      correct: data.correct,
      accuracy,
      isWeak,
    }

    if (isWeak) {
      weakTopics.push(topic)
    }
  }

  return { topicStats, weakTopics }
}

import { describe, it, expect } from 'vitest'
import { analyzeWeakTopics, type AnswerRecord } from '@/lib/quiz/weak-topics'

describe('Weak Topics Analyzer', () => {
  it('returns empty stats and weakTopics for empty answers', () => {
    const { topicStats, weakTopics } = analyzeWeakTopics([])
    expect(Object.keys(topicStats)).toHaveLength(0)
    expect(weakTopics).toHaveLength(0)
  })

  it('correctly flags topics with <70% accuracy as weak', () => {
    const answers: AnswerRecord[] = [
      // Topic A: 1 correct out of 3 -> 33.3% (< 70%) -> WEAK
      { topic: 'Thermodynamics', isCorrect: true },
      { topic: 'Thermodynamics', isCorrect: false },
      { topic: 'Thermodynamics', isCorrect: false },

      // Topic B: 3 correct out of 4 -> 75% (>= 70%) -> STRONG
      { topic: 'Quantum Physics', isCorrect: true },
      { topic: 'Quantum Physics', isCorrect: true },
      { topic: 'Quantum Physics', isCorrect: true },
      { topic: 'Quantum Physics', isCorrect: false },

      // Topic C: 7 correct out of 10 -> 70% (>= 70%) -> STRONG
      ...Array(7).fill({ topic: 'Calculus', isCorrect: true }),
      ...Array(3).fill({ topic: 'Calculus', isCorrect: false }),
    ]

    const { topicStats, weakTopics } = analyzeWeakTopics(answers)

    expect(weakTopics).toEqual(['Thermodynamics'])
    expect(topicStats['Thermodynamics'].isWeak).toBe(true)
    expect(topicStats['Thermodynamics'].accuracy).toBeCloseTo(0.333, 2)
    expect(topicStats['Quantum Physics'].isWeak).toBe(false)
    expect(topicStats['Quantum Physics'].accuracy).toBe(0.75)
    expect(topicStats['Calculus'].isWeak).toBe(false)
    expect(topicStats['Calculus'].accuracy).toBe(0.7)
  })

  it('falls back to General topic if topic name is empty or whitespace', () => {
    const answers: AnswerRecord[] = [
      { topic: '', isCorrect: false },
      { topic: '   ', isCorrect: false },
    ]

    const { topicStats, weakTopics } = analyzeWeakTopics(answers)
    expect(weakTopics).toContain('General')
    expect(topicStats['General'].total).toBe(2)
    expect(topicStats['General'].correct).toBe(0)
    expect(topicStats['General'].isWeak).toBe(true)
  })
})

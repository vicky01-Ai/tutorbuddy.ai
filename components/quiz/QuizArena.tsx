'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  Trophy,
  CheckCircle,
  XCircle,
  Lightning,
  Sparkle,
  ArrowRight,
  ArrowClockwise,
  Target,
  ArrowSquareOut,
  FileText,
} from '@phosphor-icons/react'
import type { DocumentRow } from '@/app/actions/documents'
import type { QuizQuestion } from '@/lib/schemas/quiz'
import Link from 'next/link'

interface QuizArenaProps {
  documents: DocumentRow[]
  activeDocumentId?: string
}

export function QuizArena({ documents, activeDocumentId }: QuizArenaProps) {
  const [selectedDocId, setSelectedDocId] = useState(activeDocumentId || documents[0]?.id || '')
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium')
  const [questionCount, setQuestionCount] = useState<5 | 10 | 15>(5)
  const [weakTopicsOnly, setWeakTopicsOnly] = useState(false)

  // Quiz state
  const [quizId, setQuizId] = useState<string | null>(null)
  const [questions, setQuestions] = useState<QuizQuestion[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({})
  const [isGenerating, setIsGenerating] = useState(false)
  const [generationError, setGenerationError] = useState<string | null>(null)
  const [isCompleted, setIsCompleted] = useState(false)
  const [xpEarned, setXpEarned] = useState(0)
  const [weakTopicsList, setWeakTopicsList] = useState<string[]>([])

  // 1. Fetch weak topics for current document
  const fetchWeakTopics = useCallback(async (docId: string) => {
    if (!docId) return
    try {
      const res = await fetch(`/api/quiz/weak-topics?documentId=${docId}`)
      if (res.ok) {
        const json = await res.json()
        setWeakTopicsList(json.weakTopics || [])
      }
    } catch {}
  }, [])

  useEffect(() => {
    if (selectedDocId) {
      const raf = requestAnimationFrame(() => {
        fetchWeakTopics(selectedDocId)
      })
      return () => cancelAnimationFrame(raf)
    }
  }, [selectedDocId, fetchWeakTopics])

  // 2. Start / Generate New Quiz
  const startQuiz = async () => {
    if (!selectedDocId) return
    setIsGenerating(true)
    setGenerationError(null)
    setIsCompleted(false)
    setCurrentIndex(0)
    setSelectedAnswers({})
    setXpEarned(0)

    try {
      const res = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: selectedDocId,
          difficulty,
          questionCount,
          weakTopicsOnly,
        }),
      })

      const json = await res.json()
      if (!res.ok || json.error) {
        setGenerationError(json.error || 'Failed to generate quiz.')
        return
      }

      setQuizId(json.quiz.id)
      setQuestions(json.quiz.questions || [])
    } catch {
      setGenerationError('Network error while generating quiz.')
    } finally {
      setIsGenerating(false)
    }
  }

  // Current question data
  const currentQ = questions[currentIndex]
  const hasAnsweredCurrent = selectedAnswers[currentIndex] !== undefined
  const selectedOption = selectedAnswers[currentIndex]

  // Stats calculation
  const totalQ = questions.length
  let correctCount = 0
  let incorrectCount = 0
  Object.entries(selectedAnswers).forEach(([idxStr, chosen]) => {
    const q = questions[parseInt(idxStr, 10)]
    if (q) {
      if (q.correctOption === chosen) correctCount++
      else incorrectCount++
    }
  })
  const unansweredCount = totalQ - Object.keys(selectedAnswers).length

  // Handle option select
  const handleSelectOption = (optIdx: number) => {
    if (hasAnsweredCurrent) return
    setSelectedAnswers(prev => ({ ...prev, [currentIndex]: optIdx }))
    if (currentQ && currentQ.correctOption === optIdx) {
      setXpEarned(xp => xp + 20)
    }
  }

  // Handle Next / Finish
  const handleNext = async () => {
    if (currentIndex < totalQ - 1) {
      setCurrentIndex(i => i + 1)
    } else {
      // Submit attempt
      setIsCompleted(true)
      if (quizId && selectedDocId) {
        const answersPayload = questions.map((q, idx) => ({
          questionId: q.id,
          selectedOption: selectedAnswers[idx] ?? -1,
          topic: q.topic || 'General',
        }))
        try {
          await fetch('/api/quiz/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              quizId,
              documentId: selectedDocId,
              answers: answersPayload,
            }),
          })
          fetchWeakTopics(selectedDocId)
        } catch {}
      }
    }
  }

  const selectedDoc = documents.find(d => d.id === selectedDocId) || documents[0]

  return (
    <div className="space-y-6">
      {/* Header section matching design/Quiz view.png */}
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
          Quiz Arena
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Test your understanding with AI-generated quizzes from your selected document.
        </p>
      </div>

      {/* Control bar */}
      <div
        className="rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-4 shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-3 flex-wrap">
          {/* Document selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Selected Document:
            </span>
            <select
              value={selectedDocId}
              onChange={e => setSelectedDocId(e.target.value)}
              disabled={isGenerating}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border transition-all cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              {documents.map(d => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Difficulty selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Difficulty:
            </span>
            <select
              value={difficulty}
              onChange={e => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
              disabled={isGenerating}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border transition-all cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <option value="easy">Easy</option>
              <option value="medium">Moderate (Medium)</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          {/* Question count selector */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Questions:
            </span>
            <select
              value={questionCount}
              onChange={e => setQuestionCount(parseInt(e.target.value, 10) as 5 | 10 | 15)}
              disabled={isGenerating}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border transition-all cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={15}>15</option>
            </select>
          </div>

          {/* Weak topic filter toggle */}
          {weakTopicsList.length > 0 && (
            <button
              onClick={() => setWeakTopicsOnly(w => !w)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                weakTopicsOnly ? 'bg-amber-100 text-amber-900 border-amber-300' : 'text-muted'
              }`}
              style={{
                backgroundColor: weakTopicsOnly ? '#FFECC4' : 'var(--bg-page)',
                color: weakTopicsOnly ? '#B45309' : 'var(--text-muted)',
                borderColor: 'var(--border)',
              }}
            >
              <Target size={14} weight="bold" />
              <span>Weak Topics ({weakTopicsList.length})</span>
            </button>
          )}
        </div>

        {/* Start / Retake Action Button */}
        <button
          onClick={startQuiz}
          disabled={isGenerating || !selectedDocId}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white shadow-sm hover:brightness-105 active:scale-95 transition-all disabled:opacity-50"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          {isGenerating ? (
            <>
              <Sparkle size={16} className="animate-spin" />
              <span>Generating Quiz...</span>
            </>
          ) : questions.length > 0 ? (
            <>
              <ArrowClockwise size={16} weight="bold" />
              <span>Retake Quiz</span>
            </>
          ) : (
            <>
              <Sparkle size={16} weight="fill" />
              <span>Start New Quiz</span>
            </>
          )}
        </button>
      </div>

      {generationError && (
        <div
          className="p-4 rounded-xl text-sm border flex items-center gap-2"
          style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)', borderColor: 'var(--danger)' }}
        >
          <XCircle size={18} weight="fill" />
          <span>{generationError}</span>
        </div>
      )}

      {/* Main Gameplay Screen matching design/Quiz view.png */}
      {questions.length > 0 && !isCompleted && currentQ && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Question & 4 MCQ Options (5 cols) */}
          <div
            className="lg:col-span-5 rounded-2xl p-6 border shadow-sm space-y-6"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div>
              <span className="text-xs font-bold uppercase tracking-wider block mb-2" style={{ color: 'var(--text-muted)' }}>
                Question {currentIndex + 1} of {totalQ}
              </span>
              <h2 className="text-lg font-bold leading-snug" style={{ color: 'var(--text)' }}>
                {currentQ.question}
              </h2>
            </div>

            {/* 4 Options */}
            <div className="space-y-3">
              {currentQ.options.map((opt, optIdx) => {
                const label = ['A', 'B', 'C', 'D'][optIdx]
                const isSelected = selectedOption === optIdx
                const isCorrect = currentQ.correctOption === optIdx

                let borderColor = 'var(--border)'
                let bgColor = 'var(--surface)'
                let textColor = 'var(--text)'

                if (hasAnsweredCurrent) {
                  if (isCorrect) {
                    borderColor = 'var(--success)'
                    bgColor = 'var(--success-bg)'
                    textColor = 'var(--success)'
                  } else if (isSelected && !isCorrect) {
                    borderColor = 'var(--danger)'
                    bgColor = 'var(--danger-bg)'
                    textColor = 'var(--danger)'
                  }
                } else if (isSelected) {
                  borderColor = 'var(--primary)'
                  bgColor = 'var(--primary-soft)'
                }

                return (
                  <button
                    key={optIdx}
                    onClick={() => handleSelectOption(optIdx)}
                    disabled={hasAnsweredCurrent}
                    className="w-full flex items-center justify-between p-4 rounded-xl border text-sm font-medium text-left transition-all hover:scale-[1.01] active:scale-[0.99] disabled:cursor-default"
                    style={{
                      borderColor,
                      backgroundColor: bgColor,
                      color: textColor,
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0 border"
                        style={{
                          borderColor: 'currentColor',
                          backgroundColor: 'var(--bg-page)',
                        }}
                      >
                        {label}
                      </span>
                      <span>{opt}</span>
                    </div>

                    {hasAnsweredCurrent && isCorrect && (
                      <CheckCircle size={20} weight="fill" style={{ color: 'var(--success)' }} />
                    )}
                    {hasAnsweredCurrent && isSelected && !isCorrect && (
                      <XCircle size={20} weight="fill" style={{ color: 'var(--danger)' }} />
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Middle Column: Explanation Box (4 cols) */}
          <div
            className="lg:col-span-4 rounded-2xl p-6 border shadow-sm min-h-[380px] flex flex-col justify-between"
            style={{
              backgroundColor: hasAnsweredCurrent ? 'var(--surface)' : 'var(--bg-page)',
              borderColor: 'var(--border)',
            }}
          >
            {hasAnsweredCurrent ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  {selectedOption === currentQ.correctOption ? (
                    <span className="text-base font-bold flex items-center gap-1.5" style={{ color: 'var(--success)' }}>
                      Correct! 🎉
                    </span>
                  ) : (
                    <span className="text-base font-bold flex items-center gap-1.5" style={{ color: 'var(--danger)' }}>
                      Not quite 💭
                    </span>
                  )}
                </div>

                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--text-muted)' }}>
                    Explanation:
                  </h4>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text)' }}>
                    {currentQ.explanation}
                  </p>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--success-bg)', borderColor: 'var(--success)' }}>
                    <span className="font-bold text-success block">✓ Why correct:</span>
                    <span style={{ color: 'var(--text)' }}>{currentQ.whyCorrect}</span>
                  </div>
                  {currentQ.whyIncorrect && (
                    <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)' }}>
                      <span className="font-semibold text-muted block">• Review distractor:</span>
                      <span style={{ color: 'var(--text-muted)' }}>{currentQ.whyIncorrect}</span>
                    </div>
                  )}
                </div>

                {currentQ.sourcePage && (
                  <div className="text-xs pt-2" style={{ color: 'var(--text-muted)' }}>
                    Need help? Re-read on{' '}
                    <Link
                      href={`/chat?doc=${selectedDocId}`}
                      className="font-bold underline text-primary inline-flex items-center gap-0.5"
                    >
                      Page {currentQ.sourcePage}
                      <ArrowSquareOut size={12} />
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-muted">
                <Trophy size={36} className="opacity-40 mb-3" />
                <p className="text-sm">Select an option on the left to reveal the teacher explanation and score.</p>
              </div>
            )}

            {hasAnsweredCurrent && (
              <button
                onClick={handleNext}
                className="mt-6 w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-sm text-white shadow-sm hover:brightness-105 active:scale-95 transition-all"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                <span>{currentIndex < totalQ - 1 ? 'Next Question' : 'Finish Quiz'}</span>
                <ArrowRight size={16} weight="bold" />
              </button>
            )}
          </div>

          {/* Right Column: Live Stats Panel (3 cols) */}
          <div
            className="lg:col-span-3 rounded-2xl p-6 border shadow-sm space-y-6"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            <div>
              <div className="flex items-center justify-between text-xs font-semibold mb-2" style={{ color: 'var(--text-muted)' }}>
                <span>Question {currentIndex + 1} of {totalQ}</span>
                <span>In progress</span>
              </div>
              <div className="w-full bg-black/10 dark:bg-white/10 rounded-full h-2 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.round(((currentIndex + 1) / totalQ) * 100)}%`,
                    backgroundColor: 'var(--primary)',
                  }}
                />
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--text-muted)' }}>Correct:</span>
                <span className="font-bold" style={{ color: 'var(--success)' }}>
                  {correctCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--text-muted)' }}>Incorrect:</span>
                <span className="font-bold" style={{ color: 'var(--danger)' }}>
                  {incorrectCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span style={{ color: 'var(--text-muted)' }}>Unanswered:</span>
                <span className="font-bold" style={{ color: 'var(--text)' }}>
                  {unansweredCount}
                </span>
              </div>
            </div>

            <div
              className="flex items-center gap-2 p-3 rounded-xl font-bold text-sm"
              style={{ backgroundColor: 'var(--xp-bg)', color: 'var(--primary)' }}
            >
              <Lightning size={18} weight="fill" />
              <span>+{xpEarned} XP Earned</span>
            </div>
          </div>
        </div>
      )}

      {/* Results View */}
      {isCompleted && (
        <div
          className="max-w-2xl mx-auto rounded-2xl p-8 border text-center shadow-lg space-y-6"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto"
            style={{ backgroundColor: 'var(--streak-bg)', color: '#B45309' }}
          >
            <Trophy size={36} weight="fill" />
          </div>

          <div>
            <h2 className="text-2xl font-extrabold" style={{ color: 'var(--text)' }}>
              Quiz Completed!
            </h2>
            <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
              Great effort reviewing &quot;{selectedDoc?.name}&quot;
            </p>
          </div>

          {/* Score Cards */}
          <div className="grid grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border bg-page" style={{ borderColor: 'var(--border)' }}>
              <span className="text-xs text-muted block mb-1">Score</span>
              <span className="text-2xl font-extrabold" style={{ color: 'var(--primary)' }}>
                {correctCount} / {totalQ}
              </span>
            </div>
            <div className="p-4 rounded-xl border bg-page" style={{ borderColor: 'var(--border)' }}>
              <span className="text-xs text-muted block mb-1">Accuracy</span>
              <span className="text-2xl font-extrabold" style={{ color: 'var(--success)' }}>
                {Math.round((correctCount / totalQ) * 100)}%
              </span>
            </div>
            <div className="p-4 rounded-xl border bg-page" style={{ borderColor: 'var(--border)' }}>
              <span className="text-xs text-muted block mb-1">XP Gained</span>
              <span className="text-2xl font-extrabold" style={{ color: '#B45309' }}>
                +{xpEarned} XP
              </span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-3 pt-4">
            <button
              onClick={startQuiz}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-sm text-white shadow-sm hover:brightness-105 transition-all"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              <ArrowClockwise size={16} weight="bold" />
              <span>Retake Quiz</span>
            </button>
            <Link
              href="/documents"
              className="px-5 py-2.5 rounded-xl text-sm font-semibold border hover:bg-black/5 dark:hover:bg-white/5 transition-all"
              style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
            >
              Back to Documents
            </Link>
          </div>
        </div>
      )}

      {/* Initial Empty State before starting quiz */}
      {questions.length === 0 && !isGenerating && (
        <div
          className="rounded-2xl p-12 text-center border my-8 flex flex-col items-center justify-center"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            <FileText size={32} weight="bold" />
          </div>
          <h3 className="text-xl font-bold mb-2" style={{ color: 'var(--text)' }}>
            Ready to test your knowledge?
          </h3>
          <p className="text-sm max-w-md mb-6 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Choose your difficulty and number of questions above, then click &quot;Start New Quiz&quot; to test your understanding of your study materials.
          </p>
          <button
            onClick={startQuiz}
            className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm text-white shadow-sm hover:brightness-105 active:scale-95 transition-all"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Sparkle size={18} weight="fill" />
            <span>Generate Quiz Now</span>
          </button>
        </div>
      )}
    </div>
  )
}

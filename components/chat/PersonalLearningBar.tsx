'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  GraduationCap,
  Target,
  Cards,
  Exam,
  Notebook,
  ChartLineUp,
  X,
  Sparkle,
} from '@phosphor-icons/react'

export type TeachingLevel = 'beginner' | 'intermediate' | 'advanced'

interface LearningProgressPayload {
  xp: number
  levelMilestone: {
    level: number
    rankTitle: string
    progressPercent: number
  }
  documentProgress: {
    documentId: string
    name: string
    studiedPages: number
    totalPages: number
    completionPercent: number
  } | null
  quizStats: {
    attemptsCount: number
    accuracyPercent: number
    masteredTopics: string[]
    weakTopics: string[]
  }
  flashcardsStats: {
    total: number
    mastered: number
    due: number
  }
  notesCount: number
  recommendedAction: string
}

interface PersonalLearningBarProps {
  isOpen: boolean
  documentId: string | null
  teachingLevel: TeachingLevel
  onChangeLevel: (level: TeachingLevel) => void
  onGeneratePracticeQuestions: () => void
  onGenerateRevisionNotes: () => void
  onClose: () => void
}

const LEVELS: Array<{ id: TeachingLevel; label: string; hint: string }> = [
  { id: 'beginner', label: 'Beginner', hint: 'Intuitive basics & analogies' },
  { id: 'intermediate', label: 'Intermediate', hint: 'Balanced depth & examples' },
  { id: 'advanced', label: 'Advanced', hint: 'Formal proofs & edge cases' },
]

export function PersonalLearningBar({
  isOpen,
  documentId,
  teachingLevel,
  onChangeLevel,
  onGeneratePracticeQuestions,
  onGenerateRevisionNotes,
  onClose,
}: PersonalLearningBarProps) {
  const [progress, setProgress] = useState<LearningProgressPayload | null>(null)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)

  const targetKey = documentId || 'general'
  const isLoading = isOpen && loadedKey !== targetKey

  useEffect(() => {
    if (!isOpen || loadedKey === targetKey) return
    let cancelled = false

    fetch(`/api/learning/progress?documentId=${encodeURIComponent(targetKey)}`)
      .then(res => (res?.ok ? res.json().catch(() => null) : null))
      .then(json => {
        if (cancelled) return
        if (json && json.levelMilestone) {
          setProgress(json)
        }
        setLoadedKey(targetKey)
      })
      .catch(() => {
        if (!cancelled) setLoadedKey(targetKey)
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, loadedKey, targetKey])

  if (!isOpen) return null

  const docQuery = documentId ? `?doc=${encodeURIComponent(documentId)}` : ''

  return (
    <div
      data-testid="personal-learning-bar"
      className="border-b px-3.5 py-3 flex-shrink-0 space-y-2.5"
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
          <GraduationCap size={16} weight="fill" style={{ color: 'var(--primary)' }} />
          Personal Learning &amp; Level
        </span>

        <div className="flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Teaching level"
            className="inline-flex items-center p-0.5 rounded-xl border"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
          >
            {LEVELS.map(lvl => {
              const active = teachingLevel === lvl.id
              return (
                <button
                  key={lvl.id}
                  type="button"
                  data-testid={`level-btn-${lvl.id}`}
                  aria-pressed={active}
                  title={lvl.hint}
                  onClick={() => onChangeLevel(lvl.id)}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--primary)' : 'transparent',
                    color: active ? '#FFFFFF' : 'var(--text-muted)',
                  }}
                >
                  {lvl.label}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close personal learning panel"
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Learning Progress Snapshot */}
      {isLoading ? (
        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          Loading personalized learning stats...
        </p>
      ) : progress ? (
        <div
          data-testid="learning-progress-snapshot"
          className="rounded-xl border p-2.5 text-[11px] space-y-2"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-bold" style={{ color: 'var(--primary)' }}>
              Lv.{progress.levelMilestone.level} {progress.levelMilestone.rankTitle} ({progress.xp} XP)
            </span>
            {progress.documentProgress && (
              <span style={{ color: 'var(--text)' }}>
                Pages: <strong>{progress.documentProgress.completionPercent}%</strong>
              </span>
            )}
            <span style={{ color: 'var(--text)' }}>
              Quiz Accuracy: <strong>{progress.quizStats.accuracyPercent}%</strong>
            </span>
            <span style={{ color: 'var(--text)' }}>
              Flashcards: <strong>{progress.flashcardsStats.mastered}/{progress.flashcardsStats.total}</strong>
              {progress.flashcardsStats.due > 0 ? ` (${progress.flashcardsStats.due} due)` : ''}
            </span>
            <span style={{ color: 'var(--text)' }}>
              Revision Notes: <strong>{progress.notesCount}</strong>
            </span>
          </div>

          {progress.quizStats.weakTopics.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-semibold flex items-center gap-1" style={{ color: 'var(--danger)' }}>
                <Target size={12} weight="bold" />
                Focus Topics:
              </span>
              {progress.quizStats.weakTopics.map(t => (
                <span
                  key={t}
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                  style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)' }}
                >
                  {t}
                </span>
              ))}
            </div>
          )}

          <p style={{ color: 'var(--text-muted)' }}>{progress.recommendedAction}</p>
        </div>
      ) : null}

      {/* Quick Personalized Study Actions */}
      <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
        <button
          type="button"
          data-testid="quick-practice-questions-btn"
          onClick={onGeneratePracticeQuestions}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold text-white hover:brightness-105 cursor-pointer"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          <Sparkle size={12} weight="fill" />
          <span>Practice Questions</span>
        </button>

        <button
          type="button"
          data-testid="quick-revision-notes-btn"
          onClick={onGenerateRevisionNotes}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <Notebook size={12} weight="bold" style={{ color: 'var(--primary)' }} />
          <span>Revision Notes</span>
        </button>

        <Link
          href={`/quiz${docQuery}`}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border hover:bg-black/5 dark:hover:bg-white/5"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <Exam size={12} weight="bold" style={{ color: 'var(--primary)' }} />
          <span>Quizzes</span>
        </Link>

        <Link
          href={`/flashcards${docQuery}`}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border hover:bg-black/5 dark:hover:bg-white/5"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <Cards size={12} weight="bold" style={{ color: 'var(--primary)' }} />
          <span>Flashcards</span>
        </Link>

        <Link
          href="/notes"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border hover:bg-black/5 dark:hover:bg-white/5"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <Notebook size={12} />
          <span>Saved Notes</span>
        </Link>

        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border hover:bg-black/5 dark:hover:bg-white/5"
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          <ChartLineUp size={12} weight="bold" style={{ color: 'var(--primary)' }} />
          <span>Progress</span>
        </Link>
      </div>
    </div>
  )
}

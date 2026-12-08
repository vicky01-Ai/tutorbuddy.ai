'use client'

import Link from 'next/link'
import {
  CheckCircle,
  FileText,
  ArrowRight,
  Star,
} from '@phosphor-icons/react'
import type { DashboardSummary } from '@/lib/dashboard/analytics'
import type { StreakStats } from '@/lib/dashboard/streak'

interface DashboardViewProps {
  analytics: DashboardSummary
  streakStats: StreakStats
  userDisplayName: string
}

export function DashboardView({
  analytics,
  streakStats,
  userDisplayName,
}: DashboardViewProps) {
  const {
    overallCompletionPercent,
    totalStudyTimeFormatted,
    quizAccuracyPercent,
    levelMilestone,
    flashcardProgress,
    totalNotes = 0,
    documentStats,
    masteredTopics,
    requiresFocusTopics,
  } = analytics

  const { currentStreak, totalActiveDays, heatmap } = streakStats

  // Circumference for SVG Progress Ring (radius = 42, circumference = 2 * PI * 42 ≈ 263.89)
  const ringRadius = 42
  const ringCircumference = 2 * Math.PI * ringRadius
  const strokeDashoffset =
    ringCircumference - (overallCompletionPercent / 100) * ringCircumference

  // Unique months in heatmap for labels
  const monthLabels = Array.from(new Set(heatmap.map(h => h.month)))

  return (
    <div className="space-y-6">
      {/* Header section matching design/Dashboad view.png */}
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
          Dashboard
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Welcome back, <strong style={{ color: 'var(--text)' }}>{userDisplayName}</strong>. Tracking your learning journey, milestones, and daily triumphs.
        </p>
      </div>

      {/* Top Grid: Overall Study Completion + XP Milestones */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Top-Left Card: Overall Study Completion (7 cols) */}
        <div
          className="lg:col-span-7 rounded-2xl p-6 border shadow-xs flex flex-col justify-between"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="text-base font-bold mb-4" style={{ color: 'var(--text)' }}>
            Overall Study Completion
          </h2>

          <div className="flex items-center justify-between gap-6 flex-wrap my-auto py-2">
            {/* SVG Progress Ring */}
            <div className="flex items-center gap-4">
              <div className="relative w-28 h-28 flex items-center justify-center flex-shrink-0">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  {/* Background Track */}
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    className="stroke-black/5 dark:stroke-white/10"
                    strokeWidth="10"
                    fill="transparent"
                  />
                  {/* Progress Ring */}
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    stroke="var(--primary)"
                    strokeWidth="10"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-700 ease-out"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
                    {overallCompletionPercent}%
                  </span>
                </div>
              </div>
            </div>

            {/* Vertical Divider */}
            <div className="hidden sm:block w-px h-16 self-center" style={{ backgroundColor: 'var(--border)' }} />

            {/* Stat 1: Study Consistency */}
            <div className="space-y-0.5">
              <span className="text-xs font-semibold block" style={{ color: 'var(--text-muted)' }}>
                Study Consistency
              </span>
              <div className="text-2xl font-extrabold" style={{ color: 'var(--text)' }}>
                {totalStudyTimeFormatted}
              </div>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                total study time
              </span>
            </div>

            {/* Vertical Divider */}
            <div className="hidden sm:block w-px h-16 self-center" style={{ backgroundColor: 'var(--border)' }} />

            {/* Stat 2: Quiz Accuracy */}
            <div className="space-y-0.5">
              <span className="text-xs font-semibold block" style={{ color: 'var(--text-muted)' }}>
                Quiz Accuracy
              </span>
              <div className="text-2xl font-extrabold" style={{ color: 'var(--text)' }}>
                {quizAccuracyPercent}%
              </div>
              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-success">
                <span>▲ +3% this week</span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t mt-4 flex items-center justify-between gap-2 flex-wrap text-xs" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center gap-3 flex-wrap" style={{ color: 'var(--text-muted)' }}>
              <span>
                {documentStats.filter(d => d.isCompleted).length} of {documentStats.length} docs completed
              </span>
              {flashcardProgress && (
                <span>
                  Flashcards: <strong style={{ color: 'var(--text)' }}>{flashcardProgress.mastered}/{flashcardProgress.total}</strong> mastered
                </span>
              )}
              <span>
                Revision Notes: <strong style={{ color: 'var(--text)' }}>{totalNotes}</strong>
              </span>
            </div>
            <Link href="/documents" className="font-semibold text-primary hover:underline inline-flex items-center gap-1">
              <span>View Materials</span>
              <ArrowRight size={12} />
            </Link>
          </div>
        </div>

        {/* Top-Right Card: XP Milestones & Activity Heatmap (5 cols) */}
        <div
          className="lg:col-span-5 rounded-2xl p-6 border shadow-xs flex flex-col justify-between space-y-4"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          {/* XP Milestones Header */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
                XP Milestones
              </h2>
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: 'var(--streak-bg)', color: '#B45309' }}
              >
                <Star size={16} weight="fill" />
              </div>
            </div>

            {/* Progress Bar with level text */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span style={{ color: 'var(--text)' }}>
                  {levelMilestone.currentXp.toLocaleString()} / {levelMilestone.nextLevelXp.toLocaleString()} XP to Level {levelMilestone.level + 1} ({levelMilestone.rankTitle})
                </span>
                <span style={{ color: 'var(--primary)' }}>{levelMilestone.progressPercent}%</span>
              </div>
              <div className="w-full bg-black/10 dark:bg-white/10 rounded-full h-2.5 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${levelMilestone.progressPercent}%`,
                    backgroundColor: 'var(--primary)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Divider */}
          <div className="w-full h-px" style={{ backgroundColor: 'var(--border)' }} />

          {/* Study Activity Heatmap */}
          <div>
            <div className="flex items-center justify-between mb-3 text-xs">
              <span className="font-bold" style={{ color: 'var(--text)' }}>
                Study Activity
              </span>
              <span className="font-medium" style={{ color: 'var(--text-muted)' }}>
                Daily Streak: <strong className="text-amber-600">{currentStreak} Days</strong> • Active Days: {totalActiveDays}
              </span>
            </div>

            {/* Heatmap Grid matching design */}
            <div className="p-3 rounded-xl border bg-page" style={{ borderColor: 'var(--border)' }}>
              <div className="grid grid-flow-col grid-rows-4 gap-1.5 justify-start overflow-x-auto pb-1 scrollbar-none">
                {heatmap.map(day => (
                  <div
                    key={day.date}
                    title={`${day.date}: ${day.active ? 'Active study session' : 'No activity logged'}`}
                    className="w-4 h-4 rounded-md transition-all hover:scale-110"
                    style={{
                      backgroundColor:
                        day.intensity === 3
                          ? 'var(--primary)'
                          : day.intensity === 2
                          ? '#60A5FA'
                          : day.intensity === 1
                          ? 'var(--primary-soft)'
                          : 'var(--surface)',
                      border: '1px solid var(--border)',
                    }}
                  />
                ))}
              </div>

              {/* Month Axis Labels */}
              <div className="flex items-center justify-between text-[10px] pt-2 px-1 text-muted" style={{ color: 'var(--text-muted)' }}>
                {monthLabels.slice(-6).map((m, idx) => (
                  <span key={idx}>{m}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Grid: Document Completion + Topic Mastery */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Bottom-Left Card: Document Completion (7 cols) */}
        <div
          className="lg:col-span-7 rounded-2xl p-6 border shadow-xs space-y-4"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
              Document Completion
            </h2>
            <Link href="/documents" className="text-xs font-semibold text-primary hover:underline">
              View All
            </Link>
          </div>

          {documentStats.length > 0 ? (
            <div className="space-y-4">
              {documentStats.slice(0, 5).map(doc => {
                return (
                  <div key={doc.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 max-w-[70%]">
                        {doc.isCompleted ? (
                          <CheckCircle size={16} weight="fill" style={{ color: 'var(--success)' }} />
                        ) : (
                          <FileText size={16} style={{ color: 'var(--primary)' }} />
                        )}
                        <span className="font-semibold truncate" style={{ color: 'var(--text)' }}>
                          {doc.name}
                        </span>
                      </div>

                      {doc.isCompleted ? (
                        <span className="font-bold text-success flex items-center gap-1">
                          ✔ 100% studied
                        </span>
                      ) : (
                        <span className="font-medium" style={{ color: 'var(--text-muted)' }}>
                          {doc.progressPercent}% studied
                        </span>
                      )}
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-black/5 dark:bg-white/10 rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${doc.progressPercent}%`,
                          backgroundColor: doc.isCompleted ? 'var(--success)' : 'var(--primary)',
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="text-center py-8 text-muted">
              <FileText size={32} className="mx-auto mb-2 opacity-50" />
              <p className="text-sm">No study documents uploaded yet.</p>
              <Link href="/documents" className="text-xs font-bold text-primary underline mt-1 inline-block">
                Upload your first document
              </Link>
            </div>
          )}
        </div>

        {/* Bottom-Right Card: Topic Mastery & Analysis (5 cols) */}
        <div
          className="lg:col-span-5 rounded-2xl p-6 border shadow-xs space-y-4"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold" style={{ color: 'var(--text)' }}>
              Topic Mastery & Analysis
            </h2>
            <Link href="/quiz" className="text-xs font-semibold text-primary hover:underline">
              Take Quiz
            </Link>
          </div>

          {/* Mastered Topics */}
          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>
              Mastered Topics (≥ 70%)
            </span>
            {masteredTopics.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {masteredTopics.slice(0, 6).map(t => (
                  <span
                    key={t.topic}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 shadow-2xs"
                    style={{
                      backgroundColor: 'var(--success-bg)',
                      borderColor: 'var(--success)',
                      color: 'var(--success)',
                    }}
                  >
                    <span>{t.topic}</span>
                    <span className="font-bold">• {t.accuracy}%</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
                No mastered topics yet. Score 70%+ on quiz topics to add them here.
              </p>
            )}
          </div>

          {/* Requires Focus */}
          <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
            <span className="text-xs font-bold uppercase tracking-wider block" style={{ color: 'var(--text-muted)' }}>
              Requires Focus (&lt; 70%)
            </span>
            {requiresFocusTopics.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {requiresFocusTopics.slice(0, 6).map(t => (
                  <span
                    key={t.topic}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 shadow-2xs"
                    style={{
                      backgroundColor: '#FFECC4',
                      borderColor: '#F59E0B',
                      color: '#B45309',
                    }}
                  >
                    <span>{t.topic}</span>
                    <span className="font-bold">• {t.accuracy}%</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
                No weak topics flagged. Great work!
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

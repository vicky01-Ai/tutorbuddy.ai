'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  FileText,
  TreeStructure,
  CalendarCheck,
  Timer,
  Play,
  Pause,
  ArrowClockwise,
  Sparkle,
  CheckCircle,
  Lightbulb,
  Clock,
} from '@phosphor-icons/react'
import type { DocumentRow } from '@/app/actions/documents'
import type {
  OnePageSummaryPayload,
  MindMapPayload,
  MindMapNode,
  StudyPlanPayload,
} from '@/lib/schemas/study-tools'

interface StudyToolsViewProps {
  documents: DocumentRow[]
  activeDocumentId?: string
}

type ToolTab = 'summary' | 'mindmap' | 'plan' | 'pomodoro'

export function StudyToolsView({ documents, activeDocumentId }: StudyToolsViewProps) {
  const [selectedDocId, setSelectedDocId] = useState(activeDocumentId || documents[0]?.id || '')
  const [activeTab, setActiveTab] = useState<ToolTab>('summary')

  // One-page Summary state
  const [summary, setSummary] = useState<OnePageSummaryPayload | null>(null)
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false)

  // Mind-Map state
  const [mindMap, setMindMap] = useState<MindMapPayload | null>(null)
  const [isGeneratingMindMap, setIsGeneratingMindMap] = useState(false)

  // Exam Study Plan state
  const defaultExamDate = () => {
    const d = new Date()
    d.setDate(d.getDate() + 14)
    return d.toISOString().split('T')[0]
  }
  const [examDate, setExamDate] = useState<string>(defaultExamDate())
  const [hoursPerDay, setHoursPerDay] = useState<number>(2)
  const [studyPlan, setStudyPlan] = useState<StudyPlanPayload | null>(null)
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false)
  const [toolError, setToolError] = useState<string | null>(null)

  // Pomodoro Timer state
  const [timerSeconds, setTimerSeconds] = useState(25 * 60)
  const [timerRunning, setTimerRunning] = useState(false)
  const [pomodoroMode, setPomodoroMode] = useState<'focus' | 'break'>('focus')
  const [completedSessions, setCompletedSessions] = useState(0)

  // 1. Fetch cached summary, mindmap, plan on doc change
  const fetchCachedTools = useCallback(async (docId: string) => {
    if (!docId) return
    try {
      const [sumRes, mapRes, planRes] = await Promise.all([
        fetch(`/api/study-tools/summary?documentId=${docId}`),
        fetch(`/api/study-tools/mindmap?documentId=${docId}`),
        fetch(`/api/study-tools/plan?documentId=${docId}`),
      ])

      if (sumRes.ok) {
        const json = await sumRes.json()
        setSummary(json.summary)
      }
      if (mapRes.ok) {
        const json = await mapRes.json()
        setMindMap(json.mindMap)
      }
      if (planRes.ok) {
        const json = await planRes.json()
        setStudyPlan(json.plan)
      }
    } catch {}
  }, [])

  useEffect(() => {
    if (selectedDocId) {
      const raf = requestAnimationFrame(() => {
        fetchCachedTools(selectedDocId)
      })
      return () => cancelAnimationFrame(raf)
    }
  }, [selectedDocId, fetchCachedTools])

  // 2. Generate One-Page Summary
  const handleGenerateSummary = async () => {
    if (!selectedDocId) return
    setIsGeneratingSummary(true)
    setToolError(null)
    try {
      const res = await fetch('/api/study-tools/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId: selectedDocId }),
      })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.summary) {
        setSummary(json.summary)
      } else {
        setToolError(json?.error || 'Failed to generate summary.')
      }
    } catch {
      setToolError('Network error while generating summary.')
    } finally {
      setIsGeneratingSummary(false)
    }
  }

  // 3. Generate Mind-Map
  const handleGenerateMindMap = async () => {
    if (!selectedDocId) return
    setIsGeneratingMindMap(true)
    setToolError(null)
    try {
      const res = await fetch('/api/study-tools/mindmap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId: selectedDocId }),
      })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.mindMap) {
        setMindMap(json.mindMap)
      } else {
        setToolError(json?.error || 'Failed to generate mind map.')
      }
    } catch {
      setToolError('Network error while generating mind map.')
    } finally {
      setIsGeneratingMindMap(false)
    }
  }

  // 4. Generate Study Plan
  const handleGeneratePlan = async () => {
    if (!selectedDocId || !examDate) return
    setIsGeneratingPlan(true)
    setToolError(null)
    try {
      const res = await fetch('/api/study-tools/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: selectedDocId,
          examDate,
          hoursPerDay,
        }),
      })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.plan) {
        setStudyPlan(json.plan)
      } else {
        setToolError(json?.error || 'Failed to generate study plan.')
      }
    } catch {
      setToolError('Network error while generating study plan.')
    } finally {
      setIsGeneratingPlan(false)
    }
  }

  // 5. Pomodoro Timer Ticker
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null
    if (timerRunning) {
      interval = setInterval(() => {
        setTimerSeconds(sec => {
          if (sec <= 1) {
            // Session complete
            if (pomodoroMode === 'focus') {
              setCompletedSessions(c => c + 1)
              // Log 25 minutes of activity & award 25 XP
              fetch('/api/study-activity/track', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  durationSeconds: 25 * 60,
                  pagesStudied: 2,
                  xpEarned: 25,
                }),
              }).catch(() => {})

              setPomodoroMode('break')
              return 5 * 60
            } else {
              setPomodoroMode('focus')
              return 25 * 60
            }
          }
          return sec - 1
        })
      }, 1000)
    }
    return () => {
      if (interval) clearInterval(interval)
    }
  }, [timerRunning, pomodoroMode])

  const formatTimerTime = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60)
    const secs = totalSec % 60
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }

  // Mind map node renderer
  const renderMindMapBranch = (node: MindMapNode, depth = 0) => {
    const colors = ['#2366F2', '#2E9E57', '#8B5CF6', '#F59E0B', '#EC4899']
    const color = colors[depth % colors.length]

    return (
      <div key={node.id} className="pl-4 border-l-2 my-2 space-y-2" style={{ borderColor: color }}>
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: color }}
          />
          <span className="font-bold text-sm" style={{ color: 'var(--text)' }}>
            {node.label}
          </span>
          {node.description && (
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              — {node.description}
            </span>
          )}
        </div>

        {node.children && node.children.length > 0 && (
          <div className="pl-2">
            {node.children.map(child => renderMindMapBranch(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
            Study Tools & Exam Prep
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
            AI-powered summaries, interactive mind-maps, day-by-day exam roadmaps, and Pomodoro focus.
          </p>
        </div>

        {/* Document Selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Active Document:
          </span>
          <select
            value={selectedDocId}
            onChange={e => setSelectedDocId(e.target.value)}
            className="px-3 py-2 rounded-xl text-xs font-semibold outline-none border cursor-pointer max-w-[220px] truncate"
            style={{
              backgroundColor: 'var(--surface)',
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
      </div>

      {/* Tabs navigation */}
      <div
        className="flex items-center gap-2 p-1.5 rounded-2xl border bg-surface overflow-x-auto scrollbar-none"
        style={{ borderColor: 'var(--border)' }}
      >
        <button
          onClick={() => setActiveTab('summary')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'summary' ? 'text-white shadow-xs' : 'text-muted hover:text-text'
          }`}
          style={{
            backgroundColor: activeTab === 'summary' ? 'var(--primary)' : 'transparent',
            color: activeTab === 'summary' ? '#FFFFFF' : 'var(--text-muted)',
          }}
        >
          <FileText size={16} weight="bold" />
          <span>One-Page Summary</span>
        </button>

        <button
          onClick={() => setActiveTab('mindmap')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'mindmap' ? 'text-white shadow-xs' : 'text-muted hover:text-text'
          }`}
          style={{
            backgroundColor: activeTab === 'mindmap' ? 'var(--primary)' : 'transparent',
            color: activeTab === 'mindmap' ? '#FFFFFF' : 'var(--text-muted)',
          }}
        >
          <TreeStructure size={16} weight="bold" />
          <span>Interactive Mind-Map</span>
        </button>

        <button
          onClick={() => setActiveTab('plan')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'plan' ? 'text-white shadow-xs' : 'text-muted hover:text-text'
          }`}
          style={{
            backgroundColor: activeTab === 'plan' ? 'var(--primary)' : 'transparent',
            color: activeTab === 'plan' ? '#FFFFFF' : 'var(--text-muted)',
          }}
        >
          <CalendarCheck size={16} weight="bold" />
          <span>Exam Study Plan</span>
        </button>

        <button
          onClick={() => setActiveTab('pomodoro')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'pomodoro' ? 'text-white shadow-xs' : 'text-muted hover:text-text'
          }`}
          style={{
            backgroundColor: activeTab === 'pomodoro' ? 'var(--primary)' : 'transparent',
            color: activeTab === 'pomodoro' ? '#FFFFFF' : 'var(--text-muted)',
          }}
        >
          <Timer size={16} weight="bold" />
          <span>Pomodoro Timer</span>
        </button>
      </div>

      {toolError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl text-sm font-medium border"
          style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)', borderColor: 'var(--danger)' }}
        >
          {toolError}
        </div>
      )}

      {/* Tab 1: One-Page Summary */}
      {activeTab === 'summary' && (
        <div
          className="rounded-2xl border p-6 shadow-sm space-y-6"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between pb-4 border-b" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h2 className="text-lg font-bold" style={{ color: 'var(--text)' }}>
                Executive One-Page Summary
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Comprehensive concept distillation, high-yield takeaways, and key terminology.
              </p>
            </div>

            <button
              onClick={handleGenerateSummary}
              disabled={isGeneratingSummary || !selectedDocId}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-xs text-white shadow-sm hover:brightness-105 active:scale-95 transition-all disabled:opacity-50"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              <Sparkle size={16} weight="fill" className={isGeneratingSummary ? 'animate-spin' : ''} />
              <span>{isGeneratingSummary ? 'Synthesizing...' : summary ? 'Regenerate Summary' : 'Generate Summary'}</span>
            </button>
          </div>

          {summary ? (
            <div className="space-y-6">
              {/* Executive Summary */}
              <div className="p-5 rounded-xl border bg-page" style={{ borderColor: 'var(--border)' }}>
                <h3 className="text-xs font-bold uppercase tracking-wider mb-2 text-primary" style={{ color: 'var(--primary)' }}>
                  Executive Overview
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text)' }}>
                  {summary.executiveSummary}
                </p>
              </div>

              {/* Key Takeaways */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Key Takeaways
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {summary.keyTakeaways.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl border flex items-start gap-2.5 text-xs font-medium"
                      style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)', color: 'var(--text)' }}
                    >
                      <CheckCircle size={16} weight="bold" className="text-success flex-shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Core Definitions */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Core Definitions & Page References
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {summary.coreDefinitions.map((def, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl border space-y-1 text-xs"
                      style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)' }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm" style={{ color: 'var(--text)' }}>
                          {def.term}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold" style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}>
                          Page {def.sourcePage}
                        </span>
                      </div>
                      <p style={{ color: 'var(--text-muted)' }}>{def.definition}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Exam Tips */}
              <div className="p-4 rounded-xl border space-y-2 text-xs" style={{ backgroundColor: '#FFECC4', borderColor: '#F59E0B', color: '#B45309' }}>
                <span className="font-bold flex items-center gap-1.5">
                  <Lightbulb size={16} weight="fill" />
                  <span>High-Yield Exam Tips</span>
                </span>
                <ul className="list-disc pl-5 space-y-1">
                  {summary.examTips.map((tip, idx) => (
                    <li key={idx}>{tip}</li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-muted">
              <FileText size={36} className="mx-auto mb-2 opacity-40" />
              <p className="text-sm">No summary generated yet for this document.</p>
              <button
                onClick={handleGenerateSummary}
                className="mt-3 px-5 py-2 rounded-xl text-xs font-bold text-white shadow-xs"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                Generate One-Page Summary
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Interactive Mind-Map */}
      {activeTab === 'mindmap' && (
        <div
          className="rounded-2xl border p-6 shadow-sm space-y-6"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center justify-between pb-4 border-b" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h2 className="text-lg font-bold" style={{ color: 'var(--text)' }}>
                Concept Mind-Map
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Explore relational hierarchies and core branches extracted from your document.
              </p>
            </div>

            <button
              onClick={handleGenerateMindMap}
              disabled={isGeneratingMindMap || !selectedDocId}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-xs text-white shadow-sm hover:brightness-105 active:scale-95 transition-all disabled:opacity-50"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              <Sparkle size={16} weight="fill" className={isGeneratingMindMap ? 'animate-spin' : ''} />
              <span>{isGeneratingMindMap ? 'Mapping...' : mindMap ? 'Regenerate Mind-Map' : 'Generate Mind-Map'}</span>
            </button>
          </div>

          {mindMap ? (
            <div className="p-6 rounded-2xl border bg-page space-y-4" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: 'var(--primary)' }} />
                <h3 className="text-base font-extrabold" style={{ color: 'var(--text)' }}>
                  {mindMap.rootNode.label}
                </h3>
              </div>

              <div className="pl-4">
                {mindMap.rootNode.children?.map(child => renderMindMapBranch(child, 1))}
              </div>

              {mindMap.summaryNote && (
                <div className="pt-4 border-t text-xs" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  💡 {mindMap.summaryNote}
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-12 text-muted">
              <TreeStructure size={36} className="mx-auto mb-2 opacity-40" />
              <p className="text-sm">No mind-map generated yet for this document.</p>
              <button
                onClick={handleGenerateMindMap}
                className="mt-3 px-5 py-2 rounded-xl text-xs font-bold text-white shadow-xs"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                Generate Concept Mind-Map
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Exam Study Plan */}
      {activeTab === 'plan' && (
        <div
          className="rounded-2xl border p-6 shadow-sm space-y-6"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-4 border-b gap-4" style={{ borderColor: 'var(--border)' }}>
            <div>
              <h2 className="text-lg font-bold" style={{ color: 'var(--text)' }}>
                Exam Day-by-Day Study Plan
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Personalized roadmap with page milestones and mock quiz sessions leading to your exam date.
              </p>
            </div>

            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Target Exam Date:
                </span>
                <input
                  type="date"
                  value={examDate}
                  onChange={e => setExamDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Hrs/Day:
                </span>
                <select
                  value={hoursPerDay}
                  onChange={e => setHoursPerDay(Number(e.target.value))}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  <option value={1}>1 hr</option>
                  <option value={2}>2 hrs</option>
                  <option value={3}>3 hrs</option>
                  <option value={4}>4 hrs</option>
                </select>
              </div>

              <button
                onClick={handleGeneratePlan}
                disabled={isGeneratingPlan || !selectedDocId}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-xs text-white shadow-sm hover:brightness-105 active:scale-95 transition-all disabled:opacity-50"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                <Sparkle size={16} weight="fill" className={isGeneratingPlan ? 'animate-spin' : ''} />
                <span>{isGeneratingPlan ? 'Scheduling...' : studyPlan ? 'Recalculate Plan' : 'Generate Roadmap'}</span>
              </button>
            </div>
          </div>

          {studyPlan ? (
            <div className="space-y-6">
              <div className="p-4 rounded-xl border bg-page flex items-center justify-between text-xs" style={{ borderColor: 'var(--border)' }}>
                <div>
                  <span className="font-bold block text-sm" style={{ color: 'var(--text)' }}>
                    {studyPlan.title}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>{studyPlan.strategyAdvice}</span>
                </div>
                <div className="px-3 py-1 rounded-full text-xs font-bold text-primary" style={{ backgroundColor: 'var(--primary-soft)' }}>
                  {studyPlan.totalDays} Total Days
                </div>
              </div>

              {/* Day-by-Day Timetable Grid */}
              <div className="space-y-3">
                {studyPlan.dailySchedule.map(day => (
                  <div
                    key={day.dayNumber}
                    className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
                      day.isReviewDay ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-300' : 'bg-surface'
                    }`}
                    style={{ borderColor: day.isReviewDay ? '#F59E0B' : 'var(--border)' }}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs flex-shrink-0"
                        style={{
                          backgroundColor: day.isReviewDay ? '#FFECC4' : 'var(--primary-soft)',
                          color: day.isReviewDay ? '#B45309' : 'var(--primary)',
                        }}
                      >
                        D{day.dayNumber}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm" style={{ color: 'var(--text)' }}>
                            {day.focusTopic}
                          </span>
                          <span className="text-xs text-muted" style={{ color: 'var(--text-muted)' }}>
                            ({day.date})
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs flex-wrap" style={{ color: 'var(--text-muted)' }}>
                          {day.tasks.map((task, tidx) => (
                            <span key={tidx} className="flex items-center gap-1">
                              • {task}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-xs font-semibold self-end sm:self-center">
                      <span className="flex items-center gap-1" style={{ color: 'var(--text-muted)' }}>
                        <Clock size={14} />
                        <span>{day.estimatedMinutes} mins</span>
                      </span>

                      {day.pagesToRead && day.pagesToRead.length > 0 && (
                        <span className="px-2 py-0.5 rounded-md font-mono" style={{ backgroundColor: 'var(--bg-page)', color: 'var(--primary)' }}>
                          Pages {day.pagesToRead.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-center py-12 text-muted">
              <CalendarCheck size={36} className="mx-auto mb-2 opacity-40" />
              <p className="text-sm">Select your exam date above and generate a personalized study plan.</p>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Pomodoro Focus Timer */}
      {activeTab === 'pomodoro' && (
        <div
          className="max-w-xl mx-auto rounded-3xl border p-8 shadow-lg text-center space-y-6"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="space-y-1">
            <span
              className="px-4 py-1 rounded-full text-xs font-bold uppercase tracking-wider inline-block"
              style={{
                backgroundColor: pomodoroMode === 'focus' ? 'var(--primary-soft)' : 'var(--success-bg)',
                color: pomodoroMode === 'focus' ? 'var(--primary)' : 'var(--success)',
              }}
            >
              {pomodoroMode === 'focus' ? '🎯 Focus Session' : '☕ Rest Break'}
            </span>
            <h2 className="text-xl font-bold" style={{ color: 'var(--text)' }}>
              Study Consistency Timer
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              25 minutes of deep focus followed by a 5-minute breather. Automatically logs +25 XP to your daily streak!
            </p>
          </div>

          {/* Huge Timer Display */}
          <div
            className="py-10 rounded-2xl border font-mono font-extrabold text-6xl tracking-wider select-none"
            style={{
              backgroundColor: 'var(--bg-page)',
              borderColor: 'var(--border)',
              color: pomodoroMode === 'focus' ? 'var(--primary)' : 'var(--success)',
            }}
          >
            {formatTimerTime(timerSeconds)}
          </div>

          {/* Timer Controls */}
          <div className="flex items-center justify-center gap-4">
            <button
              onClick={() => setTimerRunning(r => !r)}
              className="flex items-center gap-2 px-8 py-3 rounded-2xl font-bold text-sm text-white shadow-md hover:brightness-105 active:scale-95 transition-all"
              style={{ backgroundColor: timerRunning ? 'var(--danger)' : 'var(--primary)' }}
            >
              {timerRunning ? (
                <>
                  <Pause size={18} weight="fill" />
                  <span>Pause Timer</span>
                </>
              ) : (
                <>
                  <Play size={18} weight="fill" />
                  <span>Start Focus</span>
                </>
              )}
            </button>

            <button
              onClick={() => {
                setTimerRunning(false)
                setTimerSeconds(pomodoroMode === 'focus' ? 25 * 60 : 5 * 60)
              }}
              className="p-3 rounded-2xl border hover:bg-black/5 dark:hover:bg-white/5 transition-all"
              style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
              title="Reset timer"
            >
              <ArrowClockwise size={18} weight="bold" />
            </button>
          </div>

          <div className="pt-4 border-t flex items-center justify-between text-xs" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
            <span>Completed Today: <strong className="text-primary">{completedSessions} sessions</strong></span>
            <span>Study time credited automatically</span>
          </div>
        </div>
      )}
    </div>
  )
}

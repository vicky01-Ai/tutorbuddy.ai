import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { buildTutorSystemPrompt } from '@/lib/ai/prompts'
import { computeDashboardAnalytics } from '@/lib/dashboard/analytics'
import { ChatPanel } from '@/components/chat/ChatPanel'
import { PersonalLearningBar } from '@/components/chat/PersonalLearningBar'

describe('Phase 7 – Personal Learning & Teaching Levels', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
  })

  it('builds personalized system prompts for beginner, intermediate, and advanced levels with weak topics', () => {
    const beginnerPrompt = buildTutorSystemPrompt('ML.pdf', '<document_context page="1">ML</document_context>', 'full', {
      teachingLevel: 'beginner',
      weakTopics: ['Gradient Descent', 'Overfitting'],
    })
    expect(beginnerPrompt).toContain('TEACHING DEPTH: BEGINNER-FRIENDLY')
    expect(beginnerPrompt).toContain('Gradient Descent, Overfitting')

    const intermediatePrompt = buildTutorSystemPrompt('ML.pdf', '<document_context page="1">ML</document_context>', 'full', {
      teachingLevel: 'intermediate',
    })
    expect(intermediatePrompt).toContain('TEACHING DEPTH: INTERMEDIATE')

    const advancedPrompt = buildTutorSystemPrompt('ML.pdf', '<document_context page="1">ML</document_context>', 'full', {
      teachingLevel: 'advanced',
    })
    expect(advancedPrompt).toContain('TEACHING DEPTH: ADVANCED')
  })

  it('aggregates flashcard mastery and revision notes count in dashboard analytics', () => {
    const summary = computeDashboardAnalytics({
      documents: [],
      totalStudySeconds: 3600,
      quizAttempts: [],
      xp: 1200,
      flashcards: [
        { rating: 'knew_it', next_due: '2099-01-01T00:00:00Z' },
        { rating: 'needs_review', next_due: '2020-01-01T00:00:00Z' },
      ],
      totalNotes: 7,
    })

    expect(summary.flashcardProgress).toEqual({
      total: 2,
      mastered: 1,
      due: 1,
    })
    expect(summary.totalNotes).toBe(7)
  })

  it('renders PersonalLearningBar with progress, teaching levels, practice/revision triggers, and tool links', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        xp: 450,
        levelMilestone: { level: 1, rankTitle: 'Novice', progressPercent: 45 },
        documentProgress: {
          documentId: 'doc-1',
          name: 'ML.pdf',
          studiedPages: 4,
          totalPages: 10,
          completionPercent: 40,
        },
        quizStats: {
          attemptsCount: 2,
          accuracyPercent: 75,
          masteredTopics: ['Linear Regression'],
          weakTopics: ['Backpropagation'],
        },
        flashcardsStats: { total: 8, mastered: 5, due: 3 },
        notesCount: 4,
        recommendedAction: 'Focus next on weak topics: Backpropagation.',
      }),
    } as Response)

    const onChangeLevel = vi.fn()
    const onPractice = vi.fn()
    const onRevision = vi.fn()

    render(
      <PersonalLearningBar
        isOpen={true}
        documentId="doc-1"
        teachingLevel="beginner"
        onChangeLevel={onChangeLevel}
        onGeneratePracticeQuestions={onPractice}
        onGenerateRevisionNotes={onRevision}
        onClose={vi.fn()}
      />
    )

    await waitFor(() => {
      expect(screen.getByTestId('learning-progress-snapshot')).not.toBeNull()
    })

    expect(screen.getAllByText(/Backpropagation/).length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Quizzes').closest('a')?.getAttribute('href')).toContain('/quiz?doc=doc-1')
    expect(screen.getByText('Flashcards').closest('a')?.getAttribute('href')).toContain('/flashcards?doc=doc-1')
    expect(screen.getByText('Saved Notes').closest('a')?.getAttribute('href')).toBe('/notes')
    expect(screen.getByText('Progress').closest('a')?.getAttribute('href')).toBe('/dashboard')

    fireEvent.click(screen.getByTestId('level-btn-advanced'))
    expect(onChangeLevel).toHaveBeenCalledWith('advanced')

    fireEvent.click(screen.getByTestId('quick-practice-questions-btn'))
    expect(onPractice).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('quick-revision-notes-btn'))
    expect(onRevision).toHaveBeenCalledTimes(1)
  })

  it('persists selected teaching level in ChatPanel and sends it to /api/chat', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void init
      const url = String(input)
      if (url.startsWith('/api/chat/conversations')) {
        return { ok: true, json: async () => ({ conversations: [] }) } as Response
      }
      if (url.startsWith('/api/chat/history')) {
        return { ok: true, json: async () => ({ messages: [] }) } as Response
      }
      if (url.startsWith('/api/learning/progress')) {
        return {
          ok: true,
          json: async () => ({
            xp: 100,
            levelMilestone: { level: 1, rankTitle: 'Novice', progressPercent: 10 },
            documentProgress: null,
            quizStats: { attemptsCount: 0, accuracyPercent: 0, masteredTopics: [], weakTopics: [] },
            flashcardsStats: { total: 0, mastered: 0, due: 0 },
            notesCount: 0,
            recommendedAction: 'Start practicing!',
          }),
        } as Response
      }
      if (url === '/api/chat') {
        return {
          ok: true,
          headers: new Headers({ 'x-document-match': 'full' }),
          body: new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode('Advanced explanation [p. 1].'))
              controller.close()
            },
          }),
        } as Response
      }
      return { ok: true, json: async () => ({}) } as Response
    })

    global.fetch = fetchMock as unknown as typeof fetch

    render(
      <ChatPanel
        documentId="doc-77"
        documentName="Calculus.pdf"
        onCitationClick={vi.fn()}
      />
    )

    fireEvent.click(screen.getByTestId('toggle-learning-bar-btn'))
    fireEvent.click(screen.getByTestId('level-btn-intermediate'))
    expect(window.localStorage.getItem('tutorbuddy_teaching_level')).toBe('intermediate')

    const inputEl = screen.getByPlaceholderText(/Ask anything about this document/i)
    fireEvent.change(inputEl, { target: { value: 'Explain chain rule' } })
    fireEvent.keyDown(inputEl, { key: 'Enter' })

    await waitFor(() => {
      const chatCall = fetchMock.mock.calls.find(c => String(c[0]) === '/api/chat')
      expect(chatCall).toBeTruthy()
      const parsedBody = JSON.parse(String((chatCall![1] as RequestInit).body))
      expect(parsedBody.teachingLevel).toBe('intermediate')
    })
  })
})

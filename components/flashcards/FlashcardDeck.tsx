'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  Cards,
  Shuffle,
  ArrowClockwise,
  CheckCircle,
  XCircle,
  Question,
  CaretLeft,
  CaretRight,
  Sparkle,
  BookmarkSimple,
  BookOpen,
} from '@phosphor-icons/react'
import type { DocumentRow } from '@/app/actions/documents'

export interface FlashcardRecord {
  id: string
  document_id: string
  front_question: string
  back_answer: string
  topic: string
  source_page: number
  difficulty: 'easy' | 'medium' | 'hard'
  rating?: 'needs_review' | 'partially_knew' | 'knew_it' | null
  interval_days: number
  review_count: number
  next_due: string
}

interface FlashcardDeckProps {
  documents: DocumentRow[]
  activeDocumentId?: string
}

export function FlashcardDeck({ documents, activeDocumentId }: FlashcardDeckProps) {
  const [selectedDocId, setSelectedDocId] = useState(activeDocumentId || documents[0]?.id || '')
  const [flashcards, setFlashcards] = useState<FlashcardRecord[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isFlipped, setIsFlipped] = useState(false)
  const [dueOnly, setDueOnly] = useState(false)
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium')
  const [isLoading, setIsLoading] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [totalXpGained, setTotalXpGained] = useState(0)
  const [savedNoteCardId, setSavedNoteCardId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  // 1. Fetch flashcards for document
  const fetchFlashcards = useCallback(async (docId: string, isDueOnly: boolean) => {
    if (!docId) return
    setIsLoading(true)
    try {
      const res = await fetch(`/api/flashcards/list?documentId=${docId}&dueOnly=${isDueOnly}`)
      if (res.ok) {
        const json = await res.json()
        setFlashcards(json.flashcards || [])
        setCurrentIndex(0)
        setIsFlipped(false)
      }
    } catch {} finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (selectedDocId) {
      const raf = requestAnimationFrame(() => {
        fetchFlashcards(selectedDocId, dueOnly)
      })
      return () => cancelAnimationFrame(raf)
    }
  }, [selectedDocId, dueOnly, fetchFlashcards])

  // 2. Generate flashcard deck with AI
  const handleGenerate = async () => {
    if (!selectedDocId) return
    setIsGenerating(true)
    setActionError(null)
    try {
      const res = await fetch('/api/flashcards/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: selectedDocId,
          difficulty,
          count: 10,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || json?.error) {
        setActionError(json?.error || 'Failed to generate flashcards.')
        return
      }
      await fetchFlashcards(selectedDocId, dueOnly)
    } catch {
      setActionError('Network error while generating flashcards.')
    } finally {
      setIsGenerating(false)
    }
  }

  // 3. Shuffle deck
  const handleShuffle = () => {
    setFlashcards(prev => [...prev].sort(() => Math.random() - 0.5))
    setCurrentIndex(0)
    setIsFlipped(false)
  }

  // 4. Reset game
  const handleReset = () => {
    setCurrentIndex(0)
    setIsFlipped(false)
    setTotalXpGained(0)
  }

  // 5. Rate card (Spaced Repetition)
  const handleRateCard = async (rating: 'needs_review' | 'partially_knew' | 'knew_it') => {
    const card = flashcards[currentIndex]
    if (!card) return

    // Optimistic rating update
    setFlashcards(prev =>
      prev.map((c, i) => (i === currentIndex ? { ...c, rating } : c))
    )

    const xpReward = rating === 'knew_it' ? 25 : rating === 'partially_knew' ? 10 : 5
    setTotalXpGained(xp => xp + xpReward)

    try {
      await fetch('/api/flashcards/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          flashcardId: card.id,
          rating,
        }),
      })
    } catch {}

    // Auto-advance to next card after brief moment
    setTimeout(() => {
      setIsFlipped(false)
      if (currentIndex < flashcards.length - 1) {
        setCurrentIndex(i => i + 1)
      }
    }, 250)
  }

  // 6. Save current flashcard to Personal Notes
  const handleSaveFlashcardToNotes = async () => {
    if (!currentCard || !selectedDocId) return
    setActionError(null)
    try {
      const content = `**Flashcard: ${currentCard.topic}**\n\n**Q:** ${currentCard.front_question}\n\n**A:** ${currentCard.back_answer}`
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId: selectedDocId,
          content,
          color: 'purple',
          sourcePage: currentCard.source_page || 1,
        }),
      })
      if (res.ok) {
        setSavedNoteCardId(currentCard.id)
        setTimeout(() => setSavedNoteCardId(null), 2500)
      } else {
        const json = await res.json().catch(() => null)
        setActionError(json?.error || 'Failed to save flashcard to notes.')
      }
    } catch {
      setActionError('Network error while saving note.')
    }
  }

  const currentCard = flashcards[currentIndex]
  const totalCards = flashcards.length

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--text)' }}>
          Flashcards
        </h1>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          Memorize key concepts with interactive flashcards from your documents.
        </p>
      </div>

      {/* Control Bar matching design */}
      <div
        className="rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-4 shadow-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-3 flex-wrap">
          {/* Document Dropdown */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Select Document:
            </span>
            <select
              value={selectedDocId}
              onChange={e => setSelectedDocId(e.target.value)}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border cursor-pointer"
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

          {/* Difficulty Dropdown */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              Difficulty:
            </span>
            <select
              value={difficulty}
              onChange={e => setDifficulty(e.target.value as 'easy' | 'medium' | 'hard')}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold outline-none border cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-page)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          {/* Due Only Filter */}
          <button
            onClick={() => setDueOnly(d => !d)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              dueOnly ? 'bg-primary text-white' : 'text-muted'
            }`}
            style={{
              backgroundColor: dueOnly ? 'var(--primary)' : 'var(--bg-page)',
              color: dueOnly ? '#FFFFFF' : 'var(--text-muted)',
              borderColor: 'var(--border)',
            }}
          >
            Due Today Only
          </button>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleShuffle}
            disabled={totalCards <= 1}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 transition-all"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <Shuffle size={14} />
            <span>Shuffle Deck</span>
          </button>

          <button
            onClick={handleReset}
            disabled={totalCards === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 transition-all"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <ArrowClockwise size={14} />
            <span>Reset Game</span>
          </button>

          <button
            onClick={handleGenerate}
            disabled={isGenerating || !selectedDocId}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold text-white shadow-sm hover:brightness-105 active:scale-95 transition-all"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Sparkle size={14} weight="fill" />
            <span>{isGenerating ? 'Generating...' : '+ Generate Deck'}</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl text-sm font-medium border"
          style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)', borderColor: 'var(--danger)' }}
        >
          {actionError}
        </div>
      )}

      {/* Main Flashcard Card (Interactive 3D Flip) matching design/Personal_notes_view.png */}
      {totalCards > 0 && currentCard ? (
        <div className="max-w-xl mx-auto my-8">
          <div
            onClick={() => setIsFlipped(f => !f)}
            className="relative cursor-pointer min-h-[380px] rounded-3xl p-8 border shadow-xl transition-all duration-300 flex flex-col justify-between hover:shadow-2xl select-none"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--primary)',
              borderWidth: '2px',
            }}
          >
            {/* Top Badge */}
            <div className="flex items-center justify-between pb-4">
              <span
                className="px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--primary-soft)',
                  color: 'var(--primary)',
                }}
              >
                {isFlipped ? 'Back' : 'Front (Click to flip)'}
              </span>

              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                {currentCard.topic}
              </span>
            </div>

            {/* Card Content: Front vs Back */}
            <div className="my-auto py-6">
              {!isFlipped ? (
                /* Front Side: Question */
                <div className="space-y-4 text-center">
                  <h3 className="text-xl font-bold leading-relaxed" style={{ color: 'var(--text)' }}>
                    {currentCard.front_question}
                  </h3>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Click anywhere on this card to flip and reveal the answer
                  </p>
                </div>
              ) : (
                /* Back Side: Answer + Reference matching design */
                <div className="space-y-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider block mb-1 text-primary" style={{ color: 'var(--primary)' }}>
                      Answer:
                    </span>
                    <p className="text-base font-semibold leading-relaxed" style={{ color: 'var(--text)' }}>
                      {currentCard.back_answer}
                    </p>
                  </div>

                  <div className="p-3 rounded-xl border text-xs" style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)' }}>
                    <span className="text-muted block mb-0.5">Question was:</span>
                    <span className="font-medium" style={{ color: 'var(--text)' }}>
                      {currentCard.front_question}
                    </span>
                  </div>

                  {currentCard.source_page && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                      <BookOpen size={16} weight="fill" style={{ color: 'var(--primary)' }} />
                      <span>Source: Page {currentCard.source_page}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Actions on Back side: SRS Rating Buttons */}
            {isFlipped ? (
              <div
                onClick={e => e.stopPropagation()}
                className="pt-4 border-t flex items-center justify-between gap-2"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-2 flex-1">
                  {/* Needs Review */}
                  <button
                    onClick={() => handleRateCard('needs_review')}
                    className="flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all hover:scale-105 active:scale-95 shadow-xs flex items-center justify-center gap-1.5"
                    style={{
                      backgroundColor: 'var(--danger-bg)',
                      borderColor: 'var(--danger)',
                      color: 'var(--danger)',
                    }}
                  >
                    <XCircle size={16} weight="bold" />
                    <span>Needs Review</span>
                  </button>

                  {/* Partially Knew */}
                  <button
                    onClick={() => handleRateCard('partially_knew')}
                    className="flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all hover:scale-105 active:scale-95 shadow-xs flex items-center justify-center gap-1.5"
                    style={{
                      backgroundColor: '#FFECC4',
                      borderColor: '#F59E0B',
                      color: '#B45309',
                    }}
                  >
                    <Question size={16} weight="bold" />
                    <span>Partially Knew</span>
                  </button>

                  {/* I Knew It! */}
                  <button
                    onClick={() => handleRateCard('knew_it')}
                    className="flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all hover:scale-105 active:scale-95 shadow-xs flex items-center justify-center gap-1.5"
                    style={{
                      backgroundColor: 'var(--success-bg)',
                      borderColor: 'var(--success)',
                      color: 'var(--success)',
                    }}
                  >
                    <CheckCircle size={16} weight="bold" />
                    <span>I Knew It!</span>
                  </button>
                </div>

                {/* Add to Notes */}
                <button
                  onClick={handleSaveFlashcardToNotes}
                  title={savedNoteCardId === currentCard.id ? 'Saved to Notes!' : 'Add to Personal Notes'}
                  className="p-2.5 rounded-xl border transition-all hover:scale-105 active:scale-95"
                  style={{
                    borderColor: savedNoteCardId === currentCard.id ? 'var(--success)' : 'var(--border)',
                    backgroundColor: savedNoteCardId === currentCard.id ? 'var(--success-bg)' : 'transparent',
                    color: savedNoteCardId === currentCard.id ? 'var(--success)' : 'var(--text-muted)',
                  }}
                >
                  {savedNoteCardId === currentCard.id ? (
                    <CheckCircle size={18} weight="fill" />
                  ) : (
                    <BookmarkSimple size={18} />
                  )}
                </button>
              </div>
            ) : (
              <div className="text-center text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                Tap or click card to flip
              </div>
            )}
          </div>

          {/* Bottom navigation & streak bar matching design/Personal_notes_view.png */}
          <div className="mt-6 flex items-center justify-between text-sm px-2">
            {/* Left: Card X of Y + Progress bar */}
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold" style={{ color: 'var(--text)' }}>
                Card {currentIndex + 1} of {totalCards}
              </span>
              <div className="w-32 bg-black/10 dark:bg-white/10 rounded-full h-1.5 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.round(((currentIndex + 1) / totalCards) * 100)}%`,
                    backgroundColor: 'var(--primary)',
                  }}
                />
              </div>
            </div>

            {/* Right: Progress dots + XP gained + Nav arrows */}
            <div className="flex items-center gap-4">
              {/* Visual Progress Pills */}
              <div className="hidden sm:flex items-center gap-1">
                {flashcards.slice(0, 10).map((card, i) => (
                  <div
                    key={card.id || i}
                    className="w-2 h-4 rounded-full transition-all"
                    style={{
                      backgroundColor:
                        card.rating === 'knew_it'
                          ? 'var(--success)'
                          : card.rating === 'partially_knew'
                          ? '#F59E0B'
                          : card.rating === 'needs_review'
                          ? 'var(--danger)'
                          : 'var(--border)',
                    }}
                  />
                ))}
              </div>

              {/* XP Gained */}
              <div className="font-bold text-xs" style={{ color: 'var(--primary)' }}>
                +{totalXpGained} XP gained
              </div>

              {/* Arrow controls */}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    setIsFlipped(false)
                    setCurrentIndex(i => Math.max(0, i - 1))
                  }}
                  disabled={currentIndex === 0}
                  className="p-1.5 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30 transition-all"
                  style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                  aria-label="Previous card"
                >
                  <CaretLeft size={16} />
                </button>
                <button
                  onClick={() => {
                    setIsFlipped(false)
                    setCurrentIndex(i => Math.min(totalCards - 1, i + 1))
                  }}
                  disabled={currentIndex === totalCards - 1}
                  className="p-1.5 rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-30 transition-all"
                  style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                  aria-label="Next card"
                >
                  <CaretRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Empty State */
        <div
          className="rounded-2xl p-12 text-center border my-8 flex flex-col items-center justify-center"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            <Cards size={32} weight="bold" />
          </div>
          <h3 className="text-xl font-bold mb-2" style={{ color: 'var(--text)' }}>
            {isLoading ? 'Loading Flashcards...' : 'No flashcards generated yet'}
          </h3>
          <p className="text-sm max-w-md mb-6 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {isLoading
              ? 'Retrieving your cards and spaced repetition schedule...'
              : 'Turn your study material into smart, interactive flashcards with spaced repetition to memorize concepts effortlessly.'}
          </p>
          <button
            onClick={handleGenerate}
            disabled={isGenerating || !selectedDocId}
            className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-sm text-white shadow-sm hover:brightness-105 active:scale-95 transition-all disabled:opacity-50"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Sparkle size={18} weight="fill" />
            <span>{isGenerating ? 'Generating Flashcards...' : 'Generate Flashcards'}</span>
          </button>
        </div>
      )}
    </div>
  )
}

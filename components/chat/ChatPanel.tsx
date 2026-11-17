'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import {
  PaperPlaneRight,
  Microphone,
  MicrophoneSlash,
  SpeakerHigh,
  Sparkle,
  User,
  ArrowSquareOut,
  Stop,
  BookmarkSimple,
  CheckCircle,
} from '@phosphor-icons/react'
import { OwlLogo } from '@/components/ui/OwlLogo'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations?: number[]
}

interface ChatPanelProps {
  documentId: string
  documentName: string
  onCitationClick: (pageNumber: number) => void
  initialInput?: string
}

interface ISpeechRecognition {
  start: () => void
  stop: () => void
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onstart: () => void
  onend: () => void
  onerror: (event: { error: string }) => void
  onresult: (event: { results: Array<Array<{ transcript: string }>> }) => void
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return `msg_${Date.now()}_${Math.floor(Math.random() * 10000)}`
}

export function ChatPanel({
  documentId,
  documentName,
  onCitationClick,
  initialInput = '',
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState(initialInput)
  const [isLoading, setIsLoading] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null)
  const [recognitionError, setRecognitionError] = useState<string | null>(null)
  const [savedNoteMessageId, setSavedNoteMessageId] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const recognitionRef = useRef<ISpeechRecognition | null>(null)

  // 1. Fetch chat history on mount
  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch(`/api/chat/history?documentId=${documentId}`)
      if (res.ok) {
        const json = await res.json()
        if (json.messages && json.messages.length > 0) {
          requestAnimationFrame(() => {
            setMessages(json.messages)
          })
        } else {
          // Welcome message from tutor
          requestAnimationFrame(() => {
            setMessages([
              {
                id: 'welcome',
                role: 'assistant',
                content: `Hello! I'm your **TutorBuddy AI** tutor. I've read **"${documentName}"** and I'm ready to teach you. 

Ask me any question, ask for step-by-step explanations, or click any topic to get started! Every answer is grounded directly in your document with page citations.`,
                citations: [1],
              },
            ])
          })
        }
      }
    } catch {}
  }, [documentId, documentName])

  useEffect(() => {
    fetchHistory()
  }, [fetchHistory])

  // Update input when initialInput changes from parent
  useEffect(() => {
    if (initialInput) {
      requestAnimationFrame(() => {
        setInput(initialInput)
      })
    }
  }, [initialInput])

  // Auto-scroll messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  // 2. Speech-to-Text (Mic Input)
  const toggleListening = () => {
    setRecognitionError(null)
    const windowWithSpeech = window as unknown as {
      SpeechRecognition?: new () => ISpeechRecognition
      webkitSpeechRecognition?: new () => ISpeechRecognition
    }

    const SpeechRecognition =
      windowWithSpeech.SpeechRecognition || windowWithSpeech.webkitSpeechRecognition

    if (!SpeechRecognition) {
      setRecognitionError('Speech recognition is not supported in this browser.')
      return
    }

    if (isListening) {
      recognitionRef.current?.stop()
      setIsListening(false)
      return
    }

    try {
      const recognition = new SpeechRecognition()
      recognitionRef.current = recognition
      recognition.lang = 'en-US'
      recognition.interimResults = false
      recognition.maxAlternatives = 1

      recognition.onstart = () => setIsListening(true)
      recognition.onend = () => setIsListening(false)
      recognition.onerror = e => {
        setRecognitionError(e.error || 'Speech error')
        setIsListening(false)
      }
      recognition.onresult = event => {
        const transcript = event.results[0][0].transcript
        setInput(prev => (prev ? `${prev} ${transcript}` : transcript))
      }

      recognition.start()
    } catch {
      setIsListening(false)
    }
  }

  // 3. Text-to-Speech for responses
  const toggleSpeech = (msgId: string, text: string) => {
    if (!('speechSynthesis' in window)) return

    if (speakingMessageId === msgId) {
      window.speechSynthesis.cancel()
      setSpeakingMessageId(null)
      return
    }

    window.speechSynthesis.cancel()
    const cleanText = text.replace(/\[(?:p\.|page|p)\s*\d+\]/gi, '').replace(/[*#_]/g, '')
    const utterance = new SpeechSynthesisUtterance(cleanText)
    utterance.rate = 1.0
    utterance.onend = () => setSpeakingMessageId(null)
    utterance.onerror = () => setSpeakingMessageId(null)
    setSpeakingMessageId(msgId)
    window.speechSynthesis.speak(utterance)
  }

  // 4. Send Message to AI Route (Streaming)
  const sendMessage = async (textToSend?: string) => {
    const question = (textToSend || input).trim()
    if (!question || isLoading) return

    setInput('')
    const userMsgId = generateId()
    const userMsg: ChatMessage = { id: userMsgId, role: 'user', content: question }
    const assistantMsgId = generateId()

    setMessages(prev => [...prev, userMsg])
    setIsLoading(true)

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId,
          messages: [...messages, userMsg].map(m => ({ role: m.role, content: m.content })),
        }),
      })

      if (!response.ok) {
        let errMessage = 'Failed to get response from AI tutor.'
        try {
          const errJson = await response.json()
          if (errJson.error) errMessage = errJson.error
        } catch {}

        setMessages(prev => [
          ...prev,
          {
            id: assistantMsgId,
            role: 'assistant',
            content: `⚠️ ${errMessage}`,
          },
        ])
        setIsLoading(false)
        return
      }

      // Stream the response body
      const reader = response.body?.getReader()
      const decoder = new TextDecoder()

      // Initial assistant placeholder
      setMessages(prev => [
        ...prev,
        { id: assistantMsgId, role: 'assistant', content: '', citations: [] },
      ])

      if (reader) {
        let streamBuffer = ''
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          const chunk = decoder.decode(value, { stream: true })
          streamBuffer += chunk
          const currentText = streamBuffer

          // Extract citations dynamically
          const citationsMatch = currentText.match(/\[(?:p\.|page|p)\s*(\d+)\]/gi)
          const citations = citationsMatch
            ? Array.from(new Set(citationsMatch.map(c => parseInt(c.replace(/\D/g, ''), 10))))
            : []

          setMessages(prev =>
            prev.map(m =>
              m.id === assistantMsgId
                ? { ...m, content: currentText, citations }
                : m
            )
          )
        }
      }
    } catch {
      setMessages(prev => [
        ...prev,
        {
          id: assistantMsgId,
          role: 'assistant',
          content: '⚠️ Network connection lost. Please verify your connection and try again.',
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  // Helper to render text with clickable [p. N] citations
  const renderMessageContent = (content: string) => {
    const parts = content.split(/(\[(?:p\.|page|p)\s*\d+\])/gi)

    return (
      <span>
        {parts.map((part, i) => {
          const citationMatch = part.match(/\[(?:p\.|page|p)\s*(\d+)\]/i)
          if (citationMatch) {
            const pageNum = parseInt(citationMatch[1], 10)
            return (
              <button
                key={i}
                onClick={() => onCitationClick(pageNum)}
                className="inline-flex items-center gap-0.5 mx-1 px-1.5 py-0.5 rounded-md text-xs font-bold transition-all hover:scale-105 active:scale-95 shadow-xs"
                style={{
                  backgroundColor: 'var(--primary-soft)',
                  color: 'var(--primary)',
                  border: '1px solid var(--primary)',
                }}
                title={`Jump to Page ${pageNum}`}
              >
                <span>p. {pageNum}</span>
                <ArrowSquareOut size={11} />
              </button>
            )
          }

          return <span key={i}>{part}</span>
        })}
      </span>
    )
  }

  // Save assistant message to personal notes
  const handleSaveMessageToNotes = async (msg: ChatMessage) => {
    try {
      const sourcePage = msg.citations && msg.citations.length > 0 ? msg.citations[0] : 1
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId,
          content: msg.content,
          color: 'blue',
          sourcePage,
        }),
      })
      if (res.ok) {
        setSavedNoteMessageId(msg.id)
        setTimeout(() => setSavedNoteMessageId(null), 2500)
      }
    } catch {}
  }

  return (
    <div
      className="flex flex-col h-full rounded-2xl overflow-hidden border shadow-sm relative"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      {/* Chat Header */}
      <div
        className="flex items-center justify-between px-6 py-4 border-b flex-shrink-0"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-8 h-8 rounded-full flex items-center justify-center"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            <Sparkle size={18} weight="fill" />
          </div>
          <div>
            <h2 className="font-bold text-sm" style={{ color: 'var(--text)' }}>
              TutorBuddy AI Interactive Chat
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Patient, grounded tutoring with page citations
            </p>
          </div>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.map(msg => {
          const isUser = msg.role === 'user'

          return (
            <div
              key={msg.id}
              className={`flex gap-3.5 ${isUser ? 'justify-end' : 'justify-start'}`}
            >
              {!isUser && (
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                  style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
                >
                  <OwlLogo className="w-5 h-5 text-primary" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl p-4 text-sm leading-relaxed shadow-sm transition-all ${
                  isUser
                    ? 'text-white rounded-tr-none'
                    : 'rounded-tl-none border'
                }`}
                style={{
                  backgroundColor: isUser ? 'var(--primary)' : 'var(--bg-page)',
                  borderColor: isUser ? 'transparent' : 'var(--border)',
                  color: isUser ? '#FFFFFF' : 'var(--text)',
                }}
              >
                {!isUser && (
                  <div className="flex items-center justify-between pb-2 mb-2 border-b text-xs font-semibold" style={{ borderColor: 'var(--border)' }}>
                    <span style={{ color: 'var(--primary)' }}>AI Tutor (Buddy AI)</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleSaveMessageToNotes(msg)}
                        className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                        title="Add response to Personal Notes"
                        style={{ color: savedNoteMessageId === msg.id ? 'var(--success)' : 'var(--text-muted)' }}
                      >
                        {savedNoteMessageId === msg.id ? (
                          <>
                            <CheckCircle size={14} weight="fill" style={{ color: 'var(--success)' }} />
                            <span className="font-bold">Saved!</span>
                          </>
                        ) : (
                          <>
                            <BookmarkSimple size={14} />
                            <span>Save Note</span>
                          </>
                        )}
                      </button>

                      <button
                        onClick={() => toggleSpeech(msg.id, msg.content)}
                        className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                        title={speakingMessageId === msg.id ? 'Stop listening' : 'Read aloud'}
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {speakingMessageId === msg.id ? <Stop size={14} /> : <SpeakerHigh size={14} />}
                      </button>
                    </div>
                  </div>
                )}

                <div className="whitespace-pre-line">
                  {renderMessageContent(msg.content)}
                </div>

                {/* Citation Chips bottom bar */}
                {!isUser && msg.citations && msg.citations.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t flex items-center gap-1.5 flex-wrap" style={{ borderColor: 'var(--border)' }}>
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Sources cited:
                    </span>
                    {msg.citations.map(p => (
                      <button
                        key={p}
                        onClick={() => onCitationClick(p)}
                        className="px-2 py-0.5 rounded-full text-xs font-bold transition-all hover:brightness-95"
                        style={{
                          backgroundColor: 'var(--streak-bg)',
                          color: '#B45309',
                        }}
                      >
                        Page {p}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {isUser && (
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                  style={{ backgroundColor: 'var(--primary)', color: '#FFFFFF' }}
                >
                  <User size={16} weight="bold" />
                </div>
              )}
            </div>
          )
        })}

        {isLoading && (
          <div className="flex gap-3.5 justify-start items-center">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
            >
              <OwlLogo className="w-5 h-5 text-primary animate-pulse" />
            </div>
            <div
              className="rounded-2xl rounded-tl-none p-3.5 border flex items-center gap-2 text-xs"
              style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
            >
              <span className="animate-spin text-primary">●</span>
              <span>Reviewing document pages & formulating lesson...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Suggestion Chips */}
      <div
        className="px-6 py-2.5 border-t flex items-center gap-2 overflow-x-auto flex-shrink-0 scrollbar-none"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        {[
          'Can you explain with another analogy?',
          'Generate 3 quick flashcards',
          'Summary of key takeaways',
        ].map(chip => (
          <button
            key={chip}
            onClick={() => sendMessage(chip)}
            disabled={isLoading}
            className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all hover:bg-black/5 dark:hover:bg-white/5 active:scale-95"
            style={{
              backgroundColor: 'var(--bg-page)',
              color: 'var(--text)',
              border: '1px solid var(--border)',
            }}
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Chat Input Bar */}
      <div
        className="p-4 border-t flex-shrink-0"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        {recognitionError && (
          <p className="text-xs mb-2 text-red-500">{recognitionError}</p>
        )}

        <div
          className="flex items-center gap-2 p-1.5 pl-4 rounded-2xl border transition-all shadow-sm"
          style={{
            backgroundColor: 'var(--bg-page)',
            borderColor: isListening ? 'var(--danger)' : 'var(--border)',
          }}
        >
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') sendMessage()
            }}
            placeholder={
              isListening ? 'Listening (speak now in Hindi or English)...' : 'Ask anything about this document...'
            }
            disabled={isLoading}
            className="flex-1 bg-transparent text-sm outline-none transition-all"
            style={{ color: 'var(--text)' }}
          />

          {/* Mic Button */}
          <button
            onClick={toggleListening}
            aria-label={isListening ? 'Stop recording' : 'Speak your question'}
            className={`p-2.5 rounded-xl transition-all ${
              isListening ? 'bg-red-500 text-white animate-pulse' : 'hover:bg-black/5 dark:hover:bg-white/5'
            }`}
            style={{ color: isListening ? '#FFFFFF' : 'var(--text-muted)' }}
            title="Speech to Text (Hindi & English)"
          >
            {isListening ? <MicrophoneSlash size={18} weight="fill" /> : <Microphone size={18} />}
          </button>

          {/* Send Button */}
          <button
            onClick={() => sendMessage()}
            disabled={!input.trim() || isLoading}
            aria-label="Send message"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-white transition-all shadow-sm hover:brightness-105 active:scale-95 disabled:opacity-40"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <PaperPlaneRight size={18} weight="fill" />
          </button>
        </div>
      </div>
    </div>
  )
}

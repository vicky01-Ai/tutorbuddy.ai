'use client'

import { memo, useState, useRef, useEffect, useCallback } from 'react'
import {
  PaperPlaneRight,
  Microphone,
  MicrophoneSlash,
  SpeakerHigh,
  Sparkle,
  User,
  Stop,
  BookmarkSimple,
  CheckCircle,
  Columns,
  Plus,
  ClockCounterClockwise,
  Copy,
  Check,
  ArrowsClockwise,
  ThumbsUp,
  ThumbsDown,
  Square,
  Paperclip,
  X,
  GraduationCap,
} from '@phosphor-icons/react'
import { Maximize2, Minimize2 } from 'lucide-react'
import { OwlLogo } from '@/components/ui/OwlLogo'
import { MarkdownMessage } from './MarkdownMessage'
import { ConversationDrawer } from './ConversationDrawer'
import { PersonalLearningBar, type TeachingLevel } from './PersonalLearningBar'
import { extractCitations } from '@/lib/ai/prompts'
import {
  deriveConversationTitle,
  type ChatConversation,
  type MessageFeedback,
} from '@/lib/chat/conversations'
import type { ChatAttachmentInput, TutorToolKind } from '@/lib/ai/tools'

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations?: number[]
  matchType?: 'full' | 'partial' | 'none'
  feedback?: MessageFeedback
  toolsUsed?: TutorToolKind[]
  attachments?: ChatAttachmentInput[]
}

interface ChatPanelProps {
  documentId: string | null
  documentName: string
  mode?: 'document' | 'general'
  onCitationClick?: (pageNumber: number) => void
  initialInput?: string
  autoPrompt?: { text: string; seq: number } | null
  layoutMode?: 'split' | 'full' | 'pdf-full'
  onSplitMode?: () => void
  onFullMode?: () => void
  onToggleLayoutMode?: () => void
  isVisible?: boolean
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

const CHAT_ZOOM_STORAGE_KEY = 'chatZoom'
const MIN_CHAT_ZOOM = 70
const MAX_CHAT_ZOOM = 200
const CHAT_ZOOM_STEP = 10

function clampChatZoom(value: number): number {
  if (!Number.isFinite(value)) return 100
  return Math.min(MAX_CHAT_ZOOM, Math.max(MIN_CHAT_ZOOM, Math.round(value / CHAT_ZOOM_STEP) * CHAT_ZOOM_STEP))
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return `msg_${Date.now()}_${Math.floor(Math.random() * 10000)}`
}

function buildWelcomeMessage(
  documentName: string,
  isGeneralMode: boolean
): ChatMessage {
  if (isGeneralMode) {
    return {
      id: 'welcome',
      role: 'assistant',
      content: `Ready to help with any study topic, coding question, or math problem!

Ask me anything in **English** or **Hindi** — I can walk through derivations step-by-step, write & debug code, draw visual flowcharts, and summarize our conversation anytime.`,
      citations: [],
      matchType: 'none',
    }
  }

  return {
    id: 'welcome',
    role: 'assistant',
    content: `Ready to help you master **"${documentName}"**!

I follow a **Document-First** approach: I explain directly from your document with page citations [p. N], share intuitive real-world analogies, and provide extra context whenever helpful!`,
    citations: [1],
    matchType: 'full',
  }
}

export const ChatPanel = memo(function ChatPanel({
  documentId,
  documentName,
  mode,
  onCitationClick = () => {},
  initialInput = '',
  autoPrompt = null,
  layoutMode,
  onSplitMode,
  onFullMode,
  onToggleLayoutMode,
  isVisible = true,
}: ChatPanelProps) {
  const isGeneralMode = mode === 'general' || !documentId

  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState(initialInput)
  const [isLoading, setIsLoading] = useState(false)
  const [isStreaming, setIsStreaming] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null)
  const [recognitionError, setRecognitionError] = useState<string | null>(null)
  const [savedNoteMessageId, setSavedNoteMessageId] = useState<string | null>(null)
  const [noteSaveError, setNoteSaveError] = useState<string | null>(null)
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null)
  const [attachments, setAttachments] = useState<ChatAttachmentInput[]>([])
  const [teachingLevel, setTeachingLevel] = useState<TeachingLevel>('beginner')
  const [isLearningBarOpen, setIsLearningBarOpen] = useState(false)
  const [chatZoom, setChatZoom] = useState<number>(100)

  const [conversations, setConversations] = useState<ChatConversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [conversationSummary, setConversationSummary] = useState('')
  const [showSummaryBanner, setShowSummaryBanner] = useState(false)
  const [isSummarizing, setIsSummarizing] = useState(false)

  const chatRootRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messagesScrollRef = useRef<HTMLDivElement>(null)
  const chatZoomLabelRef = useRef<HTMLSpanElement>(null)
  const chatScrollTopRef = useRef(0)
  const liveChatZoomRef = useRef<number>(100)
  const chatZoomRafRef = useRef<number | null>(null)
  const chatZoomCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const chatPinchRef = useRef<{ startDist: number; startZoom: number } | null>(null)
  const recognitionRef = useRef<ISpeechRecognition | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const localMessagesCacheRef = useRef<Record<string, ChatMessage[]>>({})
  const lastHandledAutoSeqRef = useRef<number>(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Restore saved chat zoom from localStorage on mount
  useEffect(() => {
    try {
      const savedLevel = window.localStorage.getItem('tutorbuddy_teaching_level')
      if (savedLevel === 'beginner' || savedLevel === 'intermediate' || savedLevel === 'advanced') {
        requestAnimationFrame(() => setTeachingLevel(savedLevel))
      }
      const saved = window.localStorage.getItem(CHAT_ZOOM_STORAGE_KEY)
      if (saved !== null) {
        const parsed = clampChatZoom(parseFloat(saved))
        liveChatZoomRef.current = parsed
        requestAnimationFrame(() => {
          setChatZoom(parsed)
          if (messagesScrollRef.current) {
            messagesScrollRef.current.style.setProperty('--chat-scale', String(parsed / 100))
          }
        })
      }
    } catch {}
  }, [])

  const commitChatZoom = useCallback((nextZoom: number) => {
    const clamped = clampChatZoom(nextZoom)
    liveChatZoomRef.current = clamped
    setChatZoom(clamped)
    try {
      window.localStorage.setItem(CHAT_ZOOM_STORAGE_KEY, String(clamped))
    } catch {}
  }, [])

  const applyChatZoom = useCallback(
    (nextZoom: number, options?: { immediateCommit?: boolean }) => {
      const prevZoom = liveChatZoomRef.current
      const clamped = clampChatZoom(nextZoom)
      if (clamped === prevZoom && !options?.immediateCommit) return

      liveChatZoomRef.current = clamped

      const updateDomScale = () => {
        if (messagesScrollRef.current) {
          messagesScrollRef.current.style.setProperty('--chat-scale', String(clamped / 100))
        }
        if (chatZoomLabelRef.current) {
          chatZoomLabelRef.current.textContent = `${clamped}%`
        }
      }

      if (chatZoomRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(chatZoomRafRef.current)
      }
      if (typeof requestAnimationFrame === 'function') {
        chatZoomRafRef.current = requestAnimationFrame(() => {
          chatZoomRafRef.current = null
          updateDomScale()
        })
      } else {
        updateDomScale()
      }

      if (chatZoomCommitTimerRef.current) {
        clearTimeout(chatZoomCommitTimerRef.current)
        chatZoomCommitTimerRef.current = null
      }

      if (options?.immediateCommit) {
        commitChatZoom(clamped)
      } else {
        chatZoomCommitTimerRef.current = setTimeout(() => {
          chatZoomCommitTimerRef.current = null
          commitChatZoom(liveChatZoomRef.current)
        }, 150)
      }
    },
    [commitChatZoom]
  )

  useEffect(() => {
    return () => {
      if (chatZoomRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(chatZoomRafRef.current)
      }
      if (chatZoomCommitTimerRef.current) {
        clearTimeout(chatZoomCommitTimerRef.current)
      }
    }
  }, [])

  // Ctrl/Cmd + wheel (plus trackpad pinch & two-finger touch pinch) over chat messages area
  useEffect(() => {
    const el = messagesScrollRef.current
    if (!el) return

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      e.stopPropagation()
      if (e.deltaY === 0) return

      const delta = e.deltaY < 0 ? CHAT_ZOOM_STEP : -CHAT_ZOOM_STEP
      applyChatZoom(liveChatZoomRef.current + delta)
    }

    const getTouchDist = (t0: Touch, t1: Touch) =>
      Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY)

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        chatPinchRef.current = {
          startDist: getTouchDist(e.touches[0], e.touches[1]),
          startZoom: liveChatZoomRef.current,
        }
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !chatPinchRef.current) return
      e.preventDefault()
      e.stopPropagation()
      const dist = getTouchDist(e.touches[0], e.touches[1])
      if (chatPinchRef.current.startDist <= 0) return
      applyChatZoom(chatPinchRef.current.startZoom * (dist / chatPinchRef.current.startDist))
    }

    const onTouchEnd = () => {
      if (chatPinchRef.current) {
        chatPinchRef.current = null
        if (chatZoomCommitTimerRef.current) {
          clearTimeout(chatZoomCommitTimerRef.current)
          chatZoomCommitTimerRef.current = null
        }
        commitChatZoom(liveChatZoomRef.current)
      }
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
    }
  }, [applyChatZoom, commitChatZoom])

  // Keyboard zoom shortcuts when chat panel is focused (skip input/textarea)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((!e.ctrlKey && !e.metaKey) || e.shiftKey || e.altKey) return
      const activeEl = document.activeElement as HTMLElement | null
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          activeEl.isContentEditable)
      ) {
        return
      }
      if (!activeEl || !chatRootRef.current?.contains(activeEl)) return

      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        e.preventDefault()
        applyChatZoom(liveChatZoomRef.current + CHAT_ZOOM_STEP, { immediateCommit: true })
      } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
        e.preventDefault()
        applyChatZoom(liveChatZoomRef.current - CHAT_ZOOM_STEP, { immediateCommit: true })
      } else if (e.key === '0' || e.code === 'Numpad0') {
        e.preventDefault()
        applyChatZoom(100, { immediateCommit: true })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [applyChatZoom])

  const scopeQuery = isGeneralMode ? 'general' : documentId

  // Load conversation threads for the active document or general workspace
  const fetchConversations = useCallback(async (): Promise<ChatConversation[]> => {
    try {
      const res = await fetch(`/api/chat/conversations?documentId=${encodeURIComponent(scopeQuery || '')}`)
      if (res?.ok) {
        const json = await res.json().catch(() => null)
        if (json && Array.isArray(json.conversations)) {
          setConversations(json.conversations)
          return json.conversations
        }
      }
    } catch {}
    return []
  }, [scopeQuery])

  // 1. Fetch chat history & conversation threads on mount
  const fetchHistory = useCallback(async () => {
    try {
      const historyUrl = isGeneralMode
        ? '/api/chat/history?documentId=general'
        : `/api/chat/history?documentId=${encodeURIComponent(documentId || '')}`

      const [histRes, convList] = await Promise.all([
        fetch(historyUrl),
        fetchConversations(),
      ])

      if (histRes?.ok) {
        const json = await histRes.json()
        const resolvedConv = json.conversation || convList[0] || null
        requestAnimationFrame(() => {
          if (resolvedConv?.id) {
            setActiveConversationId(resolvedConv.id)
            if (resolvedConv.summary) {
              setConversationSummary(resolvedConv.summary)
            }
          }
          if (json.messages && json.messages.length > 0) {
            setMessages(json.messages)
          } else {
            setMessages([buildWelcomeMessage(documentName, isGeneralMode)])
          }
        })
      }
    } catch {}
  }, [documentId, documentName, isGeneralMode, fetchConversations])

  useEffect(() => {
    fetchHistory()
  }, [fetchHistory])

  // Update input when initialInput changes from parent (or auto-dispatch selected-text explanations)
  useEffect(() => {
    if (autoPrompt && autoPrompt.seq > lastHandledAutoSeqRef.current && autoPrompt.text.trim()) {
      lastHandledAutoSeqRef.current = autoPrompt.seq
      void sendMessage(autoPrompt.text)
      return
    }
    if (initialInput && !autoPrompt) {
      requestAnimationFrame(() => {
        setInput(initialInput)
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialInput, autoPrompt])

  // Auto-scroll ONLY inside the chat messages container (never scroll the outer document/window)
  useEffect(() => {
    const el = messagesScrollRef.current
    if (!el) return
    if (typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    } else {
      el.scrollTop = el.scrollHeight
    }
  }, [messages, isLoading])

  // Preserve chat scroll position across layout/visibility switches
  useEffect(() => {
    if (isVisible && messagesScrollRef.current) {
      const el = messagesScrollRef.current
      requestAnimationFrame(() => {
        el.scrollTop = chatScrollTopRef.current
      })
    }
  }, [isVisible, layoutMode])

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

  // Stop ongoing AI response stream
  const handleStopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
      abortControllerRef.current = null
    }
    setIsLoading(false)
    setIsStreaming(false)
  }, [])

  // Create a fresh conversation thread ("New Chat")
  const handleNewChat = useCallback(async () => {
    handleStopGeneration()
    const targetDocId = isGeneralMode ? null : documentId
    let created: ChatConversation | null = null

    try {
      const res = await fetch('/api/chat/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId: targetDocId, title: 'New Chat' }),
      })
      if (res?.ok) {
        const json = await res.json().catch(() => null)
        if (json?.conversation) created = json.conversation
      }
    } catch {}

    if (!created) {
      const now = new Date().toISOString()
      created = {
        id: `local_${Date.now()}`,
        document_id: targetDocId,
        title: 'New Chat',
        summary: '',
        summarized_up_to: 0,
        message_count: 0,
        last_message_at: now,
        created_at: now,
        updated_at: now,
      }
    }

    const welcome = [buildWelcomeMessage(documentName, isGeneralMode)]
    localMessagesCacheRef.current[created.id] = welcome
    setConversations(prev => [created!, ...prev])
    setActiveConversationId(created.id)
    setMessages(welcome)
    setConversationSummary('')
    setShowSummaryBanner(false)
    setIsDrawerOpen(false)
  }, [documentId, documentName, isGeneralMode, handleStopGeneration])

  const handleSelectConversation = useCallback(
    async (convId: string) => {
      handleStopGeneration()
      if (activeConversationId) {
        localMessagesCacheRef.current[activeConversationId] = messages
      }

      setActiveConversationId(convId)
      setIsDrawerOpen(false)

      const selectedMeta = conversations.find(c => c.id === convId)
      setConversationSummary(selectedMeta?.summary || '')
      setShowSummaryBanner(Boolean(selectedMeta?.summary))

      if (convId.startsWith('local_')) {
        const cached = localMessagesCacheRef.current[convId]
        setMessages(cached && cached.length > 0 ? cached : [buildWelcomeMessage(documentName, isGeneralMode)])
        return
      }

      try {
        const res = await fetch(`/api/chat/history?conversationId=${encodeURIComponent(convId)}`)
        if (res?.ok) {
          const json = await res.json().catch(() => null)
          if (json?.conversation?.summary) {
            setConversationSummary(json.conversation.summary)
            setShowSummaryBanner(true)
          }
          if (json?.messages && json.messages.length > 0) {
            setMessages(json.messages)
            return
          }
        }
      } catch {}

      const cached = localMessagesCacheRef.current[convId]
      setMessages(cached && cached.length > 0 ? cached : [buildWelcomeMessage(documentName, isGeneralMode)])
    },
    [activeConversationId, conversations, documentName, handleStopGeneration, isGeneralMode, messages]
  )

  const handleRenameConversation = useCallback(async (convId: string, title: string) => {
    const clean = title.trim()
    if (!clean) return
    setConversations(prev => prev.map(c => (c.id === convId ? { ...c, title: clean } : c)))

    if (!convId.startsWith('local_')) {
      try {
        await fetch('/api/chat/conversations', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ conversationId: convId, title: clean }),
        })
      } catch {}
    }
  }, [])

  const handleDeleteConversation = useCallback(
    async (convId: string) => {
      const remaining = conversations.filter(c => c.id !== convId)
      setConversations(remaining)
      delete localMessagesCacheRef.current[convId]

      if (!convId.startsWith('local_')) {
        try {
          await fetch('/api/chat/conversations', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ conversationId: convId }),
          })
        } catch {}
      }

      if (activeConversationId === convId) {
        if (remaining.length > 0) {
          await handleSelectConversation(remaining[0].id)
        } else {
          setActiveConversationId(null)
          setConversationSummary('')
          setShowSummaryBanner(false)
          setMessages([buildWelcomeMessage(documentName, isGeneralMode)])
        }
      }
    },
    [activeConversationId, conversations, documentName, handleSelectConversation, isGeneralMode]
  )

  const handleSummarizeConversation = useCallback(async () => {
    const turnMessages = messages
      .filter(m => m.id !== 'welcome' && m.content.trim().length > 0)
      .map(m => ({ role: m.role, content: m.content }))

    if (turnMessages.length === 0 || isSummarizing) return
    setIsSummarizing(true)

    try {
      const res = await fetch('/api/chat/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId: activeConversationId && !activeConversationId.startsWith('local_') ? activeConversationId : null,
          documentId: isGeneralMode ? null : documentId,
          documentName,
          messages: turnMessages,
        }),
      })
      if (res?.ok) {
        const json = await res.json().catch(() => null)
        if (json?.summary) {
          setConversationSummary(json.summary)
          setShowSummaryBanner(true)
          if (activeConversationId) {
            setConversations(prev =>
              prev.map(c => (c.id === activeConversationId ? { ...c, summary: json.summary } : c))
            )
          }
        }
      }
    } catch {} finally {
      setIsSummarizing(false)
    }
  }, [activeConversationId, documentId, documentName, isGeneralMode, isSummarizing, messages])

  const handleCopyResponse = useCallback(async (msg: ChatMessage) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(msg.content)
      }
      setCopiedMessageId(msg.id)
      setTimeout(() => setCopiedMessageId(prev => (prev === msg.id ? null : prev)), 2000)
    } catch {}
  }, [])

  const handleFeedback = useCallback(async (msgId: string, nextValue: 'up' | 'down') => {
    let targetFeedback: MessageFeedback = nextValue
    setMessages(prev =>
      prev.map(m => {
        if (m.id !== msgId) return m
        targetFeedback = m.feedback === nextValue ? null : nextValue
        return { ...m, feedback: targetFeedback }
      })
    )

    try {
      await fetch('/api/chat/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId: msgId, feedback: targetFeedback }),
      })
    } catch {}
  }, [])

  const handleAttachmentSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 3)
    if (files.length === 0) return

    const processed: ChatAttachmentInput[] = []
    for (const file of files) {
      if (file.type.startsWith('image/') && file.size <= 4 * 1024 * 1024) {
        const dataUrl = await new Promise<string | undefined>(resolve => {
          const reader = new FileReader()
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined)
          reader.onerror = () => resolve(undefined)
          reader.readAsDataURL(file)
        })
        if (dataUrl) {
          processed.push({
            kind: 'image',
            name: file.name,
            mimeType: file.type,
            dataUrl,
          })
        }
      } else if (file.size <= 512 * 1024) {
        const textContent = await file.text().catch(() => '')
        if (textContent.trim()) {
          processed.push({
            kind: 'file',
            name: file.name,
            mimeType: file.type || 'text/plain',
            textContent: textContent.slice(0, 80_000),
          })
        }
      }
    }

    if (processed.length > 0) {
      setAttachments(prev => [...prev, ...processed].slice(0, 3))
    }
    e.target.value = ''
  }, [])

  // Shared streaming runner for both new prompts and Regenerate
  const streamAssistantTurn = useCallback(
    async (params: {
      conversationHistoryForApi: ChatMessage[]
      assistantMsgId: string
      convId: string | null
      regenerate?: boolean
      turnAttachments?: ChatAttachmentInput[]
    }) => {
      const controller = new AbortController()
      abortControllerRef.current = controller
      setIsLoading(true)
      setIsStreaming(true)

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            documentId: isGeneralMode ? null : documentId,
            mode: isGeneralMode ? 'general' : 'document',
            conversationId: params.convId && !params.convId.startsWith('local_') ? params.convId : null,
            regenerate: Boolean(params.regenerate),
            teachingLevel,
            attachments: params.turnAttachments,
            messages: params.conversationHistoryForApi.map(m => ({
              role: m.role,
              content: m.content,
            })),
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
              id: params.assistantMsgId,
              role: 'assistant',
              content: `⚠️ ${errMessage}`,
              matchType: 'none',
            },
          ])
          return
        }

        const serverMatch = (response.headers.get('x-document-match') || (isGeneralMode ? 'none' : 'full')) as
          | 'full'
          | 'partial'
          | 'none'

        let toolsUsed: TutorToolKind[] = []
        try {
          const toolsHeader = response.headers.get('x-tools-selected')
          if (toolsHeader) {
            const parsedTools = JSON.parse(toolsHeader)
            if (Array.isArray(parsedTools)) toolsUsed = parsedTools
          }
        } catch {}

        const reader = response.body?.getReader()
        const decoder = new TextDecoder()

        setMessages(prev => [
          ...prev,
          {
            id: params.assistantMsgId,
            role: 'assistant',
            content: '',
            citations: [],
            matchType: serverMatch,
            toolsUsed,
          },
        ])

        if (reader) {
          let streamBuffer = ''
          let hasStarted = false
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            const chunk = decoder.decode(value, { stream: true })
            streamBuffer += chunk
            const currentText = streamBuffer

            if (!hasStarted && currentText.trim().length > 0) {
              hasStarted = true
              setIsLoading(false)
            }

            const citations = isGeneralMode ? [] : extractCitations(currentText)

            let dynamicMatch: 'full' | 'partial' | 'none' = isGeneralMode ? 'none' : serverMatch
            if (
              isGeneralMode ||
              serverMatch === 'none' ||
              currentText.startsWith('Ye topic aapke document me nahi mila') ||
              currentText.startsWith('This topic was not found')
            ) {
              dynamicMatch = 'none'
            } else if (
              serverMatch === 'partial' ||
              currentText.includes('Aur asaan bhasha me') ||
              currentText.includes('Bahar ke gyaan se') ||
              currentText.includes('In Simpler Terms')
            ) {
              dynamicMatch = citations.length > 0 ? 'partial' : 'none'
            }

            setMessages(prev =>
              prev.map(m =>
                m.id === params.assistantMsgId
                  ? { ...m, content: currentText, citations, matchType: dynamicMatch }
                  : m
              )
            )
          }
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setMessages(prev => [
            ...prev,
            {
              id: params.assistantMsgId,
              role: 'assistant',
              content: '⚠️ Network connection lost. Please verify your connection and try again.',
              matchType: 'none',
            },
          ])
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null
        }
        setIsLoading(false)
        setIsStreaming(false)
      }
    },
    [documentId, isGeneralMode, teachingLevel]
  )

  // 4. Send Message to AI Route (Streaming)
  const sendMessage = async (textToSend?: string) => {
    const question = (textToSend || input).trim()
    if ((!question && attachments.length === 0) || isLoading || isStreaming) return

    const finalQuestion = question || 'Analyze the attached image or file.'
    const turnAttachments = [...attachments]

    setInput('')
    setAttachments([])
    const userMsgId = generateId()
    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      content: finalQuestion,
      attachments: turnAttachments.length > 0 ? turnAttachments : undefined,
    }
    const assistantMsgId = generateId()

    let convId = activeConversationId
    if (!convId && conversations.length === 0) {
      try {
        const res = await fetch('/api/chat/conversations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            documentId: isGeneralMode ? null : documentId,
            title: deriveConversationTitle(finalQuestion),
          }),
        })
        if (res?.ok) {
          const json = await res.json().catch(() => null)
          if (json?.conversation) {
            convId = json.conversation.id
            setActiveConversationId(convId)
            setConversations(prev => [json.conversation, ...prev])
          }
        }
      } catch {}
    } else if (convId) {
      setConversations(prev =>
        prev.map(c =>
          c.id === convId && c.title === 'New Chat'
            ? { ...c, title: deriveConversationTitle(finalQuestion) }
            : c
        )
      )
    }

    const nextHistory = [...messages, userMsg]
    setMessages(nextHistory)

    await streamAssistantTurn({
      conversationHistoryForApi: nextHistory.filter(m => m.id !== 'welcome'),
      assistantMsgId,
      convId,
      turnAttachments,
    })
  }

  // Regenerate response for a given assistant message turn
  const handleRegenerate = useCallback(
    async (assistantMessageId: string) => {
      if (isLoading || isStreaming) return
      const targetIndex = messages.findIndex(m => m.id === assistantMessageId)
      if (targetIndex <= 0) return

      const truncatedHistory = messages.slice(0, targetIndex)
      const hasUserPrompt = truncatedHistory.some(m => m.role === 'user')
      if (!hasUserPrompt) return

      const nextAssistantId = generateId()
      setMessages(truncatedHistory)

      await streamAssistantTurn({
        conversationHistoryForApi: truncatedHistory.filter(m => m.id !== 'welcome'),
        assistantMsgId: nextAssistantId,
        convId: activeConversationId,
        regenerate: true,
      })
    },
    [activeConversationId, isLoading, isStreaming, messages, streamAssistantTurn]
  )

  // Render badge helper based strictly on matchType & citations
  const renderBadge = (msg: ChatMessage) => {
    const isNone =
      msg.matchType === 'none' ||
      (!msg.citations || msg.citations.length === 0) ||
      msg.content.includes('Ye topic aapke document me nahi mila') ||
      msg.content.includes('This topic was not found')

    if (isNone) {
      return (
        <span
          data-testid="badge-general"
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shadow-2xs"
          style={{
            backgroundColor: '#FEF3C7',
            color: '#92400E',
            borderColor: '#FCD34D',
          }}
        >
          <span>💡 General knowledge se</span>
        </span>
      )
    }

    if (msg.matchType === 'partial') {
      return (
        <span
          data-testid="badge-partial"
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shadow-2xs"
          style={{
            backgroundColor: '#DBEAFE',
            color: '#1E40AF',
            borderColor: '#93C5FD',
          }}
        >
          <span>📄+💡 Document + extra explanation</span>
        </span>
      )
    }

    return (
      <span
        data-testid="badge-document"
        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border shadow-2xs"
        style={{
          backgroundColor: '#D1FAE5',
          color: '#065F46',
          borderColor: '#6EE7B7',
        }}
      >
        <span>📄 Document se</span>
      </span>
    )
  }

  // Save assistant message to personal notes with badge included
  const handleSaveMessageToNotes = async (msg: ChatMessage) => {
    setNoteSaveError(null)
    try {
      const sourcePage = msg.citations && msg.citations.length > 0 ? msg.citations[0] : 1
      const isNone =
        msg.matchType === 'none' ||
        (!msg.citations || msg.citations.length === 0) ||
        msg.content.includes('Ye topic aapke document me nahi mila') ||
        msg.content.includes('This topic was not found')

      const badgeLabel = isNone
        ? '💡 General knowledge se'
        : msg.matchType === 'partial'
        ? '📄+💡 Document + extra explanation'
        : '📄 Document se'

      const contentToSave = `[Badge: ${badgeLabel}]\n\n${msg.content}`

      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentId,
          content: contentToSave,
          color: isNone ? 'orange' : msg.matchType === 'partial' ? 'blue' : 'green',
          sourcePage,
        }),
      })
      if (res.ok) {
        setSavedNoteMessageId(msg.id)
        setTimeout(() => setSavedNoteMessageId(null), 2500)
      } else {
        const json = await res.json().catch(() => null)
        setNoteSaveError(json?.error || 'Could not save note.')
      }
    } catch {
      setNoteSaveError('Network error while saving note.')
    }
  }

  const isFullMode = layoutMode === 'full'

  return (
    <div
      ref={chatRootRef}
      tabIndex={-1}
      data-testid="chat-panel-root"
      className="flex flex-col h-full w-full min-w-0 rounded-2xl overflow-hidden border shadow-sm relative outline-none"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      {/* Compact Chat Header (~44px) */}
      <div
        data-testid="chat-panel-header"
        className="min-h-[44px] sm:h-11 flex items-center justify-between px-3 sm:px-4 py-1 gap-2 border-b flex-shrink-0"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
          >
            <Sparkle size={15} weight="fill" />
          </div>

          <div className="min-w-0 flex flex-col justify-center">
            <h2 className="font-bold text-xs sm:text-sm leading-tight truncate" style={{ color: 'var(--text)' }}>
              TutorBuddy AI Interactive Chat
            </h2>
            <p className="text-[11px] leading-tight truncate hidden xl:block" style={{ color: 'var(--text-muted)' }}>
              Document-first hybrid tutoring with page citations & intuitive explanations
            </p>
          </div>
        </div>

        {/* Right Controls: Personal Learning Level, Chats History, New Chat, Chat Zoom + Split/Full Mode */}
        <div className="flex items-center gap-1.5 flex-shrink-0 overflow-x-auto scrollbar-none">
          <button
            type="button"
            data-testid="toggle-learning-bar-btn"
            onClick={() => setIsLearningBarOpen(prev => !prev)}
            aria-label="Personal learning controls and teaching level"
            aria-expanded={isLearningBarOpen}
            title={`Teaching Level: ${teachingLevel} (click for Personal Learning & Practice)`}
            className="h-8 sm:h-9 px-2 rounded-lg border flex items-center gap-1 text-[11px] font-semibold transition-colors hover:bg-black/5 dark:hover:bg-white/5 flex-shrink-0 cursor-pointer"
            style={{
              backgroundColor: isLearningBarOpen ? 'var(--primary-soft)' : 'var(--surface)',
              borderColor: isLearningBarOpen ? 'var(--primary)' : 'var(--border)',
              color: isLearningBarOpen ? 'var(--primary)' : 'var(--text)',
            }}
          >
            <GraduationCap size={15} weight="bold" style={{ color: 'var(--primary)' }} />
            <span className="hidden md:inline capitalize">{teachingLevel}</span>
          </button>

          <button
            type="button"
            data-testid="toggle-conversations-btn"
            onClick={() => setIsDrawerOpen(prev => !prev)}
            aria-label="Conversation history"
            aria-expanded={isDrawerOpen}
            title="Conversations & Summary"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/5 flex-shrink-0 cursor-pointer"
            style={{
              backgroundColor: isDrawerOpen ? 'var(--primary-soft)' : 'var(--surface)',
              borderColor: isDrawerOpen ? 'var(--primary)' : 'var(--border)',
              color: isDrawerOpen ? 'var(--primary)' : 'var(--text-muted)',
            }}
          >
            <ClockCounterClockwise size={15} weight="bold" />
          </button>

          <button
            type="button"
            data-testid="new-chat-btn"
            onClick={handleNewChat}
            aria-label="New Chat"
            title="New Chat"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/5 flex-shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--border)',
              color: 'var(--primary)',
            }}
          >
            <Plus size={15} weight="bold" />
          </button>

          <div
            className="flex items-center border rounded-lg bg-surface flex-shrink-0"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            role="group"
            aria-label="Chat zoom controls"
          >
            <button
              type="button"
              data-testid="chat-zoom-out-btn"
              onClick={() => applyChatZoom(liveChatZoomRef.current - CHAT_ZOOM_STEP, { immediateCommit: true })}
              aria-label="Zoom out chat"
              title="Zoom out chat (Ctrl + -)"
              className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-[11px] font-bold hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              A-
            </button>
            <span
              ref={chatZoomLabelRef}
              data-testid="chat-zoom-reset"
              onDoubleClick={() => applyChatZoom(100, { immediateCommit: true })}
              title="Double-click to reset chat zoom (100%)"
              className="text-[11px] px-1 font-mono font-medium select-none cursor-pointer"
              style={{ color: 'var(--text)' }}
            >
              {chatZoom}%
            </span>
            <button
              type="button"
              data-testid="chat-zoom-in-btn"
              onClick={() => applyChatZoom(liveChatZoomRef.current + CHAT_ZOOM_STEP, { immediateCommit: true })}
              aria-label="Zoom in chat"
              title="Zoom in chat (Ctrl + +)"
              className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-[11px] font-bold hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              A+
            </button>
          </div>

        {(onToggleLayoutMode || onSplitMode || onFullMode) && (
          <div className="flex items-center gap-1 flex-shrink-0">
            {!isFullMode && onSplitMode && onFullMode ? (
              <div
                className="inline-flex items-center gap-0.5 p-0.5 rounded-xl border"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                role="group"
                aria-label="Chat workspace layout mode"
              >
                <button
                  type="button"
                  data-testid="mode-split-btn"
                  aria-pressed={layoutMode === 'split'}
                  aria-label="Split Mode"
                  title="Split Mode"
                  onClick={onSplitMode}
                  className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-all cursor-pointer"
                  style={{
                    backgroundColor: layoutMode === 'split' ? 'var(--primary)' : 'transparent',
                    color: layoutMode === 'split' ? '#FFFFFF' : 'var(--text-muted)',
                  }}
                >
                  <Columns size={17} weight={layoutMode === 'split' ? 'fill' : 'regular'} />
                </button>

                <button
                  type="button"
                  data-testid="mode-full-btn"
                  aria-pressed={false}
                  aria-label="Full Mode"
                  title="Full Mode"
                  onClick={onFullMode}
                  className="w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg transition-all cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                  style={{
                    backgroundColor: 'transparent',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Maximize2 size={16} />
                </button>
              </div>
            ) : (
              onToggleLayoutMode && (
                <button
                  type="button"
                  data-testid="chat-header-mode-toggle"
                  onClick={onToggleLayoutMode}
                  className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-lg bg-transparent hover:bg-black/5 dark:hover:bg-white/5 active:scale-95 transition-colors flex items-center justify-center flex-shrink-0 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title={isFullMode ? 'Exit Full Mode' : 'Full Mode'}
                  aria-label={isFullMode ? 'Exit Full Mode' : 'Expand AI Chat to Full Mode'}
                >
                  {isFullMode ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                </button>
              )
            )}
          </div>
        )}
        </div>
      </div>

      {/* Chat Body */}
      <div
        data-testid="chat-panel-body"
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        <PersonalLearningBar
          isOpen={isLearningBarOpen}
          documentId={documentId}
          teachingLevel={teachingLevel}
          onChangeLevel={lvl => {
            setTeachingLevel(lvl)
            try {
              window.localStorage.setItem('tutorbuddy_teaching_level', lvl)
            } catch {}
          }}
          onGeneratePracticeQuestions={() => {
            setIsLearningBarOpen(false)
            void sendMessage(
              `Generate 3 ${teachingLevel}-level practice questions${isGeneralMode ? '' : ' from this document'} with expandable step-by-step solutions.`
            )
          }}
          onGenerateRevisionNotes={() => {
            setIsLearningBarOpen(false)
            void sendMessage(
              `Create concise ${teachingLevel}-level revision notes and key formulas${isGeneralMode ? '' : ' from this document'} for quick exam review.`
            )
          }}
          onClose={() => setIsLearningBarOpen(false)}
        />

        <ConversationDrawer
          isOpen={isDrawerOpen}
          conversations={conversations}
          activeConversationId={activeConversationId}
          isSummarizing={isSummarizing}
          hasMessages={messages.some(m => m.id !== 'welcome')}
          onClose={() => setIsDrawerOpen(false)}
          onSelectConversation={handleSelectConversation}
          onNewChat={handleNewChat}
          onRenameConversation={handleRenameConversation}
          onDeleteConversation={handleDeleteConversation}
          onSummarizeConversation={handleSummarizeConversation}
        />

        {showSummaryBanner && conversationSummary && (
          <div
            data-testid="conversation-summary-card"
            className="mx-3.5 sm:mx-5 mt-3 p-3 rounded-xl border text-xs flex-shrink-0"
            style={{
              backgroundColor: 'var(--bg-sidebar)',
              borderColor: 'var(--border)',
              color: 'var(--text)',
            }}
          >
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="font-bold flex items-center gap-1.5" style={{ color: 'var(--primary)' }}>
                <Sparkle size={13} weight="fill" />
                Conversation Summary
              </span>
              <button
                type="button"
                onClick={() => setShowSummaryBanner(false)}
                aria-label="Dismiss conversation summary"
                className="text-xs font-bold px-1.5 py-0.5 rounded hover:bg-black/5 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                ×
              </button>
            </div>
            <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {conversationSummary}
            </p>
          </div>
        )}

      {noteSaveError && (
        <div
          role="alert"
          className="mx-6 mt-3 px-3 py-2 rounded-xl text-xs font-medium border flex items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--danger-bg)', color: 'var(--danger)', borderColor: 'var(--danger)' }}
        >
          <span>{noteSaveError}</span>
          <button
            type="button"
            onClick={() => setNoteSaveError(null)}
            className="font-bold cursor-pointer px-1"
            aria-label="Dismiss note error"
          >
            ×
          </button>
        </div>
      )}

      {/* Messages Scroll Area (independently scaled via --chat-scale) */}
      <div
        ref={messagesScrollRef}
        data-testid="chat-messages-scroll"
        onScroll={e => {
          chatScrollTopRef.current = e.currentTarget.scrollTop
        }}
        style={
          {
            scrollbarGutter: 'stable',
            '--chat-scale': String(chatZoom / 100),
          } as React.CSSProperties
        }
        className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5 space-y-5"
      >
        {messages.map(msg => {
          const isUser = msg.role === 'user'

          return (
            <div
              key={msg.id}
              className={`flex gap-2.5 sm:gap-3.5 ${isUser ? 'justify-end' : 'justify-start'}`}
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
                className={`max-w-[92%] sm:max-w-[85%] rounded-2xl p-3.5 sm:p-4 text-sm leading-relaxed shadow-sm transition-all ${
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
                  <div
                    className="flex items-center justify-between pb-2 mb-2 border-b text-xs font-semibold gap-2 flex-wrap"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span style={{ color: 'var(--primary)' }}>AI Tutor</span>
                      {renderBadge(msg)}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {documentId && (
                        <button
                          onClick={() => handleSaveMessageToNotes(msg)}
                          className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                          title="Add response to Personal Notes with Badge"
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
                      )}

                      <button
                        onClick={() => toggleSpeech(msg.id, msg.content)}
                        className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                        title={speakingMessageId === msg.id ? 'Stop listening' : 'Read aloud'}
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {speakingMessageId === msg.id ? <Stop size={14} /> : <SpeakerHigh size={14} />}
                      </button>
                    </div>
                  </div>
                )}

                <div
                  data-testid="chat-message-content"
                  className="leading-relaxed"
                  style={{ fontSize: 'calc(0.875rem * var(--chat-scale, 1))' }}
                >
                  {isUser ? (
                    <div className="space-y-2">
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {msg.attachments.map((att, idx) => (
                            <span
                              key={`${att.name}-${idx}`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-white/20"
                            >
                              {att.kind === 'image' ? '🖼️' : '📎'} {att.name}
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    </div>
                  ) : (
                    <>
                      {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                        <div
                          data-testid="active-tools-bar"
                          className="flex items-center gap-1 flex-wrap mb-2 text-[10px] font-semibold"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {msg.toolsUsed.map(tool => {
                            const labelMap: Record<TutorToolKind, string> = {
                              web_search: '🔍 Web Search',
                              file_analysis: '📁 File Analysis',
                              code_execution: '⚙️ Code Sandbox',
                              math_calculation: '🧮 Math',
                              data_analysis: '📊 Data Analysis',
                              image_understanding: '🖼️ Vision',
                              document_retrieval: '📄 Doc RAG',
                            }
                            return (
                              <span
                                key={tool}
                                className="px-1.5 py-0.5 rounded-md border"
                                style={{
                                  borderColor: 'var(--border)',
                                  backgroundColor: 'var(--surface)',
                                }}
                              >
                                {labelMap[tool]}
                              </span>
                            )
                          })}
                        </div>
                      )}
                      <MarkdownMessage content={msg.content} onCitationClick={onCitationClick} />
                    </>
                  )}
                </div>

                {/* Assistant Response Action Toolbar (Copy, Regenerate, Feedback) */}
                {!isUser && msg.id !== 'welcome' && msg.content.trim().length > 0 && (
                  <div
                    data-testid="message-actions-bar"
                    className="mt-3 pt-2 border-t flex items-center justify-between gap-2 flex-wrap"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-testid="copy-response-btn"
                        onClick={() => handleCopyResponse(msg)}
                        aria-label="Copy response"
                        title="Copy response"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                        style={{ color: copiedMessageId === msg.id ? 'var(--success)' : 'var(--text-muted)' }}
                      >
                        {copiedMessageId === msg.id ? (
                          <>
                            <Check size={13} weight="bold" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy size={13} />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid="regenerate-btn"
                        onClick={() => handleRegenerate(msg.id)}
                        disabled={isLoading || isStreaming}
                        aria-label="Regenerate response"
                        title="Regenerate response"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-40 transition-colors cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <ArrowsClockwise size={13} />
                        <span>Regenerate</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-testid="feedback-up-btn"
                        onClick={() => handleFeedback(msg.id, 'up')}
                        aria-label="Helpful response"
                        aria-pressed={msg.feedback === 'up'}
                        title="Helpful"
                        className="p-1.5 rounded-md hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                        style={{
                          color: msg.feedback === 'up' ? 'var(--success)' : 'var(--text-muted)',
                          backgroundColor: msg.feedback === 'up' ? 'var(--success-bg)' : 'transparent',
                        }}
                      >
                        <ThumbsUp size={13} weight={msg.feedback === 'up' ? 'fill' : 'regular'} />
                      </button>
                      <button
                        type="button"
                        data-testid="feedback-down-btn"
                        onClick={() => handleFeedback(msg.id, 'down')}
                        aria-label="Needs improvement"
                        aria-pressed={msg.feedback === 'down'}
                        title="Needs improvement"
                        className="p-1.5 rounded-md hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                        style={{
                          color: msg.feedback === 'down' ? 'var(--danger)' : 'var(--text-muted)',
                          backgroundColor: msg.feedback === 'down' ? 'var(--danger-bg)' : 'transparent',
                        }}
                      >
                        <ThumbsDown size={13} weight={msg.feedback === 'down' ? 'fill' : 'regular'} />
                      </button>
                    </div>
                  </div>
                )}

                {/* Citation Chips bottom bar (Strictly hidden for Case 3 / General Knowledge) */}
                {!isUser &&
                  msg.matchType !== 'none' &&
                  msg.citations &&
                  msg.citations.length > 0 &&
                  !msg.content.includes('Ye topic aapke document me nahi mila') &&
                  !msg.content.includes('This topic was not found') && (
                    <div
                      className="mt-3 pt-2.5 border-t flex items-center gap-1.5 flex-wrap"
                      style={{ borderColor: 'var(--border)' }}
                      data-testid="sources-cited-bar"
                    >
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                        Sources cited:
                      </span>
                      {msg.citations.map(p => (
                        <button
                          key={p}
                          onClick={() => onCitationClick(p)}
                          className="px-2 py-0.5 rounded-full text-xs font-bold transition-all hover:brightness-95 cursor-pointer"
                          style={{
                            backgroundColor: 'var(--streak-bg)',
                            color: '#B45309',
                          }}
                          title={`Click to view page ${p} in document`}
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
              <span>Evaluating document relevance & preparing explanation...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Suggestion Chips */}
      <div
        className="px-3.5 sm:px-6 py-2.5 border-t flex items-center gap-2 overflow-x-auto flex-shrink-0 scrollbar-none"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        {(isGeneralMode
          ? [
              'Explain recursion with Python code',
              'Solve x² - 5x + 6 = 0 step by step',
              'Draw a Mermaid flowchart of HTTP lifecycle',
              'Explain Newton’s laws in Hindi',
            ]
          : [
              'Summarize the main points of this document',
              'Draw a Mermaid visual diagram of key concepts',
              'Explain the core concepts in simpler terms',
              'Key terms and their definitions',
              'Quiz me on this chapter',
            ]
        ).map(chip => (
          <button
            key={chip}
            onClick={() => sendMessage(chip)}
            disabled={isLoading}
            className="px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all hover:bg-black/5 dark:hover:bg-white/5 active:scale-95 cursor-pointer"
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
        className="p-3 sm:p-4 border-t flex-shrink-0"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        {recognitionError && (
          <p className="text-xs mb-2 text-red-500">{recognitionError}</p>
        )}

        {attachments.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap mb-2" data-testid="chat-attachments-preview">
            {attachments.map((att, idx) => (
              <div
                key={`${att.name}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-medium"
                style={{
                  backgroundColor: 'var(--bg-page)',
                  borderColor: 'var(--border)',
                  color: 'var(--text)',
                }}
              >
                <span>{att.kind === 'image' ? '🖼️' : '📄'}</span>
                <span className="max-w-[140px] truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachments(prev => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove ${att.name}`}
                  className="p-0.5 rounded hover:bg-black/10 cursor-pointer"
                >
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          data-testid="chat-file-input"
          multiple
          accept="image/*,.txt,.md,.csv,.json,.py,.js,.ts"
          onChange={handleAttachmentSelect}
          className="hidden"
        />

        <div
          className="flex items-center gap-2 p-1.5 pl-3 rounded-2xl border transition-all shadow-sm"
          style={{
            backgroundColor: 'var(--bg-page)',
            borderColor: isListening ? 'var(--danger)' : 'var(--border)',
          }}
        >
          <button
            type="button"
            data-testid="chat-attach-btn"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading || isStreaming}
            aria-label="Attach image or file"
            title="Attach image or code/data file"
            className="p-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-40"
            style={{ color: 'var(--text-muted)' }}
          >
            <Paperclip size={18} />
          </button>

          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') sendMessage()
            }}
            placeholder={
              isListening ? 'Listening (speak now in Hindi or English)...' : 'Ask anything about this document or topic...'
            }
            disabled={isLoading}
            className="flex-1 bg-transparent text-sm outline-none transition-all"
            style={{ color: 'var(--text)' }}
          />

          {/* Mic Button */}
          <button
            onClick={toggleListening}
            aria-label={isListening ? 'Stop recording' : 'Speak your question'}
            className={`p-2.5 rounded-xl transition-all cursor-pointer ${
              isListening ? 'bg-red-500 text-white animate-pulse' : 'hover:bg-black/5 dark:hover:bg-white/5'
            }`}
            style={{ color: isListening ? '#FFFFFF' : 'var(--text-muted)' }}
            title="Speech to Text (Hindi & English)"
          >
            {isListening ? <MicrophoneSlash size={18} weight="fill" /> : <Microphone size={18} />}
          </button>

          {/* Send or Stop Generation Button */}
          {isLoading || isStreaming ? (
            <button
              type="button"
              data-testid="stop-generation-btn"
              onClick={handleStopGeneration}
              aria-label="Stop generating"
              title="Stop generating"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white transition-all shadow-sm hover:brightness-105 active:scale-95 cursor-pointer"
              style={{ backgroundColor: 'var(--danger)' }}
            >
              <Square size={16} weight="fill" />
            </button>
          ) : (
            <button
              onClick={() => sendMessage()}
              disabled={!input.trim() && attachments.length === 0}
              aria-label="Send message"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white transition-all shadow-sm hover:brightness-105 active:scale-95 disabled:opacity-40 cursor-pointer"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              <PaperPlaneRight size={18} weight="fill" />
            </button>
          )}
        </div>
      </div>
      </div>
    </div>
  )
})

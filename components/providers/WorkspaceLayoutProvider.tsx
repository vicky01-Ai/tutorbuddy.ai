'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'

export type ChatLayoutMode = 'split' | 'full' | 'pdf-full'

const SIDEBAR_STORAGE_KEY = 'tutorbuddy_sidebar_collapsed'

interface LayoutSnapshot {
  mode: ChatLayoutMode
  mobileTab: 'viewer' | 'chat'
}

interface WorkspaceLayoutContextValue {
  chatLayoutMode: ChatLayoutMode
  setChatLayoutMode: (mode: ChatLayoutMode) => void
  toggleChatLayoutMode: () => void
  enterFullMode: (target: 'full' | 'pdf-full') => void
  exitFullMode: () => void
  mobileTab: 'viewer' | 'chat'
  setMobileTab: (tab: 'viewer' | 'chat') => void
  isSidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
  toggleSidebar: () => void
  isSidebarCollapsed: boolean
  setSidebarCollapsed: (collapsed: boolean) => void
  toggleSidebarCollapsed: () => void
}

const WorkspaceLayoutContext = createContext<WorkspaceLayoutContextValue>({
  chatLayoutMode: 'split',
  setChatLayoutMode: () => {},
  toggleChatLayoutMode: () => {},
  enterFullMode: () => {},
  exitFullMode: () => {},
  mobileTab: 'chat',
  setMobileTab: () => {},
  isSidebarOpen: false,
  setSidebarOpen: () => {},
  toggleSidebar: () => {},
  isSidebarCollapsed: false,
  setSidebarCollapsed: () => {},
  toggleSidebarCollapsed: () => {},
})

export function WorkspaceLayoutProvider({ children }: { children: React.ReactNode }) {
  const [chatLayoutMode, setChatLayoutMode] = useState<ChatLayoutMode>('split')
  const [mobileTab, setMobileTab] = useState<'viewer' | 'chat'>('chat')
  const [isSidebarOpen, setSidebarOpen] = useState(false)
  const [isSidebarCollapsed, setSidebarCollapsedState] = useState(false)
  const [previousSnapshot, setPreviousSnapshot] = useState<LayoutSnapshot>({
    mode: 'split',
    mobileTab: 'chat',
  })

  // Restore saved sidebar state after hydration
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
      if (saved === 'true') {
        requestAnimationFrame(() => {
          setSidebarCollapsedState(true)
        })
      }
    } catch {}
  }, [])

  const setSidebarCollapsed = useCallback((collapsed: boolean) => {
    setSidebarCollapsedState(collapsed)
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed))
    } catch {}
  }, [])

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsedState(prev => {
      const next = !prev
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next))
      } catch {}
      return next
    })
  }, [])

  const enterFullMode = useCallback(
    (target: 'full' | 'pdf-full') => {
      setChatLayoutMode(prev => {
        if (prev === 'split') {
          setPreviousSnapshot(snap => ({ ...snap, mode: 'split' }))
        }
        return target
      })
      setMobileTab(target === 'full' ? 'chat' : 'viewer')
    },
    []
  )

  const exitFullMode = useCallback(() => {
    setChatLayoutMode(previousSnapshot.mode)
    setMobileTab(previousSnapshot.mobileTab)
  }, [previousSnapshot])

  const toggleChatLayoutMode = useCallback(() => {
    setChatLayoutMode(prev => {
      if (prev === 'split') {
        setMobileTab('chat')
        return 'full'
      }
      return previousSnapshot.mode
    })
  }, [previousSnapshot])

  const toggleSidebar = useCallback(() => {
    setSidebarOpen(prev => !prev)
  }, [])

  return (
    <WorkspaceLayoutContext.Provider
      value={{
        chatLayoutMode,
        setChatLayoutMode,
        toggleChatLayoutMode,
        enterFullMode,
        exitFullMode,
        mobileTab,
        setMobileTab,
        isSidebarOpen,
        setSidebarOpen,
        toggleSidebar,
        isSidebarCollapsed,
        setSidebarCollapsed,
        toggleSidebarCollapsed,
      }}
    >
      {children}
    </WorkspaceLayoutContext.Provider>
  )
}

export const useWorkspaceLayout = () => useContext(WorkspaceLayoutContext)

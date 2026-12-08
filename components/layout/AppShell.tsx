'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { useWorkspaceLayout } from '@/components/providers/WorkspaceLayoutProvider'

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { chatLayoutMode, isSidebarCollapsed } = useWorkspaceLayout()

  const isChatPage = pathname === '/chat' || pathname.startsWith('/chat/')
  const isFullChatMode =
    isChatPage && (chatLayoutMode === 'full' || chatLayoutMode === 'pdf-full')

  // Guarantee html & body themselves never scroll while on Chat & Explanations
  useEffect(() => {
    if (!isChatPage) return
    const prevHtmlOverflow = document.documentElement.style.overflow
    const prevBodyOverflow = document.body.style.overflow
    document.documentElement.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow
      document.body.style.overflow = prevBodyOverflow
    }
  }, [isChatPage])

  const sidebarPaddingClass = isFullChatMode
    ? 'pl-0'
    : isSidebarCollapsed
      ? 'pl-0 lg:pl-20'
      : 'pl-0 lg:pl-64'

  if (isChatPage) {
    return (
      <main
        className={`h-[100dvh] overflow-hidden flex flex-col transition-[padding] duration-300 ease-in-out ${sidebarPaddingClass}`}
      >
        {/* Fixed TopBar spacer (no outer height+padding overflow) */}
        <div className="h-12 flex-shrink-0" aria-hidden="true" />
        <div className="flex-1 min-h-0 min-w-0 flex flex-col p-2 w-full overflow-hidden">
          {children}
        </div>
      </main>
    )
  }

  return (
    <main
      className={`pt-12 min-h-screen transition-[padding] duration-300 ease-in-out ${sidebarPaddingClass}`}
    >
      <div className="mx-auto min-w-0 p-4 sm:p-6 lg:p-8 max-w-7xl">
        {children}
      </div>
    </main>
  )
}

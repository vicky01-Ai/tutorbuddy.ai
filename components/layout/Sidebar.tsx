'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  House,
  FileText,
  ChatCircle,
  Trophy,
  Cards,
  Wrench,
  NotePencil,
  Moon,
  Sun,
  X,
} from '@phosphor-icons/react'
import { OwlLogo } from '@/components/ui/OwlLogo'
import { useTheme } from '@/components/providers/ThemeProvider'
import { useWorkspaceLayout } from '@/components/providers/WorkspaceLayoutProvider'

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: House },
  { href: '/documents', label: 'My Documents', icon: FileText },
  { href: '/chat', label: 'Chat & Explanations', icon: ChatCircle },
  { href: '/quiz', label: 'Quiz Arena', icon: Trophy },
  { href: '/flashcards', label: 'Flashcards', icon: Cards },
  { href: '/study-tools', label: 'Study Tools', icon: Wrench },
  { href: '/notes', label: 'Personal Notes & Highlights', icon: NotePencil },
]

export function Sidebar() {
  const pathname = usePathname()
  const { theme, toggleTheme } = useTheme()
  const {
    chatLayoutMode,
    isSidebarOpen,
    setSidebarOpen,
    isSidebarCollapsed,
    toggleSidebarCollapsed,
  } = useWorkspaceLayout()

  const isChatPage = pathname === '/chat' || pathname.startsWith('/chat/')
  const isHiddenForFullMode =
    isChatPage && (chatLayoutMode === 'full' || chatLayoutMode === 'pdf-full')

  return (
    <>
      {/* Mobile/Tablet Drawer Backdrop */}
      {isSidebarOpen && !isHiddenForFullMode && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-[1px] z-20 lg:hidden transition-opacity duration-200"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        aria-hidden={isHiddenForFullMode}
        data-collapsed={isSidebarCollapsed}
        className={`fixed left-0 top-0 h-screen flex flex-col z-30 transition-all duration-300 ease-in-out ${
          isSidebarCollapsed ? 'w-64 lg:w-20' : 'w-64'
        } ${
          isHiddenForFullMode
            ? '-translate-x-full opacity-0 pointer-events-none'
            : isSidebarOpen
              ? 'translate-x-0 opacity-100 shadow-2xl lg:shadow-none'
              : '-translate-x-full lg:translate-x-0 opacity-100'
        }`}
        style={{ backgroundColor: 'var(--bg-sidebar)', borderRight: '1px solid var(--border)' }}
      >
        {/* Logo + Collapse Hamburger Menu */}
        <div
          className={`flex items-center py-5 border-b transition-all duration-300 ${
            isSidebarCollapsed ? 'justify-between px-5 lg:justify-center lg:px-3' : 'justify-between px-4'
          }`}
          style={{ borderColor: 'var(--border)' }}
        >
          <div className={`flex items-center gap-2.5 min-w-0 ${isSidebarCollapsed ? 'lg:hidden' : ''}`}>
            <OwlLogo className="w-8 h-8 flex-shrink-0" style={{ color: 'var(--primary)' } as React.CSSProperties} />
            <span className="text-lg font-semibold truncate" style={{ color: 'var(--text)' }}>
              TutorBuddy AI
            </span>
          </div>

          {/* Desktop 3-line Hamburger Menu Button (>=36x36px) */}
          <button
            type="button"
            data-testid="sidebar-collapse-toggle"
            onClick={toggleSidebarCollapsed}
            aria-expanded={!isSidebarCollapsed}
            aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:flex w-9 h-9 min-w-[36px] min-h-[36px] rounded-lg items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 active:scale-95 transition-all flex-shrink-0 cursor-pointer"
            style={{ color: 'var(--text)' }}
          >
            <span className="flex flex-col justify-center items-center gap-[3.5px] w-4 h-4" aria-hidden="true">
              <span className="block h-[2px] w-4 rounded-full bg-current" />
              <span className="block h-[2px] w-4 rounded-full bg-current" />
              <span className="block h-[2px] w-4 rounded-full bg-current" />
            </span>
          </button>

          {/* Mobile Drawer Close Button (>=36x36px) */}
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map(({ href, label, icon: Icon }) => {
            const isActive = pathname === href || pathname.startsWith(href + '/')
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setSidebarOpen(false)}
                title={label}
                aria-label={label}
                className={`flex items-center rounded-lg text-sm font-medium transition-all duration-150 ${
                  isSidebarCollapsed
                    ? 'gap-3 px-3 py-2.5 lg:justify-center lg:px-0 lg:w-11 lg:h-11 lg:mx-auto'
                    : 'gap-3 px-3 py-2.5'
                }`}
                style={{
                  backgroundColor: isActive ? 'var(--primary)' : 'transparent',
                  color: isActive ? '#fff' : 'var(--text-muted)',
                }}
              >
                {isActive ? (
                  <Icon size={20} weight="fill" className="flex-shrink-0" />
                ) : (
                  <Icon size={20} weight="regular" className="flex-shrink-0" />
                )}
                <span className={`truncate ${isSidebarCollapsed ? 'lg:hidden' : ''}`}>{label}</span>
              </Link>
            )
          })}
        </nav>

        {/* Dark mode toggle */}
        <div
          className={`py-4 border-t transition-all duration-300 ${
            isSidebarCollapsed ? 'px-5 lg:px-2 lg:flex lg:justify-center' : 'px-5'
          }`}
          style={{ borderColor: 'var(--border)' }}
        >
          <button
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            className={`flex items-center gap-2 rounded-lg text-sm transition-all min-h-[36px] min-w-[36px] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer ${
              isSidebarCollapsed ? 'px-3 py-2 lg:justify-center lg:px-2' : 'px-3 py-2'
            }`}
            style={{ color: 'var(--text-muted)' }}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            <span className={isSidebarCollapsed ? 'lg:hidden' : ''}>
              {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            </span>
          </button>
        </div>
      </aside>
    </>
  )
}

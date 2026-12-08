'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/actions/auth'
import { Fire, Lightning, User, SignOut, CaretDown, FileText, Check, List } from '@phosphor-icons/react'
import { useDocumentContext } from '@/components/providers/DocumentProvider'
import { useWorkspaceLayout } from '@/components/providers/WorkspaceLayoutProvider'

interface TopBarProps {
  userDisplayName?: string
  streak?: number
  xp?: number
  breadcrumb?: string
}

export function TopBar({ userDisplayName = 'User', streak = 0, xp = 0, breadcrumb }: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [docMenuOpen, setDocMenuOpen] = useState(false)
  const pathname = usePathname()
  const { documents, currentDoc, setCurrentDocId } = useDocumentContext()
  const { chatLayoutMode, toggleSidebar, isSidebarCollapsed } = useWorkspaceLayout()

  const isChatPage = pathname === '/chat' || pathname.startsWith('/chat/')
  const isFullChatMode =
    isChatPage && (chatLayoutMode === 'full' || chatLayoutMode === 'pdf-full')

  return (
    <header
      className={`fixed top-0 right-0 h-12 flex items-center justify-between px-3 sm:px-4 z-20 transition-[left] duration-300 ease-in-out ${
        isFullChatMode ? 'left-0' : isSidebarCollapsed ? 'left-0 lg:left-20' : 'left-0 lg:left-64'
      }`}
      style={{ backgroundColor: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
    >
      {/* Left: Mobile Drawer Toggle + Breadcrumb + Document Selector */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {!isFullChatMode && (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Open navigation menu"
            className="lg:hidden w-9 h-9 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border hover:bg-black/5 dark:hover:bg-white/5 transition-colors flex-shrink-0 cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <List size={18} weight="bold" />
          </button>
        )}

        {breadcrumb && (
          <div className="hidden md:block text-xs font-medium truncate" style={{ color: 'var(--text-muted)' }}>
            {breadcrumb}
          </div>
        )}

        {/* Current Document Selector Dropdown */}
        {documents.length > 0 && (
          <div className="relative min-w-0">
            <button
              onClick={() => setDocMenuOpen(o => !o)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-page)',
                color: 'var(--text)',
                border: '1px solid var(--border)',
              }}
              aria-label="Select active document"
            >
              <FileText size={15} className="flex-shrink-0" style={{ color: 'var(--primary)' }} />
              <span className="max-w-[120px] sm:max-w-[200px] truncate">
                {currentDoc ? currentDoc.name : 'Select Document'}
              </span>
              <CaretDown size={13} className="flex-shrink-0" style={{ color: 'var(--text-muted)' }} />
            </button>

            {docMenuOpen && (
              <div
                className="absolute left-0 top-full mt-1 w-64 rounded-xl shadow-lg py-1 z-50 max-h-72 overflow-y-auto"
                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
              >
                <div className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Current Document
                </div>
                {documents.map(doc => {
                  const isSelected = currentDoc?.id === doc.id
                  return (
                    <button
                      key={doc.id}
                      onClick={() => {
                        setCurrentDocId(doc.id)
                        setDocMenuOpen(false)
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 text-sm text-left hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                      style={{ color: 'var(--text)' }}
                    >
                      <span className="truncate pr-2">{doc.name}</span>
                      {isSelected && <Check size={16} style={{ color: 'var(--primary)' }} />}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: streak + xp + user */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
        {/* Streak pill */}
        <div
          className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full text-xs font-medium"
          style={{ backgroundColor: 'var(--streak-bg)', color: '#B45309' }}
        >
          <Fire size={14} weight="fill" color="#f97316" />
          <span>{streak}</span>
          <span className="hidden sm:inline">-Day Streak</span>
        </div>

        {/* XP pill */}
        <div
          className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full text-xs font-medium"
          style={{ backgroundColor: 'var(--xp-bg)', color: 'var(--primary)' }}
        >
          <Lightning size={14} weight="fill" />
          <span>+{xp.toLocaleString()}</span>
          <span className="hidden sm:inline">XP</span>
        </div>

        {/* User menu */}
        <div className="relative">
          <button
            onClick={() => setMenuOpen(o => !o)}
            className="flex items-center gap-1.5 px-1.5 sm:px-2 py-1 rounded-lg text-xs sm:text-sm transition-all cursor-pointer"
            style={{ color: 'var(--text)' }}
            aria-label="User menu"
          >
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
            >
              <User size={14} weight="fill" />
            </div>
            <span className="hidden sm:inline font-medium">{userDisplayName}</span>
            <CaretDown size={13} className="hidden sm:block" />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 top-full mt-1 w-48 rounded-xl shadow-lg py-1 z-50"
              style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
            >
              <form action={logout}>
                <button
                  type="submit"
                  className="w-full flex items-center gap-2 px-4 py-2 text-sm text-left transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                  style={{ color: 'var(--danger)' }}
                >
                  <SignOut size={16} />
                  Logout
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}

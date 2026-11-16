'use client'

import { useState } from 'react'
import { logout } from '@/app/actions/auth'
import { Fire, Lightning, User, SignOut, CaretDown, FileText, Check } from '@phosphor-icons/react'
import { useDocumentContext } from '@/components/providers/DocumentProvider'

interface TopBarProps {
  userDisplayName?: string
  streak?: number
  xp?: number
  breadcrumb?: string
}

export function TopBar({ userDisplayName = 'User', streak = 0, xp = 0, breadcrumb }: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [docMenuOpen, setDocMenuOpen] = useState(false)
  const { documents, currentDoc, setCurrentDocId } = useDocumentContext()

  return (
    <header
      className="fixed top-0 right-0 left-64 h-16 flex items-center justify-between px-6 z-20"
      style={{ backgroundColor: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
    >
      {/* Left: Breadcrumb + Document Selector */}
      <div className="flex items-center gap-4">
        {breadcrumb && (
          <div className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
            {breadcrumb}
          </div>
        )}

        {/* Current Document Selector Dropdown */}
        {documents.length > 0 && (
          <div className="relative">
            <button
              onClick={() => setDocMenuOpen(o => !o)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all"
              style={{
                backgroundColor: 'var(--bg-page)',
                color: 'var(--text)',
                border: '1px solid var(--border)',
              }}
              aria-label="Select active document"
            >
              <FileText size={16} style={{ color: 'var(--primary)' }} />
              <span className="max-w-[200px] truncate">
                {currentDoc ? currentDoc.name : 'Select Document'}
              </span>
              <CaretDown size={14} style={{ color: 'var(--text-muted)' }} />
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
      <div className="flex items-center gap-3">
        {/* Streak pill */}
        <div
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium"
          style={{ backgroundColor: 'var(--streak-bg)', color: '#B45309' }}
        >
          <Fire size={16} weight="fill" color="#f97316" />
          <span>{streak}-Day Streak</span>
        </div>

        {/* XP pill */}
        <div
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium"
          style={{ backgroundColor: 'var(--xp-bg)', color: 'var(--primary)' }}
        >
          <Lightning size={16} weight="fill" />
          <span>+{xp.toLocaleString()} XP</span>
        </div>

        {/* User menu */}
        <div className="relative">
          <button
            onClick={() => setMenuOpen(o => !o)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all"
            style={{ color: 'var(--text)' }}
            aria-label="User menu"
          >
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{ backgroundColor: 'var(--primary-soft)', color: 'var(--primary)' }}
            >
              <User size={16} weight="fill" />
            </div>
            <span className="font-medium">{userDisplayName}</span>
            <CaretDown size={14} />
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

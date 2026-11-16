'use client'

import { useState } from 'react'
import { logout } from '@/app/actions/auth'
import { Fire, Lightning, User, SignOut, CaretDown } from '@phosphor-icons/react'

interface TopBarProps {
  userDisplayName?: string
  streak?: number
  xp?: number
  breadcrumb?: string
}

export function TopBar({ userDisplayName = 'User', streak = 0, xp = 0, breadcrumb }: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header
      className="fixed top-0 right-0 left-64 h-16 flex items-center justify-between px-6 z-20"
      style={{ backgroundColor: 'var(--surface)', borderBottom: '1px solid var(--border)' }}
    >
      {/* Breadcrumb */}
      <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
        {breadcrumb ?? 'Dashboard'}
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
                  className="w-full flex items-center gap-2 px-4 py-2 text-sm text-left transition-colors hover:bg-black/5"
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

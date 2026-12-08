import { describe, it, expect, vi } from 'vitest'
import { formatDatabaseError } from '@/lib/supabase/db-error'

describe('formatDatabaseError', () => {
  it('detects missing PostgREST schema cache table (PGRST205) and points to migration', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const msg = formatDatabaseError('quiz/generate', 'Failed to save quiz to database.', {
      code: 'PGRST205',
      message: "Could not find the table 'public.quizzes' in the schema cache",
    })
    expect(msg).toContain('Failed to save quiz to database.')
    expect(msg).toContain('007_complete_app_tables.sql')
    spy.mockRestore()
  })

  it('includes raw Postgres message for non-missing-table errors', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const msg = formatDatabaseError('notes/POST', 'Failed to save note.', {
      code: '23503',
      message: 'violates foreign key constraint',
    })
    expect(msg).toBe('Failed to save note. (violates foreign key constraint)')
    spy.mockRestore()
  })

  it('returns fallback message when error is null', () => {
    expect(formatDatabaseError('test', 'Fallback error.', null)).toBe('Fallback error.')
  })
})

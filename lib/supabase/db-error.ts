export interface PostgrestErrorLike {
  code?: string
  message?: string
  details?: string
}

/**
 * Logs a Supabase/PostgREST error server-side and returns a clear user-facing message.
 */
export function formatDatabaseError(
  context: string,
  fallbackMessage: string,
  error: PostgrestErrorLike | null | undefined
): string {
  if (!error) return fallbackMessage

  console.error(`[DB Error] ${context}:`, {
    code: error.code,
    message: error.message,
    details: error.details,
  })

  const msg = error.message || ''
  if (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    msg.includes('schema cache') ||
    msg.includes('does not exist')
  ) {
    return `${fallbackMessage} Required database tables are missing in Supabase — run supabase/migrations/007_complete_app_tables.sql in the Supabase SQL Editor.`
  }

  return msg ? `${fallbackMessage} (${msg})` : fallbackMessage
}

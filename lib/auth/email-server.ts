import { resolveMx } from 'node:dns/promises'
import {
  isBlockedEmailDomain,
  isValidEmailSyntax,
  normalizeEmail,
} from './email'

export interface EmailDomainVerificationResult {
  valid: boolean
  email: string
  error?: string
}

export type MxResolver = (
  domain: string
) => Promise<Array<{ exchange: string; priority: number }>>

const DNS_LOOKUP_TIMEOUT_MS = 3500

async function resolveMxWithTimeout(
  domain: string,
  resolver: MxResolver
): Promise<Array<{ exchange: string; priority: number }>> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      resolver(domain),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(
          () =>
            reject(
              Object.assign(new Error('DNS lookup timed out'), {
                code: 'ETIMEOUT',
              })
            ),
          DNS_LOOKUP_TIMEOUT_MS
        )
      }),
    ])
  } finally {
    if (timeoutId) clearTimeout(timeoutId)
  }
}

/**
 * Server-only: validates normalized email syntax, blocks disposable/fake domains,
 * and verifies via DNS MX records that the domain accepts mail.
 */
export async function verifyEmailDomain(
  rawEmail: string,
  resolver: MxResolver = resolveMx
): Promise<EmailDomainVerificationResult> {
  const email = normalizeEmail(rawEmail)

  if (!isValidEmailSyntax(email)) {
    return {
      valid: false,
      email,
      error: 'Please enter a valid email address.',
    }
  }

  const domain = email.split('@')[1] ?? ''
  if (isBlockedEmailDomain(domain)) {
    return {
      valid: false,
      email,
      error: 'Please use a real, permanent email address.',
    }
  }

  try {
    const mxRecords = await resolveMxWithTimeout(domain, resolver)
    const hasActiveMx =
      Array.isArray(mxRecords) &&
      mxRecords.some(
        (record) =>
          typeof record?.exchange === 'string' &&
          record.exchange.trim() !== '' &&
          record.exchange.trim() !== '.'
      )

    if (!hasActiveMx) {
      return {
        valid: false,
        email,
        error: 'This email domain cannot receive emails. Please check for typos.',
      }
    }

    return { valid: true, email }
  } catch (err) {
    const code = (err as { code?: string } | null)?.code
    console.warn('[AUTH_EMAIL_DOMAIN_CHECK_FAILED]', { domain, code })
    return {
      valid: false,
      email,
      error: 'Could not verify email domain. Please enter a valid email address.',
    }
  }
}

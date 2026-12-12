export const DISPOSABLE_OR_FAKE_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  'guerrillamail.com',
  'guerrillamailblock.com',
  'sharklasers.com',
  '10minutemail.com',
  '10minutemail.net',
  'yopmail.com',
  'yopmail.fr',
  'yopmail.net',
  'trashmail.com',
  'trashmail.net',
  'fakeinbox.com',
  'throwawaymail.com',
  'getnada.com',
  'dispostable.com',
  'maildrop.cc',
  'mailnesia.com',
  'mintemail.com',
  'mytemp.email',
  'mohmal.com',
  'tempail.com',
  'burnermail.io',
  'emailondeck.com',
  'moakt.com',
  'tempr.email',
  'discard.email',
  'test.com',
  'fake.com',
  'asdf.com',
  'invalid.com',
  'example.com',
  'example.org',
  'example.net',
  'example.edu',
  'localhost',
])

const EMAIL_LOCAL_REGEX =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/
const EMAIL_DOMAIN_REGEX =
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/

export function normalizeEmail(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw.trim().toLowerCase()
}

export function isValidEmailSyntax(rawEmail: string): boolean {
  const email = normalizeEmail(rawEmail)
  if (!email || email.length > 254) return false

  const atIndex = email.indexOf('@')
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) return false

  const localPart = email.slice(0, atIndex)
  const domainPart = email.slice(atIndex + 1)

  if (localPart.length < 1 || localPart.length > 64) return false
  if (domainPart.length < 3 || domainPart.length > 253) return false

  return EMAIL_LOCAL_REGEX.test(localPart) && EMAIL_DOMAIN_REGEX.test(domainPart)
}

export function isBlockedEmailDomain(domain: string): boolean {
  const normalizedDomain = domain.trim().toLowerCase()
  if (!normalizedDomain) return true
  if (DISPOSABLE_OR_FAKE_DOMAINS.has(normalizedDomain)) return true

  for (const blocked of DISPOSABLE_OR_FAKE_DOMAINS) {
    if (normalizedDomain.endsWith(`.${blocked}`)) {
      return true
    }
  }

  return false
}

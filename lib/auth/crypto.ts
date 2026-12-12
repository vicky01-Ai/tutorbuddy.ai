import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from 'node:crypto'

export type OtpPurpose = 'signup' | 'password_reset'

function getServerSecret(): string {
  const secret =
    process.env.OTP_HMAC_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!secret) {
    throw new Error('Missing server secret for OTP hashing/encryption.')
  }
  return secret
}

function getAesKey(): Buffer {
  return createHash('sha256')
    .update(`tutorbuddy-pending-signup:${getServerSecret()}`)
    .digest()
}

export function generateNumericOtp(digits = 6): string {
  const min = 10 ** (digits - 1)
  const max = 10 ** digits
  return String(randomInt(min, max))
}

/**
 * Generates a salted HMAC-SHA256 digest bound to the exact normalized email and purpose.
 */
export function hashOtp(
  otp: string,
  normalizedEmail: string,
  purpose: OtpPurpose,
  salt = randomBytes(16).toString('hex')
): string {
  const hmac = createHmac('sha256', getServerSecret())
    .update(`${purpose}:${normalizedEmail}:${salt}:${otp}`)
    .digest('hex')
  return `${salt}:${hmac}`
}

export function verifyOtpHash(
  otp: string,
  normalizedEmail: string,
  purpose: OtpPurpose,
  storedHash: string
): boolean {
  const parts = storedHash.split(':')
  if (parts.length !== 2) return false
  const [salt, expectedHex] = parts
  if (!salt || !expectedHex) return false

  const computed = hashOtp(otp, normalizedEmail, purpose, salt)
  const computedHex = computed.split(':')[1] ?? ''

  const expectedBuf = Buffer.from(expectedHex, 'hex')
  const computedBuf = Buffer.from(computedHex, 'hex')

  if (expectedBuf.length === 0 || expectedBuf.length !== computedBuf.length) {
    return false
  }
  return timingSafeEqual(expectedBuf, computedBuf)
}

export function generateResetToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashResetToken(token: string, normalizedEmail: string): string {
  return createHmac('sha256', getServerSecret())
    .update(`reset-proof:${normalizedEmail}:${token}`)
    .digest('hex')
}

export function verifyResetTokenHash(
  token: string,
  normalizedEmail: string,
  storedHash: string
): boolean {
  if (!token || !storedHash) return false
  const computed = hashResetToken(token, normalizedEmail)
  const expectedBuf = Buffer.from(storedHash, 'hex')
  const computedBuf = Buffer.from(computed, 'hex')
  if (expectedBuf.length === 0 || expectedBuf.length !== computedBuf.length) {
    return false
  }
  return timingSafeEqual(expectedBuf, computedBuf)
}

/**
 * Encrypts temporary pending-signup password with AES-256-GCM so plaintext
 * passwords are never stored in the database before OTP confirmation.
 */
export function encryptTemporaryPassword(plaintext: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', getAesKey(), iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`
}

export function decryptTemporaryPassword(ciphertext: string): string {
  const parts = ciphertext.split(':')
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted password payload')
  }
  const [ivHex, tagHex, dataHex] = parts
  const decipher = createDecipheriv(
    'aes-256-gcm',
    getAesKey(),
    Buffer.from(ivHex, 'hex')
  )
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ])
  return decrypted.toString('utf8')
}

export function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false
  }
  return timingSafeEqual(bufA, bufB)
}

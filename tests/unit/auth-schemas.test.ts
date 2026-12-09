import { describe, it, expect } from 'vitest'
import {
  loginSchema,
  signupSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
} from '@/lib/schemas/auth'

describe('loginSchema', () => {
  it('accepts valid login data', () => {
    const result = loginSchema.safeParse({ email: 'test@example.com', password: 'Password123' })
    expect(result.success).toBe(true)
  })

  it('rejects invalid email', () => {
    const result = loginSchema.safeParse({ email: 'not-an-email', password: 'Password123' })
    expect(result.success).toBe(false)
  })

  it('rejects short password', () => {
    const result = loginSchema.safeParse({ email: 'test@example.com', password: 'short' })
    expect(result.success).toBe(false)
  })
})

describe('signupSchema', () => {
  it('accepts valid signup data', () => {
    const result = signupSchema.safeParse({
      displayName: 'Test User',
      email: 'test@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    })
    expect(result.success).toBe(true)
  })

  it('rejects mismatched passwords', () => {
    const result = signupSchema.safeParse({
      displayName: 'Test User',
      email: 'test@example.com',
      password: 'Password123',
      confirmPassword: 'Different123',
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toBe('Passwords do not match')
  })

  it('rejects password without uppercase', () => {
    const result = signupSchema.safeParse({
      displayName: 'Test User',
      email: 'test@example.com',
      password: 'password123',
      confirmPassword: 'password123',
    })
    expect(result.success).toBe(false)
  })

  it('rejects short display name', () => {
    const result = signupSchema.safeParse({
      displayName: 'A',
      email: 'test@example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    })
    expect(result.success).toBe(false)
  })
})

describe('forgotPasswordSchema', () => {
  it('accepts valid email', () => {
    const result = forgotPasswordSchema.safeParse({ email: 'user@example.com' })
    expect(result.success).toBe(true)
  })

  it('rejects invalid email', () => {
    const result = forgotPasswordSchema.safeParse({ email: 'invalid' })
    expect(result.success).toBe(false)
  })
})

describe('verifyOtpSchema', () => {
  it('accepts 6-digit, 8-digit, and up to 10-digit OTP strings with leading zeros', () => {
    expect(
      verifyOtpSchema.safeParse({ email: 'user@example.com', token: '012345' }).success
    ).toBe(true)
    expect(
      verifyOtpSchema.safeParse({ email: 'user@example.com', token: ' 00987654 ' }).success
    ).toBe(true)
    expect(
      verifyOtpSchema.safeParse({ email: 'user@example.com', token: '1234567890' }).success
    ).toBe(true)
  })

  it('rejects empty, <6-digit, non-digit, or >10-digit tokens', () => {
    expect(
      verifyOtpSchema.safeParse({ email: 'user@example.com', token: '' }).success
    ).toBe(false)
    expect(
      verifyOtpSchema.safeParse({ email: 'user@example.com', token: '12345' }).success
    ).toBe(false)
    expect(
      verifyOtpSchema.safeParse({ email: 'user@example.com', token: '12ab56' }).success
    ).toBe(false)
    expect(
      verifyOtpSchema.safeParse({ email: 'user@example.com', token: '12345678901' }).success
    ).toBe(false)
  })
})

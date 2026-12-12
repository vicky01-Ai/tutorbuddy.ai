import { describe, it, expect } from 'vitest'
import {
  loginSchema,
  signupSchema,
  forgotPasswordSchema,
  verifyOtpSchema,
  resetPasswordSchema,
} from '@/lib/schemas/auth'

describe('loginSchema', () => {
  it('accepts valid login data and normalizes email to trimmed lowercase', () => {
    const result = loginSchema.safeParse({
      email: '  Test.User@Example.COM  ',
      password: 'Password123',
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.email).toBe('test.user@example.com')
    }
  })

  it('rejects invalid email syntax', () => {
    expect(
      loginSchema.safeParse({ email: 'not-an-email', password: 'Password123' }).success
    ).toBe(false)
    expect(
      loginSchema.safeParse({ email: 'user@localhost', password: 'Password123' }).success
    ).toBe(false)
    expect(
      loginSchema.safeParse({ email: 'user..name@gmail.com', password: 'Password123' }).success
    ).toBe(false)
    expect(
      loginSchema.safeParse({ email: 'user@domain.123', password: 'Password123' }).success
    ).toBe(false)
  })

  it('rejects short password', () => {
    const result = loginSchema.safeParse({
      email: 'test@example.com',
      password: 'short',
    })
    expect(result.success).toBe(false)
  })
})

describe('signupSchema', () => {
  it('accepts valid signup data and normalizes email', () => {
    const result = signupSchema.safeParse({
      displayName: '  Test User  ',
      email: '  Test@Gmail.COM ',
      password: 'Password123',
      confirmPassword: 'Password123',
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.email).toBe('test@gmail.com')
      expect(result.data.displayName).toBe('Test User')
    }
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

  it('rejects password without uppercase, lowercase, or number', () => {
    expect(
      signupSchema.safeParse({
        displayName: 'Test User',
        email: 'test@example.com',
        password: 'password123',
        confirmPassword: 'password123',
      }).success
    ).toBe(false)

    expect(
      signupSchema.safeParse({
        displayName: 'Test User',
        email: 'test@example.com',
        password: 'PASSWORD123',
        confirmPassword: 'PASSWORD123',
      }).success
    ).toBe(false)

    expect(
      signupSchema.safeParse({
        displayName: 'Test User',
        email: 'test@example.com',
        password: 'PasswordOnly',
        confirmPassword: 'PasswordOnly',
      }).success
    ).toBe(false)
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
  it('accepts valid email and normalizes case', () => {
    const result = forgotPasswordSchema.safeParse({ email: ' User@Gmail.com ' })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.email).toBe('user@gmail.com')
    }
  })

  it('rejects invalid email', () => {
    const result = forgotPasswordSchema.safeParse({ email: 'invalid' })
    expect(result.success).toBe(false)
  })
})

describe('verifyOtpSchema', () => {
  it('accepts 6-digit, 8-digit, and up to 10-digit OTP strings with leading zeros and normalizes email', () => {
    const parsed = verifyOtpSchema.safeParse({
      email: ' User@Example.com ',
      token: '012345',
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.email).toBe('user@example.com')
    }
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

describe('resetPasswordSchema', () => {
  it('validates normalized email, resetToken, strong password, and confirmation', () => {
    const result = resetPasswordSchema.safeParse({
      email: ' Test@Gmail.com ',
      resetToken: 'a'.repeat(32),
      password: 'NewPassword123',
      confirmPassword: 'NewPassword123',
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.email).toBe('test@gmail.com')
    }

    expect(
      resetPasswordSchema.safeParse({
        email: 'test@gmail.com',
        resetToken: 'short',
        password: 'NewPassword123',
        confirmPassword: 'NewPassword123',
      }).success
    ).toBe(false)
  })
})

import { z } from 'zod'
import { isValidEmailSyntax, normalizeEmail } from '@/lib/auth/email'

export const normalizedEmailSchema = z.preprocess(
  (val) => (typeof val === 'string' ? normalizeEmail(val) : val),
  z
    .string({ error: 'Please enter a valid email address' })
    .min(1, 'Please enter a valid email address')
    .email('Please enter a valid email address')
    .refine((val) => isValidEmailSyntax(val), {
      message: 'Please enter a valid email address',
    })
)

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')

export const loginSchema = z.object({
  email: normalizedEmailSchema,
  password: z.string().min(8, 'Password must be at least 8 characters'),
  rememberMe: z.boolean().optional().default(false),
})

export const signupSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(2, 'Display name must be at least 2 characters')
      .max(50, 'Display name must be at most 50 characters'),
    email: normalizedEmailSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

export const forgotPasswordSchema = z.object({
  email: normalizedEmailSchema,
})

export const otpPurposeSchema = z.enum(['signup', 'password_reset'])

export const verifyOtpSchema = z.object({
  email: normalizedEmailSchema,
  token: z
    .string()
    .trim()
    .regex(/^\d{6,10}$/, 'Verification code must be 6 to 10 digits'),
  purpose: otpPurposeSchema.optional().default('signup'),
})

export const resendOtpSchema = z.object({
  email: normalizedEmailSchema,
  purpose: otpPurposeSchema.optional().default('signup'),
})

export const resetPasswordSchema = z
  .object({
    email: normalizedEmailSchema,
    resetToken: z.string().min(16, 'Invalid reset verification token'),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

export type LoginInput = z.infer<typeof loginSchema>
export type SignupInput = z.infer<typeof signupSchema>
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>
export type ResendOtpInput = z.infer<typeof resendOtpSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>

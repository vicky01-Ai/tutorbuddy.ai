import nodemailer from 'nodemailer'
import type { OtpPurpose } from './crypto'

export interface SendOtpEmailParams {
  to: string
  otp: string
  purpose: OtpPurpose
  expiresMinutes: number
}

function buildOtpEmailContent({
  otp,
  purpose,
  expiresMinutes,
}: Omit<SendOtpEmailParams, 'to'>) {
  const isReset = purpose === 'password_reset'
  const subject = isReset
    ? 'TutorBuddy AI — Password Reset Verification Code'
    : 'TutorBuddy AI — Verify Your Email Address'
  const title = isReset ? 'Reset your password' : 'Verify your email'
  const intro = isReset
    ? 'Use the verification code below to reset your TutorBuddy AI password:'
    : 'Use the verification code below to finish creating your TutorBuddy AI account:'

  const text = `${title}\n\n${intro}\n\n${otp}\n\nThis code expires in ${expiresMinutes} minutes. If you did not request this, you can safely ignore this email.`

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px;">
      <h2 style="margin: 0 0 12px; color: #08101B; font-size: 20px;">${title}</h2>
      <p style="margin: 0 0 20px; color: #515A6B; font-size: 14px; line-height: 1.5;">${intro}</p>
      <div style="background: #F0F4FF; border: 1px solid #D6E8FF; border-radius: 10px; padding: 16px; text-align: center; margin-bottom: 20px;">
        <span style="font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #2366F2; font-family: monospace;">${otp}</span>
      </div>
      <p style="margin: 0 0 8px; color: #515A6B; font-size: 13px;">This code expires in <strong>${expiresMinutes} minutes</strong> and locks after 5 failed attempts.</p>
      <p style="margin: 0; color: #8A94A6; font-size: 12px;">If you didn't request this, you can safely ignore this email.</p>
    </div>
  `

  return { subject, text, html }
}

/**
 * Sends an OTP email using Resend API (RESEND_API_KEY) or SMTP (SMTP_HOST/USER/PASS).
 */
export async function sendOtpEmail(params: SendOtpEmailParams): Promise<void> {
  const { subject, text, html } = buildOtpEmailContent(params)
  const fromAddress =
    process.env.EMAIL_FROM ||
    process.env.SMTP_FROM ||
    process.env.SMTP_USER ||
    'TutorBuddy AI <onboarding@resend.dev>'

  const resendApiKey = process.env.RESEND_API_KEY?.trim()
  if (resendApiKey) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [params.to],
        subject,
        text,
        html,
      }),
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown Resend error')
      throw new Error(`Resend email delivery failed (${response.status}): ${errorText}`)
    }
    return
  }

  const smtpHost = process.env.SMTP_HOST?.trim()
  const smtpUser = process.env.SMTP_USER?.trim()
  const smtpPass = process.env.SMTP_PASS?.trim()
  const smtpPort = Number.parseInt(process.env.SMTP_PORT || '587', 10)

  if (smtpHost && smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number.isFinite(smtpPort) ? smtpPort : 587,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    })

    await transporter.sendMail({
      from: fromAddress,
      to: params.to,
      subject,
      text,
      html,
    })
    return
  }

  throw new Error(
    'Email delivery is not configured. Set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS in .env.local.'
  )
}

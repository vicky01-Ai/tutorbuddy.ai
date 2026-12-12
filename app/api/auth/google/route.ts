import { createHash, randomBytes } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'

const OAUTH_COOKIE_MAX_AGE = 600 // 10 minutes

function getOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host')
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https'
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`
  }
  return request.nextUrl.origin
}

function sanitizeNextPath(rawNext: string | null): string {
  if (!rawNext) return '/dashboard'
  if (rawNext.startsWith('/') && !rawNext.startsWith('//')) {
    return rawNext
  }
  return '/dashboard'
}

export async function GET(request: NextRequest) {
  const origin = getOrigin(request)
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()

  if (!clientId || !clientSecret) {
    const loginUrl = new URL('/login', origin)
    loginUrl.searchParams.set(
      'error',
      'Google Sign-In is not configured yet. Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.'
    )
    return NextResponse.redirect(loginUrl)
  }

  const state = randomBytes(32).toString('hex')
  const codeVerifier = randomBytes(32).toString('base64url')
  const codeChallenge = createHash('sha256')
    .update(codeVerifier)
    .digest('base64url')

  const nextPath = sanitizeNextPath(request.nextUrl.searchParams.get('next'))
  const redirectUri = `${origin}/api/auth/google/callback`

  const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  googleAuthUrl.searchParams.set('client_id', clientId)
  googleAuthUrl.searchParams.set('redirect_uri', redirectUri)
  googleAuthUrl.searchParams.set('response_type', 'code')
  googleAuthUrl.searchParams.set('scope', 'openid email profile')
  googleAuthUrl.searchParams.set('state', state)
  googleAuthUrl.searchParams.set('code_challenge', codeChallenge)
  googleAuthUrl.searchParams.set('code_challenge_method', 'S256')
  googleAuthUrl.searchParams.set('access_type', 'online')
  googleAuthUrl.searchParams.set('prompt', 'select_account')

  const isProd = process.env.NODE_ENV === 'production'
  const cookieOpts = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isProd,
    path: '/',
    maxAge: OAUTH_COOKIE_MAX_AGE,
  }

  const response = NextResponse.redirect(googleAuthUrl)
  response.cookies.set('tb_oauth_state', state, cookieOpts)
  response.cookies.set('tb_oauth_verifier', codeVerifier, cookieOpts)
  response.cookies.set('tb_oauth_next', nextPath, cookieOpts)

  return response
}

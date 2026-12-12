import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { constantTimeStringEqual } from '@/lib/auth/crypto'
import { isValidEmailSyntax, normalizeEmail } from '@/lib/auth/email'
import { deletePendingSignup, findAuthUserByEmail } from '@/lib/auth/otp'

interface GoogleTokenResponse {
  access_token?: string
  id_token?: string
  error?: string
  error_description?: string
}

interface GoogleUserInfo {
  sub?: string
  email?: string
  email_verified?: boolean
  name?: string
  picture?: string
}

function getOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host')
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https'
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`
  }
  return request.nextUrl.origin
}

function clearOAuthCookies(response: NextResponse) {
  response.cookies.delete('tb_oauth_state')
  response.cookies.delete('tb_oauth_verifier')
  response.cookies.delete('tb_oauth_next')
}

function redirectWithError(origin: string, message: string): NextResponse {
  const loginUrl = new URL('/login', origin)
  loginUrl.searchParams.set('error', message)
  const response = NextResponse.redirect(loginUrl)
  clearOAuthCookies(response)
  return response
}

export async function GET(request: NextRequest) {
  const origin = getOrigin(request)
  const searchParams = request.nextUrl.searchParams

  const oauthError = searchParams.get('error')
  if (oauthError) {
    return redirectWithError(
      origin,
      'Google sign-in was cancelled or denied. Please try again.'
    )
  }

  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const storedState = request.cookies.get('tb_oauth_state')?.value
  const codeVerifier = request.cookies.get('tb_oauth_verifier')?.value
  const rawNext = request.cookies.get('tb_oauth_next')?.value
  const nextPath =
    rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//')
      ? rawNext
      : '/dashboard'

  if (
    !code ||
    !state ||
    !storedState ||
    !codeVerifier ||
    !constantTimeStringEqual(state, storedState)
  ) {
    return redirectWithError(
      origin,
      'Invalid or expired Google sign-in session. Please try again.'
    )
  }

  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()
  if (!clientId || !clientSecret) {
    return redirectWithError(
      origin,
      'Google Sign-In is not configured on the server.'
    )
  }

  const redirectUri = `${origin}/api/auth/google/callback`

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }),
    })

    const tokenData = (await tokenRes.json()) as GoogleTokenResponse
    if (!tokenRes.ok || !tokenData.access_token) {
      console.error('[GOOGLE_OAUTH_TOKEN_ERROR]', tokenData.error)
      return redirectWithError(
        origin,
        'Could not complete Google authentication. Please try again.'
      )
    }

    const userInfoRes = await fetch(
      'https://openidconnect.googleapis.com/v1/userinfo',
      {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
        },
      }
    )

    if (!userInfoRes.ok) {
      return redirectWithError(
        origin,
        'Could not retrieve your Google account profile. Please try again.'
      )
    }

    const userInfo = (await userInfoRes.json()) as GoogleUserInfo
    const email = normalizeEmail(userInfo.email)

    if (!email || !isValidEmailSyntax(email) || userInfo.email_verified !== true) {
      return redirectWithError(
        origin,
        'Your Google account does not have a verified email address.'
      )
    }

    const admin = createAdminClient()
    const existingUser = await findAuthUserByEmail(email)

    if (!existingUser) {
      const displayName =
        userInfo.name?.trim().slice(0, 50) || email.split('@')[0] || 'Student'

      const { error: createErr } = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: {
          display_name: displayName,
          avatar_url: userInfo.picture ?? null,
          google_sub: userInfo.sub ?? null,
          auth_providers: ['google'],
        },
      })

      if (createErr) {
        console.error('[GOOGLE_OAUTH_CREATE_USER_ERROR]', createErr)
        return redirectWithError(
          origin,
          'Could not create your account with Google. Please try again.'
        )
      }
    } else {
      // Account linking: link Google identity cleanly to the existing case-insensitive account
      const existingMeta =
        (existingUser.raw_user_meta_data as Record<string, unknown> | null) ?? {}
      const existingProviders = Array.isArray(existingMeta.auth_providers)
        ? (existingMeta.auth_providers as string[])
        : ['email']
      const mergedProviders = Array.from(new Set([...existingProviders, 'google']))

      await admin.auth.admin.updateUserById(existingUser.id, {
        email_confirm: true,
        user_metadata: {
          ...existingMeta,
          display_name:
            existingMeta.display_name ||
            userInfo.name?.trim().slice(0, 50) ||
            email.split('@')[0],
          avatar_url: existingMeta.avatar_url || userInfo.picture || null,
          google_sub: userInfo.sub ?? existingMeta.google_sub ?? null,
          auth_providers: mergedProviders,
        },
      })
    }

    // Remove any stale pending signup for this normalized email
    await deletePendingSignup(email)

    // Mint a one-time Supabase session via generateLink + verifyOtp (sets SSR HTTP-only cookies)
    const { data: linkData, error: linkError } =
      await admin.auth.admin.generateLink({
        type: 'magiclink',
        email,
      })

    const hashedToken = linkData?.properties?.hashed_token
    if (linkError || !hashedToken) {
      console.error('[GOOGLE_OAUTH_GENERATE_LINK_ERROR]', linkError)
      return redirectWithError(
        origin,
        'Could not establish a session after Google login. Please try again.'
      )
    }

    const supabase = await createClient()
    const { error: sessionError } = await supabase.auth.verifyOtp({
      token_hash: hashedToken,
      type: 'magiclink',
    })

    if (sessionError) {
      console.error('[GOOGLE_OAUTH_SESSION_ERROR]', sessionError)
      return redirectWithError(
        origin,
        'Could not complete Google sign-in session. Please try again.'
      )
    }

    const successResponse = NextResponse.redirect(new URL(nextPath, origin))
    clearOAuthCookies(successResponse)
    return successResponse
  } catch (err) {
    console.error('[GOOGLE_OAUTH_CALLBACK_EXCEPTION]', err)
    return redirectWithError(
      origin,
      'An unexpected error occurred during Google sign-in. Please try again.'
    )
  }
}

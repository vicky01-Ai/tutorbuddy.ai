import type { NextConfig } from 'next'

const extraAllowedOrigins = (process.env.ALLOWED_ACTION_ORIGINS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean)

const sharedTunnelOrigins = [
  'localhost:3000',
  '127.0.0.1:3000',
  '**.devtunnels.ms',
  '**.ngrok-free.app',
  '**.ngrok-free.dev',
  '**.ngrok.io',
  '**.trycloudflare.com',
  '**.loca.lt',
  ...extraAllowedOrigins,
]

const nextConfig: NextConfig = {
  serverExternalPackages: ['unpdf', 'pdfjs-dist', 'nodemailer'],
  allowedDevOrigins: [
    'localhost',
    '127.0.0.1',
    '*.devtunnels.ms',
    '**.devtunnels.ms',
    '*.ngrok-free.app',
    '*.ngrok-free.dev',
    '*.trycloudflare.com',
    ...extraAllowedOrigins,
  ],
  experimental: {
    serverActions: {
      bodySizeLimit: '25mb',
      allowedOrigins: sharedTunnelOrigins,
    },
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(self), geolocation=()',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-eval' 'unsafe-inline'",
              "worker-src 'self' blob:",
              "child-src 'self' blob:",
              "object-src 'none'",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: blob: https:",
              "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
              "frame-ancestors 'none'",
            ].join('; '),
          },
        ],
      },
    ]
  },
}

export default nextConfig

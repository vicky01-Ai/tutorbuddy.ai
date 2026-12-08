import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { z } from 'zod'

const fileQuerySchema = z.object({
  id: z.string().uuid(),
})

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const docId = searchParams.get('id')

    const parsed = fileQuerySchema.safeParse({ id: docId })
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid document ID.' }, { status: 400 })
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    // 1. Fetch document record to verify ownership
    const { data: doc, error: fetchError } = await supabase
      .from('documents')
      .select('id, name, storage_path, type, user_id')
      .eq('id', parsed.data.id)
      .eq('user_id', user.id)
      .single()

    if (fetchError || !doc || !doc.storage_path) {
      return NextResponse.json({ error: 'Document not found or access denied.' }, { status: 404 })
    }

    let buffer: Buffer | null = null
    let lastStorageError = ''

    // 2a. Try signed URL download first (avoids SSR cookie/storage RLS quirks)
    try {
      const { data: signedData, error: signError } = await supabase.storage
        .from('documents')
        .createSignedUrl(doc.storage_path, 300)

      if (signError) {
        lastStorageError = signError.message
        console.warn('[api/documents/file] createSignedUrl error:', signError.message)
      } else if (signedData?.signedUrl) {
        const fileRes = await fetch(signedData.signedUrl, { cache: 'no-store' })
        if (fileRes.ok) {
          const ab = await fileRes.arrayBuffer()
          if (ab.byteLength > 0) {
            buffer = Buffer.from(ab)
          } else {
            lastStorageError = 'Stored file is 0 bytes (please re-upload this document).'
          }
        } else {
          lastStorageError = `Storage signed URL returned HTTP ${fileRes.status}`
          console.warn('[api/documents/file] Signed URL HTTP error:', fileRes.status)
        }
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Signed URL fetch error'
      lastStorageError = msg
      console.warn('[api/documents/file] Signed URL fetch error:', msg)
    }

    // 2b. Fallback to direct storage download
    if (!buffer) {
      try {
        const { data: fileBlob, error: downloadError } = await supabase.storage
          .from('documents')
          .download(doc.storage_path)

        if (downloadError) {
          lastStorageError = downloadError.message || lastStorageError
          console.warn('[api/documents/file] Storage download error:', downloadError.message)
        } else if (fileBlob && fileBlob.size > 0) {
          const ab = await fileBlob.arrayBuffer()
          if (ab.byteLength > 0) {
            buffer = Buffer.from(ab)
          }
        } else if (fileBlob && fileBlob.size === 0) {
          lastStorageError = 'Stored file is 0 bytes (please re-upload this document).'
        }
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Storage download error'
        lastStorageError = msg
        console.warn('[api/documents/file] Storage download error:', msg)
      }
    }

    if (!buffer || buffer.length === 0) {
      return NextResponse.json(
        {
          error: lastStorageError
            ? `Unable to load original file from storage (${lastStorageError}). Please re-upload this document or switch to Study Text mode.`
            : 'Original file is missing or empty in storage. Please re-upload this document or switch to Study Text mode.',
        },
        { status: 404 }
      )
    }

    const contentType =
      doc.type === 'pdf'
        ? 'application/pdf'
        : doc.type === 'txt'
          ? 'text/plain; charset=utf-8'
          : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${encodeURIComponent(doc.name)}"`,
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Pragma': 'no-cache',
        'Expires': '0',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

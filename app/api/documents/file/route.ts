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

    // 2a. Try signed URL download first (avoids SSR cookie/storage RLS session quirks)
    try {
      const { data: signedData } = await supabase.storage
        .from('documents')
        .createSignedUrl(doc.storage_path, 300)

      if (signedData?.signedUrl) {
        const fileRes = await fetch(signedData.signedUrl)
        if (fileRes.ok) {
          const ab = await fileRes.arrayBuffer()
          if (ab.byteLength > 0) {
            buffer = Buffer.from(ab)
          }
        }
      }
    } catch (e) {
      console.warn('[api/documents/file] Signed URL fetch error:', e)
    }

    // 2b. Fallback to direct storage download
    if (!buffer) {
      try {
        const { data: fileBlob, error: downloadError } = await supabase.storage
          .from('documents')
          .download(doc.storage_path)

        if (!downloadError && fileBlob && fileBlob.size > 0) {
          const ab = await fileBlob.arrayBuffer()
          if (ab.byteLength > 0) {
            buffer = Buffer.from(ab)
          }
        }
      } catch (e) {
        console.warn('[api/documents/file] Storage download error:', e)
      }
    }

    if (!buffer || buffer.length === 0) {
      return NextResponse.json(
        {
          error:
            'Original PDF file is not available in storage. Please switch to Study Text mode to view the complete text.',
        },
        { status: 404 }
      )
    }

    const contentType =
      doc.type === 'pdf'
        ? 'application/pdf'
        : doc.type === 'txt'
          ? 'text/plain; charset=utf-8'
          : 'application/octet-stream'

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `inline; filename="${encodeURIComponent(doc.name)}"`,
        'Content-Length': buffer.length.toString(),
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

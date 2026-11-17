import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { validateDocumentFile } from '@/lib/security/file-validation'
import { parseDocument } from '@/lib/parsers/document-parser'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 })
    }

    const formData = await request.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'No file provided.' }, { status: 400 })
    }

    // 1. Read arrayBuffer into Buffer
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    // 2. Validate file (Size, Extension, MIME, Magic Bytes, Security)
    const validation = validateDocumentFile(
      file.name,
      file.size,
      file.type,
      buffer,
      user.id
    )

    if (!validation.valid || !validation.docType || !validation.storagePath || !validation.sanitizedName) {
      return NextResponse.json({ error: validation.error || 'Invalid file.' }, { status: 400 })
    }

    // 3. Server-side parse document
    const parseResult = await parseDocument(buffer, validation.docType)
    if (!parseResult.success) {
      return NextResponse.json(
        { error: parseResult.error || 'Failed to parse document text.' },
        { status: 400 }
      )
    }

    // 4. Upload to Supabase Storage bucket 'documents' with explicit MIME type
    const mimeTypes: Record<string, string> = {
      pdf: 'application/pdf',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      txt: 'text/plain; charset=utf-8',
    }
    const targetContentType = file.type || mimeTypes[validation.docType] || 'application/octet-stream'

    const { error: storageError } = await supabase.storage
      .from('documents')
      .upload(validation.storagePath, buffer, {
        contentType: targetContentType,
        upsert: false,
      })

    if (storageError) {
      return NextResponse.json(
        { error: 'Failed to upload document to storage: ' + storageError.message },
        { status: 500 }
      )
    }

    // 5. Insert record into public.documents
    const { data: docData, error: docError } = await supabase
      .from('documents')
      .insert({
        user_id: user.id,
        name: validation.sanitizedName,
        type: validation.docType,
        size: file.size,
        storage_path: validation.storagePath,
        page_count: parseResult.pageCount,
        studied_pages: [],
      })
      .select()
      .single()

    if (docError || !docData) {
      // Clean up storage file if db insertion failed
      await supabase.storage.from('documents').remove([validation.storagePath])
      return NextResponse.json(
        { error: 'Failed to save document record: ' + docError?.message },
        { status: 500 }
      )
    }

    // 6. Insert parsed pages into public.document_pages
    const pagesPayload = parseResult.pages.map(page => ({
      document_id: docData.id,
      user_id: user.id,
      page_number: page.pageNumber,
      content: page.content,
    }))

    const { error: pagesError } = await supabase
      .from('document_pages')
      .insert(pagesPayload)

    if (pagesError) {
      // Clean up document and storage on failure
      await supabase.from('documents').delete().eq('id', docData.id)
      await supabase.storage.from('documents').remove([validation.storagePath])
      return NextResponse.json(
        { error: 'Failed to save parsed document pages: ' + pagesError.message },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      document: docData,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

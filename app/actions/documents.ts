'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { renameDocumentSchema, deleteDocumentSchema } from '@/lib/schemas/document'

export interface DocumentRow {
  id: string
  user_id: string
  name: string
  type: 'pdf' | 'docx' | 'txt'
  size: number
  storage_path: string
  page_count: number
  studied_pages: number[]
  created_at: string
  updated_at: string
}

/**
 * Get all documents belonging to current authenticated user.
 */
export async function getDocuments(): Promise<{ data?: DocumentRow[]; error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Unauthorized. Please log in.' }
  }

  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  if (error) {
    return { error: 'Failed to fetch documents.' }
  }

  return { data: (data as DocumentRow[]) || [] }
}

/**
 * Rename a document owned by the authenticated user.
 */
export async function renameDocument(documentId: string, newName: string) {
  const parsed = renameDocumentSchema.safeParse({ documentId, name: newName })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid input.' }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Unauthorized.' }
  }

  const { error } = await supabase
    .from('documents')
    .update({ name: parsed.data.name, updated_at: new Date().toISOString() })
    .eq('id', parsed.data.documentId)
    .eq('user_id', user.id)

  if (error) {
    return { error: 'Failed to rename document.' }
  }

  revalidatePath('/documents')
  return { success: true }
}

/**
 * Permanently delete a document, its storage file, and all associated pages.
 */
export async function deleteDocument(documentId: string) {
  const parsed = deleteDocumentSchema.safeParse({ documentId })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid document ID.' }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Unauthorized.' }
  }

  // 1. Fetch document to ensure ownership and get storage_path
  const { data: doc, error: fetchError } = await supabase
    .from('documents')
    .select('storage_path')
    .eq('id', parsed.data.documentId)
    .eq('user_id', user.id)
    .single()

  if (fetchError || !doc) {
    return { error: 'Document not found or permission denied.' }
  }

  // 2. Remove file from storage bucket
  if (doc.storage_path) {
    await supabase.storage.from('documents').remove([doc.storage_path])
  }

  // 3. Clean up associated child tables
  await supabase.from('notes').delete().eq('document_id', parsed.data.documentId).eq('user_id', user.id)
  await supabase.from('highlights').delete().eq('document_id', parsed.data.documentId).eq('user_id', user.id)
  await supabase.from('chat_messages').delete().eq('document_id', parsed.data.documentId).eq('user_id', user.id)
  await supabase.from('flashcards').delete().eq('document_id', parsed.data.documentId).eq('user_id', user.id)
  await supabase.from('quizzes').delete().eq('document_id', parsed.data.documentId).eq('user_id', user.id)

  // 4. Delete database row (cascades to document_pages)
  const { error: deleteError } = await supabase
    .from('documents')
    .delete()
    .eq('id', parsed.data.documentId)
    .eq('user_id', user.id)

  if (deleteError) {
    return { error: 'Failed to delete document from database.' }
  }

  revalidatePath('/documents')
  revalidatePath('/dashboard')
  revalidatePath('/notes')
  revalidatePath('/chat')
  revalidatePath('/quiz')
  revalidatePath('/flashcards')
  return { success: true }
}

/**
 * Generate a secure, signed URL for viewing a document inline (without triggering download).
 */
export async function getDocumentViewUrl(documentId: string) {
  const parsed = deleteDocumentSchema.safeParse({ documentId })
  if (!parsed.success) {
    return { error: 'Invalid document ID.' }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Unauthorized.' }
  }

  const { data: doc, error: fetchError } = await supabase
    .from('documents')
    .select('storage_path')
    .eq('id', parsed.data.documentId)
    .eq('user_id', user.id)
    .single()

  if (fetchError || !doc) {
    return { error: 'Document not found or access denied.' }
  }

  // 1-hour signed URL with inline display
  const { data: signedData, error: signError } = await supabase.storage
    .from('documents')
    .createSignedUrl(doc.storage_path, 3600)

  if (signError || !signedData?.signedUrl) {
    return { error: 'Failed to generate view link.' }
  }

  return { url: signedData.signedUrl }
}

/**
 * Generate a secure, short-lived signed URL for downloading a document.
 */
export async function getDocumentDownloadUrl(documentId: string) {
  const parsed = deleteDocumentSchema.safeParse({ documentId })
  if (!parsed.success) {
    return { error: 'Invalid document ID.' }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Unauthorized.' }
  }

  const { data: doc, error: fetchError } = await supabase
    .from('documents')
    .select('name, storage_path')
    .eq('id', parsed.data.documentId)
    .eq('user_id', user.id)
    .single()

  if (fetchError || !doc) {
    return { error: 'Document not found or access denied.' }
  }

  const { data: signedData, error: signError } = await supabase.storage
    .from('documents')
    .createSignedUrl(doc.storage_path, 60, {
      download: doc.name,
    })

  if (signError || !signedData?.signedUrl) {
    return { error: 'Failed to generate download link.' }
  }

  return { url: signedData.signedUrl }
}

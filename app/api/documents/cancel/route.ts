import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 })
    }

    const body = await request.json()
    const { documentId, storagePath } = body

    if (documentId) {
      // Fetch storage_path to clean up
      const { data: doc } = await supabase
        .from('documents')
        .select('storage_path')
        .eq('id', documentId)
        .eq('user_id', user.id)
        .single()

      if (doc?.storage_path) {
        await supabase.storage.from('documents').remove([doc.storage_path])
      }

      await supabase
        .from('documents')
        .delete()
        .eq('id', documentId)
        .eq('user_id', user.id)
    } else if (storagePath && typeof storagePath === 'string') {
      // Ensure user can only delete within their own folder
      if (storagePath.startsWith(`${user.id}/`)) {
        await supabase.storage.from('documents').remove([storagePath])
      }
    }

    return NextResponse.json({ success: true, message: 'Upload cancelled and resources cleaned.' })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

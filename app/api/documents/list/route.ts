import { NextResponse } from 'next/server'
import { getDocuments } from '@/app/actions/documents'

export async function GET() {
  const result = await getDocuments()
  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: 401 })
  }
  return NextResponse.json({ documents: result.data || [] })
}

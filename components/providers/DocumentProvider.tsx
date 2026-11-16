'use client'

import { createContext, useContext, useEffect, useState, useTransition } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import type { DocumentRow } from '@/app/actions/documents'

interface DocumentContextValue {
  documents: DocumentRow[]
  currentDoc: DocumentRow | null
  setCurrentDocId: (id: string) => void
  setDocumentsList: (docs: DocumentRow[]) => void
  refreshDocuments: () => Promise<void>
}

const DocumentContext = createContext<DocumentContextValue>({
  documents: [],
  currentDoc: null,
  setCurrentDocId: () => {},
  setDocumentsList: () => {},
  refreshDocuments: async () => {},
})

export function DocumentProvider({
  initialDocuments = [],
  children,
}: {
  initialDocuments?: DocumentRow[]
  children: React.ReactNode
}) {
  const [documents, setDocuments] = useState<DocumentRow[]>(initialDocuments)
  const [currentDocId, setCurrentDocIdState] = useState<string | null>(null)
  const [, startTransition] = useTransition()
  const searchParams = useSearchParams()
  const router = useRouter()

  useEffect(() => {
    // 1. Check URL query param ?doc=
    const docQuery = searchParams.get('doc')
    if (docQuery) {
      requestAnimationFrame(() => {
        setCurrentDocIdState(docQuery)
      })
      document.cookie = `tutorbuddy_current_doc=${docQuery}; path=/; max-age=2592000; SameSite=Lax`
      return
    }

    // 2. Check cookie or localStorage
    const match = document.cookie.match(/tutorbuddy_current_doc=([^;]+)/)
    const stored = match ? match[1] : (typeof window !== 'undefined' ? localStorage.getItem('tutorbuddy_current_doc') : null)
    if (stored && documents.some(d => d.id === stored)) {
      requestAnimationFrame(() => {
        setCurrentDocIdState(stored)
      })
    } else if (documents.length > 0) {
      requestAnimationFrame(() => {
        setCurrentDocIdState(documents[0].id)
      })
    }
  }, [searchParams, documents])

  const setCurrentDocId = (id: string) => {
    setCurrentDocIdState(id)
    document.cookie = `tutorbuddy_current_doc=${id}; path=/; max-age=2592000; SameSite=Lax`
    if (typeof window !== 'undefined') {
      localStorage.setItem('tutorbuddy_current_doc', id)
    }
  }

  const setDocumentsList = (docs: DocumentRow[]) => {
    setDocuments(docs)
    if (docs.length > 0 && (!currentDocId || !docs.some(d => d.id === currentDocId))) {
      setCurrentDocId(docs[0].id)
    }
  }

  const refreshDocuments = async () => {
    try {
      const res = await fetch('/api/documents/list')
      if (res.ok) {
        const json = await res.json()
        if (json.documents) {
          setDocumentsList(json.documents)
        }
      }
    } catch {}
    startTransition(() => {
      router.refresh()
    })
  }

  const currentDoc = documents.find(d => d.id === currentDocId) || documents[0] || null

  return (
    <DocumentContext.Provider
      value={{
        documents,
        currentDoc,
        setCurrentDocId,
        setDocumentsList,
        refreshDocuments,
      }}
    >
      {children}
    </DocumentContext.Provider>
  )
}

export const useDocumentContext = () => useContext(DocumentContext)

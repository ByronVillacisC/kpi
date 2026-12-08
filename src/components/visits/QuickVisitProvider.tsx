'use client'
// Proveedor global del QuickVisitModal: lo abren el botón [+] del MobileNav y los botones [+ Visita].
import { createContext, useCallback, useContext, useState } from 'react'
import { useRouter } from 'next/navigation'
import QuickVisitModal, { type QuickVisitClient } from '@/components/visits/QuickVisitModal'

/** Evento que se emite al guardar una visita (las páginas cliente lo escuchan para recargar). */
export const VISIT_SAVED_EVENT = 'kpi:visit-saved'

type Ctx = { openQuickVisit: (client?: QuickVisitClient | null) => void }

const QuickVisitContext = createContext<Ctx | null>(null)

export function QuickVisitProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [client, setClient] = useState<QuickVisitClient | null>(null)

  const openQuickVisit = useCallback((c?: QuickVisitClient | null) => {
    setClient(c ?? null)
    setOpen(true)
  }, [])

  function handleSaved() {
    window.dispatchEvent(new Event(VISIT_SAVED_EVENT))
    router.refresh()
  }

  return (
    <QuickVisitContext.Provider value={{ openQuickVisit }}>
      {children}
      <QuickVisitModal open={open} onClose={() => setOpen(false)} initialClient={client} onSaved={handleSaved} />
    </QuickVisitContext.Provider>
  )
}

export function useQuickVisit(): Ctx {
  const ctx = useContext(QuickVisitContext)
  if (!ctx) throw new Error('useQuickVisit debe usarse dentro de QuickVisitProvider')
  return ctx
}

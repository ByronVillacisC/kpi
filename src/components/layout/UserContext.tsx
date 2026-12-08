'use client'
// Contexto con los datos de sesión que el layout (servidor) lee una sola vez.
import { createContext, useContext } from 'react'

export type SessionUser = {
  userId: string
  email: string
  fullName: string
  role: 'superadmin' | 'admin' | 'vendor'
  companyId: string | null
  contificoVendorId: string | null
  companyName: string | null
  companyRuc: string | null
}

const UserContext = createContext<SessionUser | null>(null)

export function UserProvider({ value, children }: { value: SessionUser; children: React.ReactNode }) {
  return <UserContext.Provider value={value}>{children}</UserContext.Provider>
}

export function useSessionUser(): SessionUser {
  const ctx = useContext(UserContext)
  if (!ctx) throw new Error('useSessionUser debe usarse dentro de UserProvider')
  return ctx
}

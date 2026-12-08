'use client'
import { useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

type Props = {
  companyName: string | null
  companyRuc: string | null
  role: string
  fullName: string
}

const ROLE_LABEL: Record<string, string> = {
  superadmin: 'SuperAdmin',
  admin: 'Admin',
  vendor: 'Vendedor',
}

export default function Navbar({ companyName, companyRuc, role, fullName }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()

  async function handleSignOut() {
    await supabase.auth.signOut({ scope: 'global' })
    router.push('/login')
  }

  return (
    <header className="sticky top-0 z-30 bg-brand-navy text-white shadow-md">
      <div className="mx-auto max-w-7xl flex h-14 items-center justify-between px-4">
        {/* Logo */}
        <span className="text-xl font-bold tracking-tight text-brand-cyan">kpi</span>

        {/* Empresa + rol + sesión */}
        <div className="flex items-center gap-3">
          {companyName && (
            <div className="hidden sm:flex flex-col items-end leading-tight">
              <span className="text-sm font-semibold">{companyName}</span>
              <span className="text-xs text-gray-300">{companyRuc}</span>
            </div>
          )}
          <span
            title={fullName}
            className="hidden sm:inline text-xs bg-white/10 text-gray-200 px-2 py-0.5 rounded-full"
          >
            {ROLE_LABEL[role] ?? role}
          </span>
          <button
            onClick={handleSignOut}
            className="text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg transition-colors"
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    </header>
  )
}

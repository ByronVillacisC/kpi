'use client'
// Barra inferior fija en móvil: Ventas, Clientes, [+], Alertas y Perfil.
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { BarChart3, Users, Plus, Bell, User, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useSessionUser } from '@/components/layout/UserContext'
import { useQuickVisit } from '@/components/visits/QuickVisitProvider'

const ROLE_LABEL: Record<string, string> = {
  superadmin: 'SuperAdmin',
  admin: 'Admin',
  vendor: 'Vendedor',
}

export default function MobileNav() {
  const pathname = usePathname()
  const router = useRouter()
  const user = useSessionUser()
  const { openQuickVisit } = useQuickVisit()
  const supabase = useMemo(() => createClient(), [])
  const [profileOpen, setProfileOpen] = useState(false)

  async function handleSignOut() {
    await supabase.auth.signOut({ scope: 'global' })
    router.push('/login')
  }

  const isActive = (href: string) => pathname === href || pathname.startsWith(href + '/')
  const linkClass = (href: string) =>
    `flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${
      isActive(href) ? 'text-brand-cyan' : 'text-gray-500'
    }`

  return (
    <>
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 border-t border-surface-border bg-surface-card flex items-center">
        <Link href="/vendors" className={linkClass('/vendors')}>
          <BarChart3 className="h-5 w-5" />
          Ventas
        </Link>
        <Link href="/clients" className={linkClass('/clients')}>
          <Users className="h-5 w-5" />
          Clientes
        </Link>
        <div className="flex flex-1 justify-center">
          <button
            type="button"
            onClick={() => openQuickVisit()}
            aria-label="Registrar visita"
            className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-brand-cyan text-white shadow-lg hover:bg-[#008EC4]"
          >
            <Plus className="h-7 w-7" />
          </button>
        </div>
        <Link href="/alerts" className={linkClass('/alerts')}>
          <Bell className="h-5 w-5" />
          Alertas
        </Link>
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] text-gray-500"
        >
          <User className="h-5 w-5" />
          Perfil
        </button>
      </nav>

      {profileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex items-end bg-black/40" onClick={() => setProfileOpen(false)}>
          <div className="w-full rounded-t-2xl bg-surface-card p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-brand-navy">Mi cuenta</h2>
              <button type="button" onClick={() => setProfileOpen(false)} aria-label="Cerrar">
                <X className="h-5 w-5 text-gray-500" />
              </button>
            </div>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-gray-500">Nombre</dt>
                <dd className="font-medium">{user.fullName}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Email</dt>
                <dd className="font-medium break-all">{user.email}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Rol</dt>
                <dd className="font-medium">{ROLE_LABEL[user.role] ?? user.role}</dd>
              </div>
              {user.companyName && (
                <div>
                  <dt className="text-gray-500">Empresa</dt>
                  <dd className="font-medium">
                    {user.companyName} — {user.companyRuc}
                  </dd>
                </div>
              )}
            </dl>
            <button type="button" onClick={handleSignOut} className="btn-danger mt-5 w-full">
              Cerrar sesión
            </button>
          </div>
        </div>
      )}
    </>
  )
}

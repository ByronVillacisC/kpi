'use client'
// Navegación lateral para PC (md+). Admin y superadmin ven Usuarios; superadmin también Superadmin.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BarChart3, Users, Bell, UserCog, ShieldCheck, type LucideIcon } from 'lucide-react'
import { useSessionUser } from '@/components/layout/UserContext'

type Item = { href: string; label: string; icon: LucideIcon }

export default function Sidebar() {
  const pathname = usePathname()
  const user = useSessionUser()

  const items: Item[] = [
    { href: '/vendors', label: 'Ventas', icon: BarChart3 },
    { href: '/clients', label: 'Clientes', icon: Users },
    { href: '/alerts', label: 'Alertas', icon: Bell },
  ]
  if (user.role === 'admin' || user.role === 'superadmin') {
    items.push({ href: '/admin/users', label: 'Usuarios', icon: UserCog })
  }
  if (user.role === 'superadmin') {
    items.push({ href: '/superadmin', label: 'Superadmin', icon: ShieldCheck })
  }

  return (
    <aside className="hidden md:block w-56 shrink-0 border-r border-surface-border bg-surface-card">
      <nav className="sticky top-14 flex flex-col gap-1 p-3">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                active ? 'bg-brand-cyan/10 text-brand-navy' : 'text-gray-600 hover:bg-surface-bg'
              }`}
            >
              <Icon className={`h-4 w-4 ${active ? 'text-brand-cyan' : 'text-gray-400'}`} />
              {label}
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}

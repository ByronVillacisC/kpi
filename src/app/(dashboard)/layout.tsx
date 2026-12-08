// Layout del dashboard: Header (empresa + RUC), cierre global, Sidebar PC y MobileNav con botón [+].
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import Navbar from '@/components/layout/Navbar'
import AuthListener from '@/components/layout/AuthListener'
import Sidebar from '@/components/layout/Sidebar'
import MobileNav from '@/components/layout/MobileNav'
import { UserProvider, type SessionUser } from '@/components/layout/UserContext'
import { QuickVisitProvider } from '@/components/visits/QuickVisitProvider'

export const dynamic = 'force-dynamic'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = createAdminClient()
  const { data: profile } = await admin
    .from('profiles')
    .select('id, full_name, email, role, company_id, contifico_vendor_id')
    .eq('id', user.id)
    .single()
  if (!profile) redirect('/login')

  let companyName: string | null = null
  let companyRuc: string | null = null
  if (profile.company_id) {
    const { data: company } = await admin
      .from('companies')
      .select('name, ruc')
      .eq('id', profile.company_id)
      .single()
    companyName = company?.name ?? null
    companyRuc = company?.ruc ?? null
  }

  const sessionUser: SessionUser = {
    userId: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role,
    companyId: profile.company_id,
    contificoVendorId: profile.contifico_vendor_id,
    companyName,
    companyRuc,
  }

  return (
    <UserProvider value={sessionUser}>
      <QuickVisitProvider>
        <AuthListener />
        <div className="min-h-screen bg-surface-bg">
          <Navbar
            companyName={companyName}
            companyRuc={companyRuc}
            role={profile.role}
            fullName={profile.full_name}
          />
          <div className="mx-auto flex max-w-7xl">
            <Sidebar />
            <main className="min-w-0 flex-1 px-4 pt-4 pb-20 md:pb-6">{children}</main>
          </div>
          <MobileNav />
        </div>
      </QuickVisitProvider>
    </UserProvider>
  )
}

//src/app/page.tsx:  Redirección raíz según sesión y rol
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  // Lectura directa con service_role para evitar bloqueos RLS al resolver el rol inicial
  const admin = createAdminClient()
  const { data: profile } = await admin
    .from('profiles')
    .select('role, company_id')
    .eq('id', user.id)
    .single()

  if (!profile) redirect('/login?error=sin_perfil')

  if (profile.role === 'superadmin') redirect('/superadmin')
  if (profile.role === 'admin' && !profile.company_id) redirect('/register-company')

  // admin y vendor
  redirect('/vendors')
}

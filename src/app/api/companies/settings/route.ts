// GET   /api/companies/settings → configuración de la empresa del admin
// PATCH /api/companies/settings → actualiza visit_alert_days (1–365)
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

async function getAdminCompanyId(): Promise<{ companyId: string } | { error: NextResponse }> {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: 'No autenticado' }, { status: 401 }) }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, company_id')
    .eq('id', user.id)
    .single()

  if (!profile || profile.role !== 'admin' || !profile.company_id) {
    return { error: NextResponse.json({ error: 'Solo el administrador de la empresa' }, { status: 403 }) }
  }
  return { companyId: profile.company_id }
}

export async function GET() {
  const auth = await getAdminCompanyId()
  if ('error' in auth) return auth.error

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('companies')
    .select('id, name, ruc, visit_alert_days')
    .eq('id', auth.companyId)
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'Empresa no encontrada' }, { status: 404 })
  }
  return NextResponse.json(data)
}

export async function PATCH(request: NextRequest) {
  const auth = await getAdminCompanyId()
  if ('error' in auth) return auth.error

  let body: { visit_alert_days?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo de la petición inválido' }, { status: 400 })
  }

  const days = Number(body.visit_alert_days)
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    return NextResponse.json({ error: 'Los días de alerta deben ser un entero entre 1 y 365' }, { status: 400 })
  }

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('companies')
    .update({ visit_alert_days: days })
    .eq('id', auth.companyId)
    .select('id, name, ruc, visit_alert_days')
    .single()

  if (error || !data) {
    return NextResponse.json({ error: 'No se pudo actualizar la configuración' }, { status: 500 })
  }
  return NextResponse.json(data)
}

// POST /api/users/vendor
// El admin crea la cuenta de un vendedor y la vincula a su ID de Contífico.
// Body: { full_name, email, password (>= 6), contifico_vendor_id }
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(request: NextRequest) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, company_id')
    .eq('id', user.id)
    .single()

  if (!profile || profile.role !== 'admin' || !profile.company_id) {
    return NextResponse.json({ error: 'Solo el administrador de la empresa puede crear vendedores' }, { status: 403 })
  }
  const companyId = profile.company_id

  let body: { full_name?: unknown; email?: unknown; password?: unknown; contifico_vendor_id?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo de la petición inválido' }, { status: 400 })
  }

  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const password = typeof body.password === 'string' ? body.password : ''
  const vendorId = typeof body.contifico_vendor_id === 'string' ? body.contifico_vendor_id.trim() : ''

  if (!fullName) return NextResponse.json({ error: 'El nombre es obligatorio' }, { status: 400 })
  if (!EMAIL_REGEX.test(email)) return NextResponse.json({ error: 'Correo inválido' }, { status: 400 })
  if (password.length < 6) {
    return NextResponse.json({ error: 'La contraseña debe tener al menos 6 caracteres' }, { status: 400 })
  }
  if (!vendorId) return NextResponse.json({ error: 'Selecciona el vendedor de Contífico' }, { status: 400 })

  const admin = createAdminClient()

  // El vendedor debe existir en la empresa
  const { data: vendor } = await admin
    .from('contifico_vendors')
    .select('contifico_id')
    .eq('company_id', companyId)
    .eq('contifico_id', vendorId)
    .maybeSingle()
  if (!vendor) {
    return NextResponse.json({ error: 'El vendedor de Contífico no existe en tu empresa' }, { status: 400 })
  }

  // No debe estar vinculado a otra cuenta
  const { data: linked } = await admin
    .from('profiles')
    .select('id')
    .eq('company_id', companyId)
    .eq('contifico_vendor_id', vendorId)
    .maybeSingle()
  if (linked) {
    return NextResponse.json({ error: 'Ese vendedor ya tiene una cuenta vinculada' }, { status: 409 })
  }

  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  })

  if (createErr || !created.user) {
    const msg = createErr?.message ?? ''
    if (/already|registered|exists/i.test(msg)) {
      return NextResponse.json({ error: 'Ya existe un usuario con ese correo' }, { status: 409 })
    }
    return NextResponse.json({ error: 'No se pudo crear el usuario' }, { status: 500 })
  }

  const { error: upErr } = await admin.from('profiles').upsert(
    {
      id: created.user.id,
      company_id: companyId,
      role: 'vendor',
      contifico_vendor_id: vendorId,
      full_name: fullName,
      email,
    },
    { onConflict: 'id' }
  )

  if (upErr) {
    await admin.auth.admin.deleteUser(created.user.id)
    return NextResponse.json({ error: 'No se pudo crear el perfil del vendedor' }, { status: 500 })
  }

  return NextResponse.json(
    { ok: true, id: created.user.id, email, full_name: fullName, contifico_vendor_id: vendorId },
    { status: 201 }
  )
}

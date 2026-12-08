// POST /api/companies/register
// Registra la empresa del admin autenticado: valida datos, hace ping real a Contífico,
// cifra la API Key (AES-256-GCM), crea la empresa, la vincula al perfil y dispara el worker.
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { encrypt } from '@/lib/crypto/aes'
import { ContificoClient } from '@/lib/contifico/client'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const RUC_REGEX = /^\d{13}$/

export async function POST(request: NextRequest) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }

  const admin = createAdminClient()

  const { data: profile, error: profErr } = await admin
    .from('profiles')
    .select('role, company_id')
    .eq('id', user.id)
    .single()

  if (profErr || !profile) {
    return NextResponse.json({ error: 'Perfil no encontrado' }, { status: 403 })
  }
  if (profile.role !== 'admin') {
    return NextResponse.json({ error: 'Solo un administrador puede registrar una empresa' }, { status: 403 })
  }
  if (profile.company_id) {
    return NextResponse.json({ error: 'Tu usuario ya tiene una empresa registrada' }, { status: 409 })
  }

  let body: { name?: unknown; ruc?: unknown; api_key?: unknown; visit_alert_days?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo de la petición inválido' }, { status: 400 })
  }

  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const ruc = typeof body.ruc === 'string' ? body.ruc.trim() : ''
  const apiKey = typeof body.api_key === 'string' ? body.api_key.trim() : ''
  const visitAlertDays = Number(body.visit_alert_days)

  if (!name) {
    return NextResponse.json({ error: 'El nombre comercial es obligatorio' }, { status: 400 })
  }
  if (!RUC_REGEX.test(ruc)) {
    return NextResponse.json({ error: 'El RUC debe tener exactamente 13 dígitos' }, { status: 400 })
  }
  if (!apiKey) {
    return NextResponse.json({ error: 'La API Key de Contífico es obligatoria' }, { status: 400 })
  }
  if (!Number.isInteger(visitAlertDays) || visitAlertDays < 1 || visitAlertDays > 365) {
    return NextResponse.json({ error: 'Los días de alerta deben ser un entero entre 1 y 365' }, { status: 400 })
  }

  // RUC único
  const { data: existing } = await admin.from('companies').select('id').eq('ruc', ruc).maybeSingle()
  if (existing) {
    return NextResponse.json({ error: 'Ya existe una empresa registrada con ese RUC' }, { status: 409 })
  }

  // Validación real contra Contífico
  const ok = await new ContificoClient(apiKey).ping()
  if (!ok) {
    return NextResponse.json(
      { error: 'La API Key de Contífico no es válida o Contífico no respondió' },
      { status: 400 }
    )
  }

  let cipher
  try {
    cipher = encrypt(apiKey)
  } catch {
    return NextResponse.json({ error: 'Error de configuración del cifrado en el servidor' }, { status: 500 })
  }

  const { data: company, error: insErr } = await admin
    .from('companies')
    .insert({
      name,
      ruc,
      encrypted_api_key: cipher.encrypted,
      api_key_iv: cipher.iv,
      api_key_tag: cipher.tag,
      visit_alert_days: visitAlertDays,
    })
    .select('id')
    .single()

  if (insErr || !company) {
    if (insErr?.code === '23505') {
      return NextResponse.json({ error: 'Ya existe una empresa registrada con ese RUC' }, { status: 409 })
    }
    return NextResponse.json({ error: 'No se pudo crear la empresa' }, { status: 500 })
  }

  const { error: updErr } = await admin
    .from('profiles')
    .update({ company_id: company.id })
    .eq('id', user.id)

  if (updErr) {
    await admin.from('companies').delete().eq('id', company.id)
    return NextResponse.json({ error: 'No se pudo vincular la empresa a tu usuario' }, { status: 500 })
  }

  // Primer lote de sincronización (sin esperar la respuesta)
  const origin = process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin
  const cronSecret = process.env.CRON_SECRET
  if (cronSecret) {
    fetch(`${origin}/api/sync/worker`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cronSecret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ company_id: company.id }),
    }).catch(() => {})
  }

  return NextResponse.json({ ok: true, company_id: company.id }, { status: 201 })
}

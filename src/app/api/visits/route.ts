// POST /api/visits → registra una visita (idempotente por client_request_id)
// GET  /api/visits?client_id=&start=YYYY-MM-DD&end=YYYY-MM-DD → RPC get_client_visit_metrics
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const OUTCOMES = ['atendido', 'no_concretado', 'no_contesta'] as const
type Outcome = (typeof OUTCOMES)[number]

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

async function getContext() {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { supabase, error: NextResponse.json({ error: 'No autenticado' }, { status: 401 }) }

  const { data: profile } = await supabase
    .from('profiles')
    .select('company_id')
    .eq('id', user.id)
    .single()

  if (!profile?.company_id) {
    return { supabase, error: NextResponse.json({ error: 'Usuario sin empresa' }, { status: 403 }) }
  }
  return { supabase, userId: user.id, companyId: profile.company_id }
}

function optionalNumber(v: unknown, min: number, max: number): number | null | 'invalid' {
  if (v === undefined || v === null || v === '') return null
  const n = Number(v)
  if (!Number.isFinite(n) || n < min || n > max) return 'invalid'
  return n
}

function optionalText(v: unknown, maxLen: number): string | null {
  if (typeof v !== 'string') return null
  const t = v.trim()
  return t ? t.slice(0, maxLen) : null
}

export async function POST(request: NextRequest) {
  const ctx = await getContext()
  if (ctx.error) return ctx.error
  const { supabase, userId, companyId } = ctx

  let body: {
    client_id?: unknown
    client_request_id?: unknown
    outcome?: unknown
    address_text?: unknown
    latitude?: unknown
    longitude?: unknown
    notes?: unknown
  }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo de la petición inválido' }, { status: 400 })
  }

  const clientId = typeof body.client_id === 'string' ? body.client_id : ''
  const requestId = typeof body.client_request_id === 'string' ? body.client_request_id : ''
  const outcome = body.outcome as Outcome

  if (!UUID_REGEX.test(clientId)) return NextResponse.json({ error: 'Cliente inválido' }, { status: 400 })
  if (!UUID_REGEX.test(requestId)) {
    return NextResponse.json({ error: 'client_request_id inválido' }, { status: 400 })
  }
  if (!OUTCOMES.includes(outcome)) {
    return NextResponse.json({ error: 'Resultado de visita inválido' }, { status: 400 })
  }

  const latitude = optionalNumber(body.latitude, -90, 90)
  const longitude = optionalNumber(body.longitude, -180, 180)
  if (latitude === 'invalid' || longitude === 'invalid') {
    return NextResponse.json({ error: 'Coordenadas inválidas' }, { status: 400 })
  }

  // El cliente debe pertenecer a la empresa del usuario
  const { data: client } = await supabase
    .from('clients')
    .select('id')
    .eq('id', clientId)
    .eq('company_id', companyId)
    .maybeSingle()
  if (!client) return NextResponse.json({ error: 'Cliente no encontrado' }, { status: 404 })

  const { data: inserted, error } = await supabase
    .from('client_visits')
    .insert({
      company_id: companyId,
      client_id: clientId,
      user_id: userId,
      client_request_id: requestId,
      outcome,
      address_text: optionalText(body.address_text, 500),
      latitude,
      longitude,
      notes: optionalText(body.notes, 1000),
    })
    .select('*')
    .single()

  if (error) {
    // Duplicado: la visita ya fue registrada con ese client_request_id
    if (error.code === '23505') {
      const { data: existing } = await supabase
        .from('client_visits')
        .select('*')
        .eq('company_id', companyId)
        .eq('client_request_id', requestId)
        .maybeSingle()
      return NextResponse.json({ ok: true, duplicate: true, visit: existing }, { status: 200 })
    }
    return NextResponse.json({ error: 'No se pudo registrar la visita' }, { status: 500 })
  }

  return NextResponse.json({ ok: true, duplicate: false, visit: inserted }, { status: 201 })
}

export async function GET(request: NextRequest) {
  const ctx = await getContext()
  if (ctx.error) return ctx.error
  const { supabase, companyId } = ctx

  const params = request.nextUrl.searchParams
  const clientId = params.get('client_id') ?? ''
  const start = params.get('start')
  const end = params.get('end')

  if (!UUID_REGEX.test(clientId)) return NextResponse.json({ error: 'Cliente inválido' }, { status: 400 })
  if ((start && !DATE_REGEX.test(start)) || (end && !DATE_REGEX.test(end))) {
    return NextResponse.json({ error: 'Fechas inválidas (formato YYYY-MM-DD)' }, { status: 400 })
  }

  const { data, error } = await supabase.rpc('get_client_visit_metrics', {
    p_company_id: companyId,
    p_client_id: clientId,
    p_start_date: start || null,
    p_end_date: end || null,
  })

  if (error) return NextResponse.json({ error: 'Error al obtener las visitas' }, { status: 500 })
  return NextResponse.json(data)
}

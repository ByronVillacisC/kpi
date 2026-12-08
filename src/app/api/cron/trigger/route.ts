// Cron externo (cron-job.org, cada 15 minutos).
// GET con Authorization: Bearer <CRON_SECRET>.
// 1) Dispara el worker de sincronización (1 empresa por turno).
// 2) Ejecuta refresh_daily_aging_kpis() una sola vez por día (fecha America/Guayaquil),
//    registrando la última fecha en app_settings (clave last_aging_refresh_date).
import { timingSafeEqual } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { ecuadorToday } from '@/lib/kpi/calculator'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

const AGING_KEY = 'last_aging_refresh_date'

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const header = request.headers.get('authorization') ?? ''
  const expected = Buffer.from(`Bearer ${secret}`)
  const received = Buffer.from(header)
  if (expected.length !== received.length) return false
  return timingSafeEqual(expected, received)
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const secret = process.env.CRON_SECRET as string
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '')
  if (!siteUrl) {
    return NextResponse.json({ error: 'NEXT_PUBLIC_SITE_URL no configurada' }, { status: 500 })
  }

  // ── 1. Worker de sincronización ──
  let workerStatus = 0
  let workerResult: unknown = null
  let workerError: string | null = null
  try {
    const res = await fetch(`${siteUrl}/api/sync/worker`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
      cache: 'no-store',
    })
    workerStatus = res.status
    try {
      workerResult = await res.json()
    } catch {
      workerResult = null
    }
  } catch (err) {
    workerError = err instanceof Error ? err.message : 'Error desconocido'
  }

  // ── 2. Aging diario ──
  const admin = createAdminClient()
  const today = ecuadorToday()
  let agingRan = false
  let agingError: string | null = null

  const { data: setting, error: readErr } = await admin
    .from('app_settings')
    .select('value')
    .eq('key', AGING_KEY)
    .maybeSingle()

  if (readErr) {
    agingError = `Error leyendo app_settings: ${readErr.message}`
  } else if (setting?.value !== today) {
    const { error: rpcErr } = await admin.rpc('refresh_daily_aging_kpis')
    if (rpcErr) {
      agingError = `Error en refresh_daily_aging_kpis: ${rpcErr.message}`
    } else {
      agingRan = true
      const { error: upErr } = await admin
        .from('app_settings')
        .upsert({ key: AGING_KEY, value: today, updated_at: new Date().toISOString() }, { onConflict: 'key' })
      if (upErr) agingError = `Aging ejecutado, pero no se guardó la fecha: ${upErr.message}`
    }
  }

  const ok = !workerError && !agingError
  return NextResponse.json(
    {
      ok,
      worker: { status: workerStatus, result: workerResult, error: workerError },
      aging: { date: today, ran: agingRan, error: agingError },
    },
    { status: ok ? 200 : 500 }
  )
}

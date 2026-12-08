'use client'
// Alertas: Pestaña 1 = clientes por visitar / críticos. Pestaña 2 = alertas de cartera (regular / riesgoso).
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useSessionUser } from '@/components/layout/UserContext'
import { useQuickVisit, VISIT_SAVED_EVENT } from '@/components/visits/QuickVisitProvider'
import { PaymentBadge, VisitBadge } from '@/components/ui/Badges'
import PhoneLinks from '@/components/ui/PhoneLinks'
import Notice from '@/components/ui/Notice'
import { formatDate, formatMoney, formatNumber } from '@/components/ui/format'
import type { ClientKpis } from '@/types/database'

const LIMIT = 500

type Tab = 'visitas' | 'cartera'

type ClientRow = {
  id: string
  business_name: string
  ruc: string | null
  city: string | null
  phone: string | null
}

type KpiRow = Pick<
  ClientKpis,
  | 'client_id'
  | 'net_sales_all'
  | 'last_order_date'
  | 'days_since_last_visit'
  | 'visit_alert_status'
  | 'payment_rating'
  | 'payment_reference_days'
  | 'current_balance_due'
  | 'open_60d_plus_count'
  | 'open_60d_plus_amount'
>

type AlertRow = KpiRow & { client: ClientRow | null }

const KPI_COLUMNS =
  'client_id, net_sales_all, last_order_date, days_since_last_visit, visit_alert_status, payment_rating, payment_reference_days, current_balance_due, open_60d_plus_count, open_60d_plus_amount'

// Orden pestaña 1: critico primero, luego días sin visitar desc (null = nunca visitado = más urgente), luego ventas desc.
function sortVisits(a: AlertRow, b: AlertRow): number {
  const sa = a.visit_alert_status === 'critico' ? 0 : 1
  const sb = b.visit_alert_status === 'critico' ? 0 : 1
  if (sa !== sb) return sa - sb
  const da = a.days_since_last_visit === null ? Number.POSITIVE_INFINITY : a.days_since_last_visit
  const db = b.days_since_last_visit === null ? Number.POSITIVE_INFINITY : b.days_since_last_visit
  if (da !== db) return db - da
  return (b.net_sales_all ?? 0) - (a.net_sales_all ?? 0)
}

// Orden pestaña 2: riesgoso primero, luego saldo pendiente desc.
function sortPayments(a: AlertRow, b: AlertRow): number {
  const ra = a.payment_rating === 'riesgoso' ? 0 : 1
  const rb = b.payment_rating === 'riesgoso' ? 0 : 1
  if (ra !== rb) return ra - rb
  return (b.current_balance_due ?? 0) - (a.current_balance_due ?? 0)
}

export default function AlertsPage() {
  const supabase = useMemo(() => createClient(), [])
  const user = useSessionUser()
  const { openQuickVisit } = useQuickVisit()

  const [tab, setTab] = useState<Tab>('visitas')
  const [rows, setRows] = useState<AlertRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [limitReached, setLimitReached] = useState(false)

  const load = useCallback(async () => {
    if (!user.companyId) return
    setLoading(true)
    setError(null)

    let query = supabase.from('client_kpis').select(KPI_COLUMNS).eq('company_id', user.companyId)
    query =
      tab === 'visitas'
        ? query.in('visit_alert_status', ['por_visitar', 'critico'])
        : query.in('payment_rating', ['regular', 'riesgoso'])

    const { data: kpiData, error: kpiError } = await query.limit(LIMIT)
    if (kpiError) {
      setError(kpiError.message)
      setRows([])
      setLoading(false)
      return
    }

    const kpis = (kpiData ?? []) as KpiRow[]
    setLimitReached(kpis.length >= LIMIT)

    const ids = kpis.map((k) => k.client_id)
    const clientMap: Record<string, ClientRow> = {}
    if (ids.length > 0) {
      const { data: clientData, error: clientError } = await supabase
        .from('clients')
        .select('id, business_name, ruc, city, phone')
        .in('id', ids)
      if (clientError) {
        setError(clientError.message)
        setRows([])
        setLoading(false)
        return
      }
      for (const c of (clientData ?? []) as ClientRow[]) clientMap[c.id] = c
    }

    const merged: AlertRow[] = kpis.map((k) => ({ ...k, client: clientMap[k.client_id] ?? null }))
    merged.sort(tab === 'visitas' ? sortVisits : sortPayments)
    setRows(merged)
    setLoading(false)
  }, [supabase, user.companyId, tab])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const handler = () => {
      load()
    }
    window.addEventListener(VISIT_SAVED_EVENT, handler)
    return () => window.removeEventListener(VISIT_SAVED_EVENT, handler)
  }, [load])

  if (!user.companyId) {
    return <Notice>Tu usuario no tiene una empresa asignada.</Notice>
  }

  const registerVisit = (r: AlertRow) => {
    if (!r.client) return
    openQuickVisit({ id: r.client.id, business_name: r.client.business_name, ruc: r.client.ruc })
  }

  const daysLabel = (d: number | null) => (d === null ? 'Nunca visitado' : `${formatNumber(d)} días`)

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Alertas</h1>

      <div className="flex gap-2 border-b">
        <button
          type="button"
          onClick={() => setTab('visitas')}
          className={`px-3 py-2 text-sm font-medium border-b-2 ${
            tab === 'visitas' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'
          }`}
        >
          Por visitar
        </button>
        <button
          type="button"
          onClick={() => setTab('cartera')}
          className={`px-3 py-2 text-sm font-medium border-b-2 ${
            tab === 'cartera' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500'
          }`}
        >
          Cartera
        </button>
      </div>

      {error && <Notice tone="error">{error}</Notice>}
      {limitReached && (
        <Notice>Se muestran los primeros {LIMIT} clientes en alerta.</Notice>
      )}
      {loading && <p className="text-sm text-gray-500">Cargando...</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="text-sm text-gray-500">No hay clientes en alerta.</p>
      )}

      {!loading && rows.length > 0 && tab === 'visitas' && (
        <>
          {/* PC */}
          <div className="hidden md:block overflow-x-auto rounded-lg border bg-white">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-gray-600">
                <tr>
                  <th className="px-3 py-2">Razón Social</th>
                  <th className="px-3 py-2">Ciudad</th>
                  <th className="px-3 py-2">Teléfono</th>
                  <th className="px-3 py-2">Días sin visitar</th>
                  <th className="px-3 py-2">Última compra</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.client_id} className="border-t">
                    <td className="px-3 py-2">
                      <Link href={`/clients/${r.client_id}`} className="font-medium text-blue-700 hover:underline">
                        {r.client?.business_name ?? '—'}
                      </Link>
                    </td>
                    <td className="px-3 py-2">{r.client?.city ?? '—'}</td>
                    <td className="px-3 py-2">
                      <PhoneLinks phone={r.client?.phone} />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <VisitBadge status={r.visit_alert_status} />
                        <span>{daysLabel(r.days_since_last_visit)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2">{formatDate(r.last_order_date)}</td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => registerVisit(r)}
                        disabled={!r.client}
                        className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                      >
                        <Plus size={14} /> Registrar Visita
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Móvil */}
          <div className="space-y-3 md:hidden">
            {rows.map((r) => (
              <div key={r.client_id} className="rounded-lg border bg-white p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/clients/${r.client_id}`} className="font-medium text-blue-700">
                    {r.client?.business_name ?? '—'}
                  </Link>
                  <VisitBadge status={r.visit_alert_status} />
                </div>
                <p className="text-xs text-gray-500">{r.client?.city ?? '—'}</p>
                <PhoneLinks phone={r.client?.phone} />
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-gray-500">Días sin visitar</p>
                    <p className="font-medium">{daysLabel(r.days_since_last_visit)}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Última compra</p>
                    <p className="font-medium">{formatDate(r.last_order_date)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => registerVisit(r)}
                  disabled={!r.client}
                  className="flex w-full items-center justify-center gap-1 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  <Plus size={16} /> Registrar Visita
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {!loading && rows.length > 0 && tab === 'cartera' && (
        <>
          {/* PC */}
          <div className="hidden md:block overflow-x-auto rounded-lg border bg-white">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-gray-600">
                <tr>
                  <th className="px-3 py-2">Razón Social</th>
                  <th className="px-3 py-2">Calificación</th>
                  <th className="px-3 py-2 text-right">Saldo Pendiente ($)</th>
                  <th className="px-3 py-2 text-right">Facturas &gt;60 días (#)</th>
                  <th className="px-3 py-2 text-right">Facturas &gt;60 días ($)</th>
                  <th className="px-3 py-2 text-right">Días de referencia</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.client_id} className="border-t">
                    <td className="px-3 py-2 font-medium">{r.client?.business_name ?? '—'}</td>
                    <td className="px-3 py-2">
                      <PaymentBadge rating={r.payment_rating} />
                    </td>
                    <td className="px-3 py-2 text-right">{formatMoney(r.current_balance_due)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(r.open_60d_plus_count)}</td>
                    <td className="px-3 py-2 text-right">{formatMoney(r.open_60d_plus_amount)}</td>
                    <td className="px-3 py-2 text-right">
                      {r.payment_reference_days === null ? '—' : formatNumber(r.payment_reference_days)}
                    </td>
                    <td className="px-3 py-2">
                      <Link
                        href={`/clients/${r.client_id}`}
                        className="inline-flex rounded-md border px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        Ver Ficha
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Móvil */}
          <div className="space-y-3 md:hidden">
            {rows.map((r) => (
              <div key={r.client_id} className="rounded-lg border bg-white p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">{r.client?.business_name ?? '—'}</p>
                  <PaymentBadge rating={r.payment_rating} />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <p className="text-gray-500">Saldo pendiente</p>
                    <p className="font-medium">{formatMoney(r.current_balance_due)}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Días de referencia</p>
                    <p className="font-medium">
                      {r.payment_reference_days === null ? '—' : formatNumber(r.payment_reference_days)}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">Facturas &gt;60 días</p>
                    <p className="font-medium">{formatNumber(r.open_60d_plus_count)}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Monto &gt;60 días</p>
                    <p className="font-medium">{formatMoney(r.open_60d_plus_amount)}</p>
                  </div>
                </div>
                <Link
                  href={`/clients/${r.client_id}`}
                  className="block w-full rounded-md border px-3 py-2 text-center text-sm font-medium text-gray-700"
                >
                  Ver Ficha
                </Link>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

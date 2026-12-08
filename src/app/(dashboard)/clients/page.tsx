'use client'
// Listado general de clientes: buscador en cascada (15) + lista de 30 por carga.
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useSessionUser } from '@/components/layout/UserContext'
import ClientAutocomplete from '@/components/clients/ClientAutocomplete'
import { useQuickVisit, VISIT_SAVED_EVENT } from '@/components/visits/QuickVisitProvider'
import { PaymentBadge, VisitBadge } from '@/components/ui/Badges'
import PhoneLinks from '@/components/ui/PhoneLinks'
import Notice from '@/components/ui/Notice'
import { daysAgo, formatDate, formatMoney } from '@/components/ui/format'
import type { ClientKpis } from '@/types/database'

const PAGE_SIZE = 30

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
  | 'net_sales_90d'
  | 'last_order_date'
  | 'days_since_last_order'
  | 'last_visit_date'
  | 'days_since_last_visit'
  | 'payment_rating'
  | 'payment_reference_days'
  | 'visit_alert_status'
>

const KPI_COLUMNS =
  'client_id, net_sales_90d, last_order_date, days_since_last_order, last_visit_date, days_since_last_visit, payment_rating, payment_reference_days, visit_alert_status'

export default function ClientsPage() {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const user = useSessionUser()
  const { openQuickVisit } = useQuickVisit()

  const [clients, setClients] = useState<ClientRow[]>([])
  const [kpis, setKpis] = useState<Record<string, KpiRow>>({})
  const [hasMore, setHasMore] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchKpis = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return {}
      const { data } = await supabase.from('client_kpis').select(KPI_COLUMNS).in('client_id', ids)
      const map: Record<string, KpiRow> = {}
      for (const k of (data ?? []) as KpiRow[]) map[k.client_id] = k
      return map
    },
    [supabase]
  )

  const loadPage = useCallback(
    async (offset: number) => {
      if (!user.companyId) return
      setLoading(true)
      setError(null)
      const { data, error: qError } = await supabase
        .from('clients')
        .select('id, business_name, ruc, city, phone')
        .eq('company_id', user.companyId)
        .order('business_name', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1)
      if (qError) {
        setError('No se pudieron cargar los clientes.')
        setLoading(false)
        return
      }
      const rows = (data ?? []) as ClientRow[]
      const kpiMap = await fetchKpis(rows.map((r) => r.id))
      setClients((prev) => (offset === 0 ? rows : [...prev, ...rows]))
      setKpis((prev) => (offset === 0 ? kpiMap : { ...prev, ...kpiMap }))
      setHasMore(rows.length === PAGE_SIZE)
      setLoading(false)
    },
    [supabase, user.companyId, fetchKpis]
  )

  useEffect(() => {
    loadPage(0)
  }, [loadPage])

  // Al guardar una visita se recargan los KPIs de los clientes ya mostrados
  useEffect(() => {
    async function onSaved() {
      const map = await fetchKpis(clients.map((c) => c.id))
      setKpis(map)
    }
    window.addEventListener(VISIT_SAVED_EVENT, onSaved)
    return () => window.removeEventListener(VISIT_SAVED_EVENT, onSaved)
  }, [clients, fetchKpis])

  if (!user.companyId) {
    return <Notice>Tu usuario no tiene una empresa asociada. Este panel requiere una empresa.</Notice>
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-brand-navy">Clientes</h1>

      <ClientAutocomplete
        placeholder="Buscar por razón social o RUC…"
        onSelect={(c) => router.push(`/clients/${c.id}`)}
      />

      {error && <Notice tone="error">{error}</Notice>}
      {!loading && clients.length === 0 && !error && <Notice>No hay clientes registrados.</Notice>}

      {clients.length > 0 && (
        <>
          {/* Tabla PC */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="min-w-full">
              <thead>
                <tr>
                  <th className="table-th">Razón Social</th>
                  <th className="table-th">RUC</th>
                  <th className="table-th">Ciudad</th>
                  <th className="table-th">Teléfono</th>
                  <th className="table-th text-right">Ventas Netas 90d</th>
                  <th className="table-th">Última Compra</th>
                  <th className="table-th">Última Visita</th>
                  <th className="table-th">Pago</th>
                  <th className="table-th">Visita</th>
                  <th className="table-th"></th>
                </tr>
              </thead>
              <tbody>
                {clients.map((c) => {
                  const k = kpis[c.id]
                  return (
                    <tr key={c.id}>
                      <td className="table-td">
                        <Link href={`/clients/${c.id}`} className="font-medium text-brand-navy hover:underline">
                          {c.business_name}
                        </Link>
                      </td>
                      <td className="table-td">{c.ruc ?? '—'}</td>
                      <td className="table-td">{c.city ?? '—'}</td>
                      <td className="table-td">
                        <PhoneLinks phone={c.phone} />
                      </td>
                      <td className="table-td text-right">{k ? formatMoney(k.net_sales_90d) : '—'}</td>
                      <td className="table-td">
                        {formatDate(k?.last_order_date)}
                        <span className="block text-xs text-gray-500">{daysAgo(k?.days_since_last_order)}</span>
                      </td>
                      <td className="table-td">
                        {formatDate(k?.last_visit_date)}
                        <span className="block text-xs text-gray-500">{daysAgo(k?.days_since_last_visit)}</span>
                      </td>
                      <td className="table-td">
                        {k ? <PaymentBadge rating={k.payment_rating} days={k.payment_reference_days} /> : '—'}
                      </td>
                      <td className="table-td">
                        {k ? <VisitBadge status={k.visit_alert_status} days={k.days_since_last_visit} /> : '—'}
                      </td>
                      <td className="table-td">
                        <button
                          type="button"
                          className="btn-primary inline-flex items-center gap-1 whitespace-nowrap px-3 py-1 text-xs"
                          onClick={() => openQuickVisit({ id: c.id, business_name: c.business_name, ruc: c.ruc })}
                        >
                          <Plus className="h-3.5 w-3.5" /> Visita
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Tarjetas móvil */}
          <div className="space-y-3 md:hidden">
            {clients.map((c) => {
              const k = kpis[c.id]
              return (
                <div key={c.id} className="card space-y-2 p-4 text-sm">
                  <Link href={`/clients/${c.id}`} className="block font-semibold text-brand-navy">
                    {c.business_name}
                  </Link>
                  <p className="text-xs text-gray-500">
                    {c.ruc ?? '—'} · {c.city ?? '—'}
                  </p>
                  <PhoneLinks phone={c.phone} />
                  <p className="text-xs">
                    Ventas netas 90d: <span className="font-semibold">{k ? formatMoney(k.net_sales_90d) : '—'}</span>
                  </p>
                  <p className="text-xs text-gray-500">
                    Última compra: {formatDate(k?.last_order_date)} {daysAgo(k?.days_since_last_order)}
                  </p>
                  <p className="text-xs text-gray-500">
                    Última visita: {formatDate(k?.last_visit_date)} {daysAgo(k?.days_since_last_visit)}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {k && <PaymentBadge rating={k.payment_rating} days={k.payment_reference_days} />}
                    {k && <VisitBadge status={k.visit_alert_status} days={k.days_since_last_visit} />}
                  </div>
                  <button
                    type="button"
                    className="btn-primary inline-flex w-full items-center justify-center gap-1"
                    onClick={() => openQuickVisit({ id: c.id, business_name: c.business_name, ruc: c.ruc })}
                  >
                    <Plus className="h-4 w-4" /> Visita
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}

      {loading && <p className="text-sm text-gray-500">Cargando…</p>}

      {hasMore && clients.length > 0 && !loading && (
        <div className="flex justify-center">
          <button type="button" className="btn-secondary" onClick={() => loadPage(clients.length)}>
            Cargar más
          </button>
        </div>
      )}
    </div>
  )
}

'use client'
// Ficha 360° del cliente: conmutador 90d / Histórico, KPIs, rankings y bitácora de visitas GPS.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, MapPin, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useSessionUser } from '@/components/layout/UserContext'
import { useQuickVisit, VISIT_SAVED_EVENT } from '@/components/visits/QuickVisitProvider'
import ClientKpiCards from '@/components/cards/ClientKpiCards'
import { OutcomeBadge } from '@/components/ui/Badges'
import PhoneLinks from '@/components/ui/PhoneLinks'
import Notice from '@/components/ui/Notice'
import { formatDateTime, formatMoney, formatNumber, formatPct } from '@/components/ui/format'
import type { Client, ClientKpis, VisitMetricsResult } from '@/types/database'

type Mode = '90d' | 'all'

export default function ClientDetailPage() {
  const params = useParams<{ id: string }>()
  const clientId = params.id
  const supabase = useMemo(() => createClient(), [])
  const user = useSessionUser()
  const { openQuickVisit } = useQuickVisit()

  const [mode, setMode] = useState<Mode>('90d')
  const [client, setClient] = useState<Client | null>(null)
  const [kpis, setKpis] = useState<ClientKpis | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  // Bitácora de visitas
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [visits, setVisits] = useState<VisitMetricsResult | null>(null)
  const [visitsLoading, setVisitsLoading] = useState(false)
  const [visitsError, setVisitsError] = useState<string | null>(null)

  const loadClient = useCallback(async () => {
    const [{ data: c }, { data: k }] = await Promise.all([
      supabase.from('clients').select('*').eq('id', clientId).maybeSingle(),
      supabase.from('client_kpis').select('*').eq('client_id', clientId).maybeSingle(),
    ])
    setClient(c ?? null)
    setKpis(k ?? null)
    setNotFound(!c)
    setLoading(false)
  }, [supabase, clientId])

  const loadVisits = useCallback(async () => {
    if (startDate && endDate && startDate > endDate) {
      setVisitsError('La fecha inicial no puede ser mayor que la final.')
      return
    }
    setVisitsLoading(true)
    setVisitsError(null)
    const qs = new URLSearchParams({ client_id: clientId })
    if (startDate) qs.set('start', startDate)
    if (endDate) qs.set('end', endDate)
    try {
      const res = await fetch(`/api/visits?${qs.toString()}`, { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) {
        setVisitsError(json?.error ?? 'No se pudieron cargar las visitas.')
        setVisits(null)
      } else {
        setVisits(json as VisitMetricsResult)
      }
    } catch {
      setVisitsError('No se pudieron cargar las visitas.')
    }
    setVisitsLoading(false)
  }, [clientId, startDate, endDate])

  useEffect(() => {
    loadClient()
  }, [loadClient])

  useEffect(() => {
    loadVisits()
    // Se carga al abrir; los cambios de fecha se aplican con el botón "Filtrar"
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientId])

  useEffect(() => {
    function onSaved() {
      loadClient()
      loadVisits()
    }
    window.addEventListener(VISIT_SAVED_EVENT, onSaved)
    return () => window.removeEventListener(VISIT_SAVED_EVENT, onSaved)
  }, [loadClient, loadVisits])

  if (!user.companyId) {
    return <Notice>Tu usuario no tiene una empresa asociada. Este panel requiere una empresa.</Notice>
  }
  if (loading) return <p className="text-sm text-gray-500">Cargando…</p>
  if (notFound || !client) return <Notice tone="error">Cliente no encontrado.</Notice>

  const products = (mode === '90d' ? kpis?.top_products_90d : kpis?.top_products_all)?.slice(0, 15) ?? []
  const brands = (mode === '90d' ? kpis?.top_brands_90d : kpis?.top_brands_all)?.slice(0, 10) ?? []
  const categories = (mode === '90d' ? kpis?.top_categories_90d : kpis?.top_categories_all)?.slice(0, 10) ?? []
  const vk = visits?.kpis

  return (
    <div className="space-y-5">
      <Link href="/clients" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-brand-navy">
        <ArrowLeft className="h-4 w-4" /> Clientes
      </Link>

      {/* Encabezado */}
      <div className="card flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="space-y-1 text-sm">
          <h1 className="text-xl font-bold text-brand-navy">{client.business_name}</h1>
          <p className="text-gray-500">
            RUC: {client.ruc ?? '—'} · {client.city ?? '—'}
          </p>
          {client.address && <p className="text-gray-500">{client.address}</p>}
          <PhoneLinks phone={client.phone} />
          {client.email && <p className="text-gray-500">{client.email}</p>}
        </div>
        <button
          type="button"
          className="btn-primary inline-flex items-center gap-1"
          onClick={() => openQuickVisit({ id: client.id, business_name: client.business_name, ruc: client.ruc })}
        >
          <Plus className="h-4 w-4" /> Registrar visita
        </button>
      </div>

      {/* Conmutador */}
      <div className="inline-flex rounded-lg border border-surface-border bg-surface-card p-1 text-sm">
        <button
          type="button"
          onClick={() => setMode('90d')}
          className={`rounded-md px-3 py-1.5 ${mode === '90d' ? 'bg-brand-navy text-white' : 'text-gray-600'}`}
        >
          Últimos 90 días
        </button>
        <button
          type="button"
          onClick={() => setMode('all')}
          className={`rounded-md px-3 py-1.5 ${mode === 'all' ? 'bg-brand-navy text-white' : 'text-gray-600'}`}
        >
          Histórico Total
        </button>
      </div>

      {kpis ? <ClientKpiCards kpis={kpis} mode={mode} /> : <Notice>Este cliente aún no tiene KPIs calculados.</Notice>}

      {/* Top 15 Productos */}
      <section className="card overflow-x-auto">
        <h2 className="px-4 pt-4 text-sm font-semibold text-brand-navy">Top 15 Productos</h2>
        {products.length === 0 ? (
          <p className="p-4 text-sm text-gray-500">Sin datos.</p>
        ) : (
          <table className="mt-2 min-w-full">
            <thead>
              <tr>
                <th className="table-th">Código/SKU</th>
                <th className="table-th">Descripción</th>
                <th className="table-th">Marca</th>
                <th className="table-th">Categoría</th>
                <th className="table-th text-right">Unidades</th>
                <th className="table-th text-right">Monto Neto</th>
                <th className="table-th text-right">% del total</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.contifico_id}>
                  <td className="table-td">{p.sku ?? '—'}</td>
                  <td className="table-td">{p.name}</td>
                  <td className="table-td">{p.brand_clean ?? '—'}</td>
                  <td className="table-td">{p.category_clean ?? '—'}</td>
                  <td className="table-td text-right">{formatNumber(p.quantity, 2)}</td>
                  <td className="table-td text-right">{formatMoney(p.net_amount)}</td>
                  <td className="table-td text-right">{formatPct(p.pct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Top 10 Marcas */}
        <section className="card overflow-x-auto">
          <h2 className="px-4 pt-4 text-sm font-semibold text-brand-navy">Top 10 Marcas</h2>
          {brands.length === 0 ? (
            <p className="p-4 text-sm text-gray-500">Sin datos.</p>
          ) : (
            <table className="mt-2 min-w-full">
              <thead>
                <tr>
                  <th className="table-th">Marca</th>
                  <th className="table-th text-right"># Productos</th>
                  <th className="table-th text-right">Unidades</th>
                  <th className="table-th text-right">Monto Neto</th>
                  <th className="table-th text-right">% Part.</th>
                </tr>
              </thead>
              <tbody>
                {brands.map((b) => (
                  <tr key={b.brand_clean}>
                    <td className="table-td">{b.brand_clean}</td>
                    <td className="table-td text-right">{formatNumber(b.distinct_products)}</td>
                    <td className="table-td text-right">{formatNumber(b.quantity, 2)}</td>
                    <td className="table-td text-right">{formatMoney(b.net_amount)}</td>
                    <td className="table-td text-right">{formatPct(b.pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Top 10 Categorías */}
        <section className="card overflow-x-auto">
          <h2 className="px-4 pt-4 text-sm font-semibold text-brand-navy">Top 10 Categorías</h2>
          {categories.length === 0 ? (
            <p className="p-4 text-sm text-gray-500">Sin datos.</p>
          ) : (
            <table className="mt-2 min-w-full">
              <thead>
                <tr>
                  <th className="table-th">Categoría</th>
                  <th className="table-th text-right">Unidades</th>
                  <th className="table-th text-right">Monto Neto</th>
                  <th className="table-th text-right">% Part.</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.category_clean}>
                    <td className="table-td">{c.category_clean}</td>
                    <td className="table-td text-right">{formatNumber(c.quantity, 2)}</td>
                    <td className="table-td text-right">{formatMoney(c.net_amount)}</td>
                    <td className="table-td text-right">{formatPct(c.pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {/* Bitácora de visitas */}
      <section className="card space-y-4 p-4">
        <h2 className="text-sm font-semibold text-brand-navy">Bitácora de Visitas</h2>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="block">
            <span className="mb-1 block text-gray-600">Desde</span>
            <input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1 block text-gray-600">Hasta</span>
            <input type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </label>
          <button type="button" className="btn-secondary" onClick={loadVisits} disabled={visitsLoading}>
            Filtrar
          </button>
        </div>
        <p className="text-xs text-gray-500">Sin fechas se muestran todas las visitas desde 2021-01-01 hasta hoy.</p>

        {visitsError && <Notice tone="error">{visitsError}</Notice>}
        {visitsLoading && <p className="text-sm text-gray-500">Cargando…</p>}

        {vk && (
          <div className="grid grid-cols-3 gap-3 text-center text-sm lg:grid-cols-6">
            <div className="rounded-lg bg-surface-bg p-2">
              <p className="text-xs text-gray-500">Total</p>
              <p className="font-semibold">{formatNumber(vk.visits_total)}</p>
            </div>
            <div className="rounded-lg bg-surface-bg p-2">
              <p className="text-xs text-gray-500">Atendido</p>
              <p className="font-semibold">{formatNumber(vk.attended)}</p>
            </div>
            <div className="rounded-lg bg-surface-bg p-2">
              <p className="text-xs text-gray-500">No concretado</p>
              <p className="font-semibold">{formatNumber(vk.not_closed)}</p>
            </div>
            <div className="rounded-lg bg-surface-bg p-2">
              <p className="text-xs text-gray-500">No contesta</p>
              <p className="font-semibold">{formatNumber(vk.no_answer)}</p>
            </div>
            <div className="rounded-lg bg-surface-bg p-2">
              <p className="text-xs text-gray-500">% Contacto</p>
              <p className="font-semibold">{vk.contact_rate_pct === null ? '—' : formatPct(vk.contact_rate_pct)}</p>
            </div>
            <div className="rounded-lg bg-surface-bg p-2">
              <p className="text-xs text-gray-500">% Conversión 7d</p>
              <p className="font-semibold">{vk.conversion_pct === null ? '—' : formatPct(vk.conversion_pct)}</p>
            </div>
          </div>
        )}

        {visits && visits.visits.length === 0 && <p className="text-sm text-gray-500">Sin visitas en el rango.</p>}

        {visits && visits.visits.length > 0 && (
          <ul className="divide-y divide-surface-border">
            {visits.visits.map((v) => (
              <li key={v.id} className="space-y-1 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{formatDateTime(v.visit_timestamp)}</span>
                  <OutcomeBadge outcome={v.outcome} />
                </div>
                <p className="text-gray-600">Vendedor: {v.vendor_name}</p>
                {v.address_text && <p className="text-gray-600">{v.address_text}</p>}
                {v.latitude !== null && v.longitude !== null && (
                  <a
                    href={`https://www.google.com/maps?q=${v.latitude},${v.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-brand-cyan hover:underline"
                  >
                    <MapPin className="h-4 w-4" /> Ver en Google Maps
                  </a>
                )}
                {v.notes && <p className="text-gray-700">Comentario: {v.notes}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

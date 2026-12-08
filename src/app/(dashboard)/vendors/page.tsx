'use client'
// Dashboard "Ventas por Vendedor": filtros, tarjetas KPI, gráfico y tabla paginada (25 por página).
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { SlidersHorizontal, ChevronLeft, ChevronRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useSessionUser } from '@/components/layout/UserContext'
import GlobalFilterDrawer, {
  defaultVendorFilters,
  type VendorFilters,
  type VendorOption,
} from '@/components/filters/GlobalFilterDrawer'
import VendorSalesChart from '@/components/charts/VendorSalesChart'
import { PaymentBadge, VisitBadge } from '@/components/ui/Badges'
import Notice from '@/components/ui/Notice'
import { formatDate, formatMoney, formatNumber } from '@/components/ui/format'
import type { VendorSalesResult } from '@/types/database'

const PAGE_SIZE = 25

const MODE_LABEL: Record<VendorFilters['vendorMode'], string> = {
  doc_vendor_id: 'Vendedor que facturó',
  assigned_vendor_id: 'Cartera asignada',
  both: 'Ambos',
}

function KpiCard({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <div className="mt-1 text-lg font-semibold text-brand-navy">{value}</div>
      {sub && <div className="mt-1 text-xs text-gray-500">{sub}</div>}
    </div>
  )
}

export default function VendorsPage() {
  const supabase = useMemo(() => createClient(), [])
  const user = useSessionUser()
  const isVendor = user.role === 'vendor'

  const [filters, setFilters] = useState<VendorFilters>(() => defaultVendorFilters())
  const [page, setPage] = useState(1)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const [cities, setCities] = useState<string[]>([])
  const [brands, setBrands] = useState<string[]>([])
  const [categories, setCategories] = useState<string[]>([])
  const [vendors, setVendors] = useState<VendorOption[]>([])

  const [result, setResult] = useState<VendorSalesResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const vendorName = useMemo(() => {
    const map = new Map(vendors.map((v) => [v.contifico_id, v.name]))
    return (id: string | null) => (id ? map.get(id) ?? id : '—')
  }, [vendors])

  // Opciones de filtros y vendedores de la empresa
  useEffect(() => {
    if (!user.companyId) return
    const companyId = user.companyId
    ;(async () => {
      const [{ data: opts }, { data: vend }] = await Promise.all([
        supabase.from('company_filter_options').select('cities, brands, categories').eq('company_id', companyId).maybeSingle(),
        supabase.from('contifico_vendors').select('contifico_id, name').eq('company_id', companyId).order('name'),
      ])
      setCities(opts?.cities ?? [])
      setBrands(opts?.brands ?? [])
      setCategories(opts?.categories ?? [])
      setVendors(vend ?? [])
    })()
  }, [supabase, user.companyId])

  const load = useCallback(async () => {
    if (!user.companyId) return
    if (isVendor && !user.contificoVendorId) return
    setLoading(true)
    setError(null)
    // El vendedor siempre queda forzado a su propio contifico_vendor_id
    const vendorId = isVendor ? user.contificoVendorId : filters.vendorId || null
    const { data, error: rpcError } = await supabase.rpc('get_vendor_sales_filtered', {
      p_company_id: user.companyId,
      p_vendor_mode: filters.vendorMode,
      p_vendor_contifico_id: vendorId,
      p_start_date: filters.startDate,
      p_end_date: filters.endDate,
      p_city: filters.city || null,
      p_brand: filters.brand || null,
      p_category: filters.category || null,
      p_payment_rating: filters.paymentRating || null,
      p_visit_alert_status: filters.visitStatus || null,
      p_page: page,
      p_page_size: PAGE_SIZE,
    })
    if (rpcError) {
      setError('No se pudieron cargar las ventas.')
      setResult(null)
    } else {
      setResult(data as unknown as VendorSalesResult)
    }
    setLoading(false)
  }, [supabase, user.companyId, user.contificoVendorId, isVendor, filters, page])

  useEffect(() => {
    load()
  }, [load])

  if (!user.companyId) {
    return <Notice>Tu usuario no tiene una empresa asociada. Este panel requiere una empresa.</Notice>
  }
  if (isVendor && !user.contificoVendorId) {
    return <Notice>Tu usuario no tiene un vendedor de Contífico asignado. Pide al administrador que lo configure.</Notice>
  }

  const summary = result?.summary
  const rows = result?.clients ?? []
  const totalRows = result?.total_rows ?? 0
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE))

  function applyFilters(f: VendorFilters) {
    setFilters(f)
    setPage(1)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-brand-navy">Ventas por Vendedor</h1>
          <p className="text-xs text-gray-500">
            {formatDate(filters.startDate)} – {formatDate(filters.endDate)} · {MODE_LABEL[filters.vendorMode]}
            {' · '}
            {isVendor ? vendorName(user.contificoVendorId) : filters.vendorId ? vendorName(filters.vendorId) : 'Todos los vendedores'}
          </p>
        </div>
        <button type="button" onClick={() => setDrawerOpen(true)} className="btn-secondary inline-flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4" />
          Filtros
        </button>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="col-span-2 lg:col-span-1">
            <KpiCard
              label="Ventas netas"
              value={formatMoney(summary.total_net_sales)}
              sub={`Facturado: ${formatMoney(summary.total_gross_sales)} | NC: -${formatMoney(summary.total_credit_notes)}`}
            />
          </div>
          <KpiCard label="# Facturas" value={formatNumber(summary.total_invoices)} />
          <KpiCard label="# Clientes activos" value={formatNumber(summary.active_clients)} />
          <KpiCard label="Ticket promedio" value={formatMoney(summary.avg_ticket)} />
          <KpiCard
            label="Bueno / Regular / Riesgoso"
            value={
              <span>
                <span className="text-brand-green">{formatNumber(summary.payment_health.bueno)}</span>
                {' / '}
                <span className="text-brand-amber">{formatNumber(summary.payment_health.regular)}</span>
                {' / '}
                <span className="text-brand-red">{formatNumber(summary.payment_health.riesgoso)}</span>
              </span>
            }
          />
        </div>
      )}

      <VendorSalesChart rows={rows} />

      {loading && <p className="text-sm text-gray-500">Cargando…</p>}
      {!loading && result && rows.length === 0 && <Notice>No hay ventas con los filtros seleccionados.</Notice>}

      {rows.length > 0 && (
        <>
          {/* Tabla PC */}
          <div className="card hidden overflow-x-auto md:block">
            <table className="min-w-full">
              <thead>
                <tr>
                  <th className="table-th">Razón Social</th>
                  <th className="table-th">RUC</th>
                  <th className="table-th">Ciudad</th>
                  <th className="table-th">Vendedor Factura</th>
                  <th className="table-th">Vendedor Asignado</th>
                  <th className="table-th text-right">Ventas Netas</th>
                  <th className="table-th text-right"># Facturas</th>
                  <th className="table-th text-right">Ticket Prom.</th>
                  <th className="table-th">Última Compra</th>
                  <th className="table-th">Pago</th>
                  <th className="table-th">Visita</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="table-td">
                      <Link href={`/clients/${r.id}`} className="font-medium text-brand-navy hover:underline">
                        {r.business_name}
                      </Link>
                    </td>
                    <td className="table-td">{r.ruc ?? '—'}</td>
                    <td className="table-td">{r.city ?? '—'}</td>
                    <td className="table-td">{vendorName(r.doc_vendor_id)}</td>
                    <td className="table-td">{vendorName(r.assigned_vendor_id)}</td>
                    <td className="table-td text-right">{formatMoney(r.net_sales)}</td>
                    <td className="table-td text-right">{formatNumber(r.invoice_count)}</td>
                    <td className="table-td text-right">{formatMoney(r.avg_ticket)}</td>
                    <td className="table-td">{formatDate(r.last_order_date)}</td>
                    <td className="table-td">
                      <PaymentBadge rating={r.payment_rating} days={r.payment_reference_days} />
                    </td>
                    <td className="table-td">
                      <VisitBadge status={r.visit_alert_status} days={r.days_since_last_visit} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tarjetas móvil */}
          <div className="space-y-3 md:hidden">
            {rows.map((r) => (
              <div key={r.id} className="card space-y-2 p-4 text-sm">
                <Link href={`/clients/${r.id}`} className="block font-semibold text-brand-navy">
                  {r.business_name}
                </Link>
                <p className="text-xs text-gray-500">
                  {r.ruc ?? '—'} · {r.city ?? '—'}
                </p>
                <p className="text-xs text-gray-500">
                  Factura: {vendorName(r.doc_vendor_id)} · Asignado: {vendorName(r.assigned_vendor_id)}
                </p>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <p className="text-gray-500">Ventas netas</p>
                    <p className="font-semibold">{formatMoney(r.net_sales)}</p>
                  </div>
                  <div>
                    <p className="text-gray-500"># Facturas</p>
                    <p className="font-semibold">{formatNumber(r.invoice_count)}</p>
                  </div>
                  <div>
                    <p className="text-gray-500">Ticket prom.</p>
                    <p className="font-semibold">{formatMoney(r.avg_ticket)}</p>
                  </div>
                </div>
                <p className="text-xs text-gray-500">Última compra: {formatDate(r.last_order_date)}</p>
                <div className="flex flex-wrap gap-2">
                  <PaymentBadge rating={r.payment_rating} days={r.payment_reference_days} />
                  <VisitBadge status={r.visit_alert_status} days={r.days_since_last_visit} />
                </div>
              </div>
            ))}
          </div>

          {/* Paginación */}
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-500">
              Página {page} de {totalPages} · {formatNumber(totalRows)} clientes
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-secondary inline-flex items-center gap-1"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="h-4 w-4" /> Anterior
              </button>
              <button
                type="button"
                className="btn-secondary inline-flex items-center gap-1"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                Siguiente <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}

      <GlobalFilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        value={filters}
        onApply={applyFilters}
        cities={cities}
        brands={brands}
        categories={categories}
        vendors={vendors}
        showVendorSelect={!isVendor}
      />
    </div>
  )
}

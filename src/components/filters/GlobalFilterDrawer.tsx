'use client'
// Panel de filtros del dashboard /vendors (fechas, ciudad, categoría, marca, pago, visita, modo y vendedor).
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'

export type VendorMode = 'doc_vendor_id' | 'assigned_vendor_id' | 'both'

export type VendorFilters = {
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  city: string // '' = todas
  brand: string
  category: string
  paymentRating: '' | 'bueno' | 'regular' | 'riesgoso'
  visitStatus: '' | 'al_dia' | 'por_visitar' | 'critico'
  vendorMode: VendorMode
  vendorId: string // '' = todos (solo admin)
}

export type VendorOption = { contifico_id: string; name: string }

/** Fecha de hoy en Ecuador (YYYY-MM-DD) */
export function todayEC(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Guayaquil',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

/** Resta días a una fecha YYYY-MM-DD */
export function minusDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

/** Filtros por defecto: últimos 90 días, modo vendedor que facturó */
export function defaultVendorFilters(): VendorFilters {
  const end = todayEC()
  return {
    startDate: minusDays(end, 90),
    endDate: end,
    city: '',
    brand: '',
    category: '',
    paymentRating: '',
    visitStatus: '',
    vendorMode: 'doc_vendor_id',
    vendorId: '',
  }
}

type Props = {
  open: boolean
  onClose: () => void
  value: VendorFilters
  onApply: (f: VendorFilters) => void
  cities: string[]
  brands: string[]
  categories: string[]
  vendors: VendorOption[]
  showVendorSelect: boolean
}

export default function GlobalFilterDrawer({
  open,
  onClose,
  value,
  onApply,
  cities,
  brands,
  categories,
  vendors,
  showVendorSelect,
}: Props) {
  const [draft, setDraft] = useState<VendorFilters>(value)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setDraft(value)
      setError(null)
    }
  }, [open, value])

  if (!open) return null

  function set<K extends keyof VendorFilters>(key: K, v: VendorFilters[K]) {
    setDraft((d) => ({ ...d, [key]: v }))
  }

  function apply() {
    if (!draft.startDate || !draft.endDate) {
      setError('Indica la fecha inicial y la final.')
      return
    }
    if (draft.startDate > draft.endDate) {
      setError('La fecha inicial no puede ser mayor que la final.')
      return
    }
    onApply(draft)
    onClose()
  }

  function reset() {
    const d = defaultVendorFilters()
    setDraft(d)
    setError(null)
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div
        className="flex h-full w-full max-w-sm flex-col bg-surface-card shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-surface-border px-4 py-3">
          <h2 className="text-base font-semibold text-brand-navy">Filtros</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar">
            <X className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-gray-600">Desde</span>
              <input
                type="date"
                className="input"
                value={draft.startDate}
                onChange={(e) => set('startDate', e.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-gray-600">Hasta</span>
              <input
                type="date"
                className="input"
                value={draft.endDate}
                onChange={(e) => set('endDate', e.target.value)}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-gray-600">Modo vendedor</span>
            <select
              className="input"
              value={draft.vendorMode}
              onChange={(e) => set('vendorMode', e.target.value as VendorMode)}
            >
              <option value="doc_vendor_id">Vendedor que facturó</option>
              <option value="assigned_vendor_id">Cartera asignada</option>
              <option value="both">Ambos</option>
            </select>
          </label>

          {showVendorSelect && (
            <label className="block">
              <span className="mb-1 block text-gray-600">Vendedor</span>
              <select className="input" value={draft.vendorId} onChange={(e) => set('vendorId', e.target.value)}>
                <option value="">Todos</option>
                {vendors.map((v) => (
                  <option key={v.contifico_id} value={v.contifico_id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block">
            <span className="mb-1 block text-gray-600">Ciudad</span>
            <select className="input" value={draft.city} onChange={(e) => set('city', e.target.value)}>
              <option value="">Todas</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-gray-600">Categoría</span>
            <select className="input" value={draft.category} onChange={(e) => set('category', e.target.value)}>
              <option value="">Todas</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-gray-600">Marca</span>
            <select className="input" value={draft.brand} onChange={(e) => set('brand', e.target.value)}>
              <option value="">Todas</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-gray-600">Calificación de pago</span>
            <select
              className="input"
              value={draft.paymentRating}
              onChange={(e) => set('paymentRating', e.target.value as VendorFilters['paymentRating'])}
            >
              <option value="">Todas</option>
              <option value="bueno">Bueno</option>
              <option value="regular">Regular</option>
              <option value="riesgoso">Riesgoso</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-gray-600">Estado de visita</span>
            <select
              className="input"
              value={draft.visitStatus}
              onChange={(e) => set('visitStatus', e.target.value as VendorFilters['visitStatus'])}
            >
              <option value="">Todos</option>
              <option value="al_dia">Al día</option>
              <option value="por_visitar">Por visitar</option>
              <option value="critico">Crítico</option>
            </select>
          </label>

          {error && <p className="text-sm text-brand-red">{error}</p>}
        </div>

        <div className="flex gap-2 border-t border-surface-border px-4 py-3">
          <button type="button" onClick={reset} className="btn-secondary flex-1">
            Limpiar
          </button>
          <button type="button" onClick={apply} className="btn-primary flex-1">
            Aplicar
          </button>
        </div>
      </div>
    </div>
  )
}
